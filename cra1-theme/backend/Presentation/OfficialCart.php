<?php
declare(strict_types=1);
namespace CRA1\Theme\Presentation;

use app\common\logic\ClientareaGuestPageLogic;
use CRA1\Theme\Compatibility\ModulePresentation;

/** Installed V10 module documents with optional CRA1 navigation and styling. */
final class OfficialCart
{
    private static ?string $panelMode = null;
    private static string $cartMode = ModulePresentation::OFFICIAL;

    public static function panelMode(): ?string { return self::$panelMode; }
    public static function cartMode(): string { return self::$cartMode; }

    public static function integratedProduct(): ?array
    {
        if (!empty($_GET['standalone']) || !empty($_GET['embed']) || !empty($_GET['view_embed'])) return null;
        try {
            $product = ModulePresentation::cartTarget($_GET['id'] ?? $_GET['product_id'] ?? null);
            return !empty($product['integrated']) ? $product : null;
        } catch (\Throwable $error) {
            // An unrecognized product can still use the installed V10 loader.
            return null;
        }
    }

    public static function ownsDocument(array $variables): bool
    {
        if (!\CRA1\Theme\Context::isCRA1((string)($variables['themes_cart'] ?? ''))) return false;
        $path = (string)parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
        $page = basename($path, '.htm');
        return ($page === 'goods' || ($page === 'cart' && ($_GET['view_html'] ?? '') === 'goods'))
            && self::integratedProduct() === null;
    }

    public static function render(string $part, array $variables): string
    {
        $data = self::shellData($variables, 'pc/default') + [
            'template_catalog_cart' => 'cart', 'themes_cart' => 'pc/default',
        ];
        $html = self::nativePart($part, $data);
        if ($part === 'goods') {
            $id = \CRA1\Theme\Content\CartDescriptions::id($_GET['id'] ?? $_GET['product_id'] ?? null);
            $body = self::withCartSlots($html, $id);
            if ($body !== $html) $body = self::descriptionAssets().$body;
            return self::cartBody(self::moduleAssets($body), true);
        }
        if ($part === 'header') $html = self::allowZoom($html);
        $assets = self::navigationAssets();
        if (!$assets) return $html;
        $footer = self::navigationFooter($part === 'footer' ? $html : self::nativePart('footer', $data), $assets);
        // An unfamiliar future footer can still run its complete native page.
        // Never render half of one navigation and half of another.
        if ($footer === null) {
            error_log('CRA1 native cart navigation: installed footer not recognized; native navigation retained');
            return $html;
        }
        if ($part === 'footer') return $footer;
        return self::navigationHead($html, $assets, 'goods');
    }

    /** V10 emits this hook after it has chosen and rendered the complete order frame. */
    public static function adminOrderFrameAssets(array $params): array
    {
        if (($params['view_html'] ?? '') !== 'goods_iframe') return [];
        $theme = (string)($params['cart_theme'] ?? '');
        if (in_array($theme, ['default', 'pc/default', 'mobile/default'], true)) {
            // V10 often forces the stock frame even when CRA1 serves the public cart.
            $theme = (new ClientareaTemplates())->cartTheme('goodsList', use_mobile(),
                (string)configuration('cart_theme'), (string)configuration('cart_theme_mobile'));
        }
        if (!\CRA1\Theme\Context::isCRA1($theme)) return [];
        $script = self::availableAsset('shared', 'admin-order-frame.js');
        if ($script === '') return [];
        // This document's query can contain a delegated session. The response
        // policy applies even to native resources that precede the view hook.
        header('Referrer-Policy: no-referrer');
        return ['head'=>'<script referrerpolicy="no-referrer" src="'.htmlspecialchars($script, ENT_QUOTES, 'UTF-8').'"></script>'];
    }

