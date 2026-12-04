<?php
declare(strict_types=1);
namespace CRA1\Theme\Http\home;

use CRA1\Theme\Compatibility\ModulePresentation;
use CRA1\Theme\Content\CartDescriptions;
use CRA1\Theme\Context;
use CRA1\Theme\Presentation\ClientareaTemplates;
use CRA1\Theme\Presentation\OfficialCart;

/** Keep product links and module configuration on their native V10 purchase pages. */
class ViewCartController extends \app\home\controller\ViewCartController
{
    private static function selectedTheme(string $page, $phoneOverride, bool $mobile): string
    {
        $templates = new ClientareaTemplates();
        $phone = $templates->normalizeName(
            $phoneOverride ?? (cookie('cart_theme_mobile') ?: configuration('cart_theme_mobile')),
            (string)configuration('cart_theme_mobile')
        );
        return $templates->cartTheme($page, $mobile, (string)configuration('cart_theme'), $phone);
    }

    public static function legacyProductRedirect($request)
    {
        $id = CartDescriptions::id($request->get('product_id'));
        if (!$id || !in_array($request->method(), ['GET', 'HEAD'], true)) return null;
        if (!Context::isCRA1(self::selectedTheme('goodsList', $request->get('theme_mobile'), use_mobile()))) return null;
        try {
            $target = ModulePresentation::cartTarget($id);
        } catch (\Throwable $error) {
            return null;
        }
        return self::productRedirect($id, $target['category'] ?? []);
    }

    private static function productRedirect($id, array $category)
    {
        require_once CRA1_THEME_ROOT.'/public/cra1-shared/cart-links.php';
        $destination = cra1_cart_product_url($id, [], $category);
        // Keep repeated plugin options, affiliate parameters and their original encoding.
        $query = (string)parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_QUERY);
        $ignore = ['id','product_id','fpg_id','spg_id','view_html','embed','view_embed','embed_nonce','standalone','iframe_token','admin_order_mobile'];
        foreach (explode('&', $query) as $pair) {
            $name = urldecode(explode('=', $pair, 2)[0]);
            if ($pair !== '' && !in_array($name, $ignore, true)) $destination .= '&'.$pair;
        }
        return redirect($destination, 302)->header(['Cache-Control'=>'no-store']);
    }

    public function index()
    {
        $params = $this->request->param();
        $page = $params['view_html'] ?? '';
        if ($page === 'goodsList' && isset($params['product_id'])) {
            return self::legacyProductRedirect($this->request) ?? parent::index();
        }
        if ($page !== 'goods') return parent::index();
        $mobile = use_mobile();
        $theme = self::selectedTheme($page, $params['theme_mobile'] ?? null, $mobile);
        if (!Context::isCRA1($theme)) return parent::index();

        try {
            $productId = $params['id'] ?? $params['product_id'] ?? null;
            $target = ModulePresentation::cartTarget($productId);
            $category = $target['category'] ?? null;
            $key = $target['key'] ?? null;
            if ($category !== null) {
                if (!in_array($this->request->method(), ['GET', 'HEAD'], true)) return parent::index();
                return self::productRedirect($productId, $category);
            }
            if ($target === null || !empty($target['integrated'])) return parent::index();
            $mode = $key === null ? ModulePresentation::OFFICIAL : (new ModulePresentation(CRA1_THEME_ROOT))->mode($key, 'cart');
            $data = assign_clientarea_lang_config([
                'title'=>'首页-智简魔方',
                'addons'=>(new \app\admin\model\PluginModel())->plugins('addon')['list'],
                'system_version'=>configuration('system_version'),
                'clientarea_theme_color'=>configuration('clientarea_theme_color') ?? 'default',
            ]);
            $content = OfficialCart::cartDocument($data, $mobile, $mode, CartDescriptions::id($productId), $publicTheme);
        } catch (\Throwable $error) {
            error_log('CRA1: using the standard cart controller for module configuration');
            $content = null;
        }
        $expected = $params['cra1_verify_module'] ?? null;
        if ($content === null) {
            $fallback = parent::index();
            if (!is_string($fallback) || !isset($key) || $expected !== $key) return $fallback;
            return ModulePresentation::verificationNotice($fallback, '商品模块匹配。当前使用 V10 默认加载流程。', [
                'visit'=>$params['cra1_verify_visit'] ?? '', 'surface'=>'cart','product'=>(int)$productId,
                'key'=>$key,'mode'=>'native','mobile'=>(bool)$this->request->isMobile()]);
        }
        if (is_string($expected) && $expected === $key) {
            $content = ModulePresentation::verificationNotice($content,
                '商品模块匹配。当前使用「'.ModulePresentation::label(OfficialCart::cartMode()).'」。', [
                    'visit'=>$params['cra1_verify_visit'] ?? '', 'surface'=>'cart','product'=>(int)$productId,
                    'key'=>$key,'mode'=>OfficialCart::cartMode(),'mobile'=>(bool)$this->request->isMobile()]);
        }
        header('Cache-Control: no-cache');
        return $this->applyViewAppendHook('cart_view_append', [
            'page_type'=>'cart', 'public_themes'=>$publicTheme, 'view_html'=>'goods', 'cart_theme'=>$theme,
            'client_id'=>get_client_id(false),
        ], $content);
    }
}