    /** Follow a CRA1 cart selection into the V10 domain form under an independent member shell. */
    public static function domainRegistrationAssets(array $params): array
    {
        if (($params['page_type'] ?? '') !== 'clientarea_plugin' || ($params['plugin'] ?? '') !== 'idcsmart_domain'
            || ($params['view_html'] ?? '') !== 'buyDomain' || !is_string($_GET['selection'] ?? null)
            || !preg_match('/^[a-z0-9-]{12,90}$/D', $_GET['selection'])
            || \CRA1\Theme\Context::isCRA1((string)($params['public_themes'] ?? ''))) return [];
        // Only the installed native default registration form has this Vue contract.
        if (!in_array($params['themes'] ?? '', ['pc/default','mobile/default','default'], true)) return [];
        $runtime = self::availableAsset('shared','domain-native-checkout.js');
        $form = self::availableAsset('native','js/plugin-pages.js');
        $cart = self::availableAsset('native','js/domain-cart.js');
        if ($runtime === '' || $form === '' || $cart === '') return [];
        return ['body'=>'<script data-cra1-domain-registration src="'.htmlspecialchars($runtime, ENT_QUOTES, 'UTF-8').'"></script>'
            .'<script src="'.htmlspecialchars($cart, ENT_QUOTES, 'UTF-8').'"></script>'
            .'<script src="'.htmlspecialchars($form, ENT_QUOTES, 'UTF-8').'"></script>'];
    }

    /** Render the installed cart document, resolving its body and shell independently. */
    public static function cartDocument(array $variables, bool $mobile, string $mode, int $productId = 0, ?string &$publicTheme = null): ?string
    {
        $shell = self::defaultShell($mobile);
        $cart = $mobile && is_file(CRA1_THEME_ROOT.'/public/cart/template/mobile/default/goods.php')
            ? 'mobile/default' : 'pc/default';
        $body = CRA1_THEME_ROOT.'/public/cart/template/'.$cart.'/goods.php';
        if ($shell === null || !is_file($body)) return null;
        $publicTheme = $shell['theme'];
        $data = self::shellData($variables, $publicTheme) + ['template_catalog_cart'=>'cart', 'themes_cart'=>$cart];
        $html = self::allowZoom(self::template($shell['header'], $data).self::template($body, $data).self::template($shell['footer'], $data));
        [$html, self::$cartMode] = self::withMode($html, 'goods', $mode);
        $loader = self::cartBody('', self::$cartMode !== ModulePresentation::OFFICIAL);
        $headEnd = stripos($html, '</head>');
        if ($headEnd !== false) $html = substr_replace($html, $loader, $headEnd, 0);
        $html = self::moduleAssets($html, self::$cartMode === ModulePresentation::OFFICIAL ? 'native-cart-mobile.css' : '');
        return self::$cartMode === ModulePresentation::OFFICIAL ? $html : self::withCartSlots($html, $productId, true);
    }

    private static function withCartSlots(string $html, int $productId, bool $showCategories = false): string
    {
        if ($productId <= 0 || !empty($_GET['embed']) || !empty($_GET['view_embed'])) return $html;
        $description = '<section class="cra1-cart-top-description cra1-content-document" aria-label="商品说明"'
            .' data-cra1-cart-description="'.$productId.'" hidden v-pre></section>';
        if ($showCategories) {
            $html = preg_replace('~(<script\b[^>]*\bsrc=(["\x27])/clientarea/template/(?:mobile|pc)/default/api/common\.js(?:\?[^"\x27]*)?\2[^>]*>\s*</script>)~i',
                '$1<script>window.CRA1WarmNativeCart?.();</script>', $html, 1);
        }
        $assets = $showCategories ? self::switcherAssets() : '';
        $categories = '';
        if ($assets !== '') {
            try { $product = ModulePresentation::cartTarget($productId); }
            catch (\Throwable $error) { $product = null; }
            $supportsPicker = (bool)preg_match('~<el-popover\b[^>]*\bpopper-class=["\x27]goods-change-box["\x27]~i', $html);
            $categories = self::switcherHeading($product ?? ['id'=>$productId], $supportsPicker);
        }
        // Insert beside the official configuration container, never inside its
        // business template or the subtree replaced by the product view loader.
        $count = 0;
        $updated = preg_replace_callback('~<div\b[^>]*\bclass=(["\x27])([^"\x27]*\s)?config-box(?:\s[^"\x27]*)?\1[^>]*>~i',
            static function ($match) use ($categories, $description) { return $categories.$description.$match[0]; }, $html, 1, $count);
        if ($count === 1) return $assets === '' ? $updated : str_ireplace('</head>', $assets.'</head>', $updated);
        return preg_replace('~<(?:el-main|main)\b[^>]*>~i', '$0'.$description, $html, 1);
    }

    public static function switcherAssets(): string
    {
        $css = self::availableAsset('shared', 'product-switcher.css');
        $js = self::availableAsset('shared', 'product-switcher.js');
        if ($css === '' || $js === '') return '';
        return '<link rel="stylesheet" href="'.htmlspecialchars($css, ENT_QUOTES, 'UTF-8').'">'
            .'<script defer src="'.htmlspecialchars($js, ENT_QUOTES, 'UTF-8').'"></script>';
    }

    public static function switcherButton(): string
    {
        require_once CRA1_THEME_BACKEND.'/Storage/cart_store.php';
        $rules = (new \CRA1\Theme\Storage\CartThemeStore(CRA1_THEME_ROOT.'/runtime'))->menuLabels();
        $labels = !empty($rules['first']) || !empty($rules['second']) || !empty($rules['product']);
        return '<button type="button" class="cgs-trigger"'.($labels ? ' data-menu-labels' : '').' aria-expanded="false" aria-haspopup="dialog" aria-controls="cra1-product-switcher" v-pre hidden>'
            .'<i class="el-icon-s-operation" aria-hidden="true"></i>切换商品<span class="cgs-caret" aria-hidden="true"></span></button>';
    }

    public static function switcherHeading(array $product, bool $supportsPicker = true): string
    {
        $first = $product['groups']['first'] ?? [];
        $second = $product['groups']['second'] ?? [];
        $names = [];
        $list = '/cart/goodsList.htm';
        $parent = (int)($first['id'] ?? 0);
        $child = (int)($second['id'] ?? 0);
        foreach ([$first, $second] as $level => $group) {
            $name = trim((string)($group['name'] ?? ''));
            if ($name === '') continue;
            if (function_exists('multi_language_replace')) $name = (string)multi_language_replace($name);
            $label = htmlspecialchars($name, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            if ($parent <= 0 || ($level === 1 && $child <= 0)) {
                $names[] = '<span class="cgs-crumb">'.$label.'</span>';
                continue;
            }
            $url = $list.'?fpg_id='.$parent.($level === 1 ? '&amp;spg_id='.$child : '');
            $names[] = '<a class="cgs-crumb" href="'.$url.'" title="'.$label.'">'.$label.'</a>';
        }
        $path = $names ? '<nav class="cgs-path" aria-label="当前商品分组" v-pre>'
            .implode('<span aria-hidden="true">/</span>', $names).'</nav>' : '';
        $picker = $supportsPicker && (int)configuration('cart_change_product') === 1 ? self::switcherButton() : '';
        return '<div class="cgs-heading" data-cra1-product-switch="'.(int)$product['id'].'" data-first="'.(int)($first['id'] ?? 0)
            .'" data-second="'.$child.'">'.$path.'<div class="cgs-actions"><a class="cgs-list" href="'.$list.'" v-pre>'
            .'<i class="el-icon-menu" aria-hidden="true"></i>商品列表</a>'.$picker.'</div></div>';
    }

    private static function descriptionAssets(): string
    {
        // V10 can render the CRA1 cart body with its independently selected member header.
        $css = \CRA1\Theme\Release\Assets::url('shared', 'cart-description.css');
        $js = \CRA1\Theme\Release\Assets::url('shared', 'cart-description.js');
        if ($css === '' || $js === '') return '';
        return '<link rel="stylesheet" href="'.htmlspecialchars($css, ENT_QUOTES, 'UTF-8').'">'
            .'<script defer src="'.htmlspecialchars($js, ENT_QUOTES, 'UTF-8').'"></script>';
    }

    public static function editGuardScript(): string
    {
        if (!in_array($_GET['change'] ?? '', ['true','1'], true)) return '';
        $asset = self::availableAsset('shared', 'cart-edit-guard.js');
        return $asset === '' ? '' : '<script src="'.htmlspecialchars($asset, ENT_QUOTES, 'UTF-8').'"></script>';
    }

    private static function cartBody(string $html, bool $withFeedback): string
    {
        // Normalize older links before any of the native scripts read the ID.
        $alias = '<script>(function(){var u=new URL(location.href),id=u.searchParams.get("product_id");'
            .'if(!u.searchParams.has("id")&&/^[1-9]\\d*$/.test(id||"")){u.searchParams.set("id",id);'
            .'history.replaceState(history.state,"",u.pathname+u.search.replace(/\\+/g,"%20")+u.hash);}})();</script>';
        $alias .= self::editGuardScript();
        if (!$withFeedback) return $alias.$html;
        $css = \CRA1\Theme\Release\Assets::url('shared', 'native-cart-feedback.css');
        $js = \CRA1\Theme\Release\Assets::url('shared', 'native-cart-feedback.js');
        if ($css === '' || $js === '') return $alias.$html;
        return $alias.'<link rel="stylesheet" href="'.htmlspecialchars($css, ENT_QUOTES, 'UTF-8').'">'
            .'<script src="'.htmlspecialchars($js, ENT_QUOTES, 'UTF-8').'"></script>'.$html;
    }

    /** All modes use V10's real productdetail entry and host view loader. */
    public static function panelDocument(array $variables, bool $mobile, string $mode): ?string
    {
        $shell = self::defaultShell($mobile, 'productdetail.php');
        if ($shell === null) return null;
        $data = self::shellData($variables, $shell['theme']) + $variables;
        $html = self::template($shell['base'].'productdetail.php', $data);
        // Some installed versions give the product root the generic hidden
        // first-child class, then never show it after Vue removes v-cloak.
        $html = str_ireplace('</head>', '<style>.product_detail.template:first-child:not([v-cloak]){display:block}</style></head>', $html);
        $html = self::moduleAssets($html);
        $fallback = self::resetAuthStyles($shell['theme']);
        if ($fallback !== '') $html = str_ireplace('</head>', $fallback.'</head>', $html);
        [$html, self::$panelMode] = self::withMode($html, 'productdetail', $mode);
        return self::allowZoom($html);
    }

    /** Only supply the missing component style on V10 installations with a broken import. */
    public static function resetAuthStyles(string $theme): string
    {
        $public = CRA1_THEME_ROOT.'/public/clientarea/';
        $css = $public.'template/'.$theme.'/components/resetAuth/resetAuth.css';
        if (is_file($public.'common/css/reset_auth_buy.css') || !is_file($css)
            || strpos((string)file_get_contents($css), '/clientarea/common/css/reset_auth_buy.css') === false) return '';
        $asset = self::availableAsset('shared', 'native-resetAuth.css');
        return $asset === '' ? '' : '<link rel="stylesheet" href="'.htmlspecialchars($asset, ENT_QUOTES, 'UTF-8').'">';
    }

    private static function moduleAssets(string $html, string $stylesheet = ''): string
    {
        $js = self::availableAsset('shared', 'native-module-view.js');
        $css = $stylesheet === '' ? '' : self::availableAsset('shared', $stylesheet);
        $tags = $css === '' ? '' : '<link rel="stylesheet" href="'.htmlspecialchars($css, ENT_QUOTES, 'UTF-8').'">';
        if ($js !== '') $tags .= '<script src="'.htmlspecialchars($js, ENT_QUOTES, 'UTF-8').'"></script>';
        return str_ireplace('</head>', $tags.'</head>', $html);
    }

    /** Leave the installed templates intact while allowing zoom in their rendered shell. */
    private static function allowZoom(string $html): string
    {
        if (!preg_match('~<head\b[^>]*>~i', $html, $opening, PREG_OFFSET_CAPTURE)) return $html;
        $start = $opening[0][1] + strlen($opening[0][0]);
        $end = stripos($html, '</head>', $start) ?: strlen($html);

        $head = preg_replace_callback(
            '~<meta\b(?=[^>]*\sname\s*=\s*(?:"viewport"|\x27viewport\x27|viewport(?=\s|/?>)))[^>]*>~i',
            static function (array $tag): string {
                return preg_replace_callback('~(\scontent\s*=\s*)(["\x27])(.*?)\2~is', static function (array $attribute): string {
                    $content = preg_replace('~(?:^|[,;])\s*(?:maximum-scale|minimum-scale|user-scalable)\s*=[^,;]*~i', '', $attribute[3]);
                    return $attribute[1].$attribute[2].ltrim($content, ',;').$attribute[2];
                }, $tag[0], 1);
            },
            substr($html, $start, $end - $start)
        );
        return substr($html, 0, $start).$head.substr($html, $end);
    }

    private static function defaultShell(bool $mobile, ?string $page = null): ?array
    {
        foreach ($mobile ? ['mobile/default', 'pc/default'] : ['pc/default'] as $theme) {
            $base = CRA1_THEME_ROOT.'/public/clientarea/template/'.$theme.'/';
            $header = $base.'header.php';
            $footer = $base.'footer.php';
            if (is_file($header) && is_file($footer) && ($page === null || is_file($base.$page))) {
                return compact('theme', 'base', 'header', 'footer');
            }
        }
        return null;
    }

    private static function shellData(array $variables, string $theme): array
    {
        return ['template_catalog'=>'clientarea', 'themes'=>$theme, 'public_themes'=>$theme]
            + array_intersect_key($variables, array_flip([
                'title', 'description', 'addons', 'system_version', 'clientarea_theme_color',
                'lang_home', 'lang_home_follow_browser', 'lang_home_open',
            ]))
            + ['home_no_login_pages_json' => $variables['home_no_login_pages_json']
                ?? (class_exists(ClientareaGuestPageLogic::class) ? (new ClientareaGuestPageLogic())->templateJson() : '[]')];
    }

    private static function withMode(string $html, string $page, string $mode): array
    {
        if ($mode === ModulePresentation::OFFICIAL || stripos($html, '</head>') === false) {
            return [$html, ModulePresentation::OFFICIAL];
        }
        $assets = self::navigationAssets();
        $adapted = $assets ? self::navigationFooter($html, $assets) : null;
        if ($adapted === null) return [$html, ModulePresentation::OFFICIAL];
        if ($mode === ModulePresentation::STYLED) {
            $style = self::availableAsset('shared', 'native-module-style.css');
            if ($style !== '') $assets['style'] = $style;
        }
        return [self::navigationHead($adapted, $assets, $page),
            isset($assets['style']) ? ModulePresentation::STYLED : ModulePresentation::SHELL];
    }

    private static function navigationHead(string $html, array $assets, string $page): string
    {
        require_once CRA1_THEME_ROOT.'/public/cra1-shared/runtime.php';
        $runtime = \CRA1ThemeRuntime::load($page);
        $json = json_encode($runtime, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE);
        $scope = $page === 'goods' ? 'data-cra1-theme="cart" data-cra1-native-cart' : 'data-cra1-theme="member" data-cra1-native-panel';
        $extra = '<script>window.__CRA1_RUNTIME__='.$json.';</script>'
            .'<link rel="stylesheet" href="'.htmlspecialchars($assets['css'], ENT_QUOTES, 'UTF-8').'">';
        if (isset($assets['style'])) {
            $scope .= ' data-cra1-native-styled';
            $extra .= '<link rel="stylesheet" href="'.htmlspecialchars($assets['style'], ENT_QUOTES, 'UTF-8').'">';
        }
        $extra .= '<script src="'.htmlspecialchars($assets['js'], ENT_QUOTES, 'UTF-8').'"></script>';
        $end = stripos($html, '</head>');
        $html = substr_replace($html, $extra, $end !== false ? $end : strlen($html), 0);
        return preg_replace('~<html\b~i', '<html '.$scope, $html, 1);
    }

    private static function navigationAssets(): array
    {
        $files = [
            'css' => ['shared', 'native-cart-navigation.css'],
            'js' => ['shared', 'native-cart-navigation.js'],
            'asideMenu' => ['native', 'components/asideMenu/asideMenu.js'],
            'topMenu' => ['native', 'components/topMenu/topMenu.js'],
        ];
        $assets = [];
        foreach ($files as $name => [$domain, $file]) {
            $assets[$name] = self::availableAsset($domain, $file);
            if ($assets[$name] === '') return [];
        }
        return $assets;
    }

    private static function availableAsset(string $domain, string $file): string
    {
        $url = \CRA1\Theme\Release\Assets::url($domain, $file);
        return $url !== '' && is_file(CRA1_THEME_ROOT.'/public'.parse_url($url, PHP_URL_PATH)) ? $url : '';
    }

    /** Replace parser-ordered component sources before their const bindings execute. */
    private static function navigationFooter(string $html, array $assets): ?string
    {
        $counts = ['asideMenu' => 0, 'topMenu' => 0];
        $result = preg_replace_callback('~<script\b[^>]*>\s*</script\s*>~i', static function ($match) use ($assets, &$counts) {
            if (!preg_match('~\bsrc\s*=\s*([\x22\x27])(.*?)\1~is', $match[0], $source)) return $match[0];
            $path = (string)parse_url(html_entity_decode($source[2], ENT_QUOTES, 'UTF-8'), PHP_URL_PATH);
            if (!preg_match('~(?:^|/)components/(asideMenu|topMenu)/\1\.js$~D', $path, $component)) return $match[0];
            $name = $component[1];
            $counts[$name]++;
            return str_replace($source[0], 'src="'.htmlspecialchars($assets[$name], ENT_QUOTES, 'UTF-8').'"', $match[0]);
        }, $html);
        return $counts === ['asideMenu' => 1, 'topMenu' => 1] ? $result : null;
    }

    private static function nativePart(string $part, array $data): string
    {
        $files = [
            'header' => 'public/clientarea/template/pc/default/header.php',
            'goods' => 'public/cart/template/pc/default/goods.php',
            'footer' => 'public/clientarea/template/pc/default/footer.php',
        ];
        if (!isset($files[$part])) throw new \InvalidArgumentException('未知的商品页面片段');
        return self::template(CRA1_THEME_ROOT.'/'.$files[$part], $data);
    }

    private static function template(string $file, array $data, string $suffix = 'php'): string
    {
        $template = new \think\Template([
            'view_path' => dirname($file).'/', 'view_suffix' => $suffix,
            'cache_path' => runtime_path().'temp/', 'cache_prefix' => 'cra1_official_cart_',
        ]);
        $level = ob_get_level();
        ob_start();
        try {
            $template->fetch($file, $data);
            return (string)ob_get_clean();
        } catch (\Throwable $error) {
            while (ob_get_level() > $level) ob_end_clean();
            throw $error;
        }
    }
}
