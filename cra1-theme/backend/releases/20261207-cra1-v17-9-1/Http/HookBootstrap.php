<?php
declare(strict_types=1);
namespace CRA1\Theme\Http;

final class HookBootstrap
{
    private static bool $registered = false;
    public static function register(): void
    {
        if (self::$registered || !class_exists('think\\facade\\Event')) return;
        // Uploading source/candidate files must not activate a second security
        // pipeline on a legacy site. Installation or an atomic update commits it.
        $installed=is_file(CRA1_THEME_ROOT.'/runtime/cra1_theme/install.json');
        $current=\CRA1\Theme\Files::json(CRA1_THEME_ROOT.'/runtime/cra1_theme/distribution/current.json',true);
        if(!$installed&&empty($current['backend_root']))return;
        self::$registered = true;
        // AppInit runs before the native HTTP middleware pipeline is resolved.
        \think\facade\Event::listen('HttpRun', static function () {
            if (\CRA1\Theme\Context::active()) {
                app()->bind('app\\admin\\controller\\ViewController', admin\ViewController::class);
            }
            if (\CRA1\Theme\Context::active() && class_exists('think\\template\\driver\\File')) {
                $view = (array)app()->config->get('view', []);
                $storage = strtolower(ltrim((string)($view['compile_type'] ?? 'file'), '\\'));
                if ($storage === '' || $storage === 'file' || $storage === 'think\\template\\driver\\file') {
                    app()->config->set(['compile_type' => \CRA1\Theme\Presentation\TemplateCache::class], 'view');
                }
            }
            // Register on the native controller pipeline, after V10 resolves the customer.
            $cartPath = (string)parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
            if (preg_match('~^/(?:index\.php/)?console/v1/cart(?:/(?:batch|settle|\d+(?:/qty)?))?/?$~D', $cartPath)
                && (isset($_SERVER['HTTP_X_CRA1_CART']) || \CRA1\Theme\Context::memberActive())) {
                app()->middleware->controller(CartWriteGuard::class);
            }
            if (!\CRA1\Theme\Context::memberActive()) return;
            if (($_GET['cra1_transfer'] ?? '') === '1' && ($_SERVER['REQUEST_METHOD'] ?? '') === 'GET'
                && preg_match('~^/(?:index\.php/)?console/v1/order/([1-9][0-9]*)/?$~D', $cartPath, $orderMatch)) {
                $id = (int)$orderMatch[1];
                app()->middleware->controller(static function ($request, $next) use ($id) {
                    $response = $next($request);
                    $payload = $response->getData();
                    $order = $payload['data']['order'] ?? null;
                    if ($order instanceof \think\Model) $order = $order->toArray();
                    if ((int)($payload['status'] ?? 0) !== 200 || !is_array($order) || (int)($order['id'] ?? 0) !== $id
                        || ($order['gateway_sign'] ?? '') !== 'UserCustom'
                        || !in_array($order['status'] ?? '', ['WaitUpload','WaitReview','ReviewFail'], true)) return $response;
                    // Native order detail has already verified customer ownership and order access.
                    // UserCustom's public transfer instructions are its seller_id display field.
                    try {
                        if (!\CRA1\Theme\Security\NativeAuthorization::allows('app\\home\\controller\\PayController::pay')) return $response;
                        $config = \think\facade\Db::name('plugin')->where('module','gateway')->where('name','UserCustom')
                            ->where('status',1)->value('config');
                        $settings = json_decode((string)$config, true);
                        $instructions = htmlspecialchars_decode((string)($settings['seller_id'] ?? ''), ENT_QUOTES);
                        $payload['data']['cra1_transfer_instructions'] = \CRA1\Theme\Content\ContentDocument::normalize($instructions);
                    } catch (\Throwable $e) {
                        // The order and its existing evidence are still usable if this optional read fails.
                        $payload['data']['cra1_transfer_instructions'] = null;
                    }
                    return $response->data($payload)->content(null)->header(['Cache-Control'=>'private, no-store']);
                });
            }
            if (($_GET['cra1_menu_labels'] ?? '') === '1' && ($_SERVER['REQUEST_METHOD'] ?? '') === 'GET') {
                $path = rtrim((string)parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/');
                $scopes = ['/console/v1/product/group/first'=>'first', '/console/v1/product/group/second'=>'second', '/console/v1/product'=>'product'];
                if (isset($scopes[$path])) {
                    $scope = $scopes[$path];
                    app()->middleware->add(static function ($request, $next) use ($scope) {
                        $response = $next($request);
                        $payload = $response->getData();
                        if (($payload['status'] ?? null) != 200 || !is_array($payload['data']['list'] ?? null)) return $response;
                        require_once CRA1_THEME_BACKEND.'/Storage/cart_store.php';
                        $rules = (new \CRA1\Theme\Storage\CartThemeStore(CRA1_THEME_ROOT.'/runtime'))->menuLabels();
                        if (!is_array($rules[$scope] ?? null)) return $response;
                        $labels = \CRA1\Theme\Content\CartMenuLabels::forRows($rules[$scope], $payload['data']['list']);
                        if ($labels) {
                            $payload['data']['cra1_menu_labels'] = $labels;
                            $response->data($payload)->content(null);
                        }
                        return $response->header(['Cache-Control'=>'private, no-store']);
                    });
                }
            }
            // Some product modules own this exact list route and invoke the native
            // controller directly. Handle saved product links before route dispatch.
            if (isset($_GET['product_id']) && strcasecmp((string)parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/cart/goodsList.htm') === 0) {
                app()->middleware->add(static function ($request, $next) {
                    return home\ViewCartController::legacyProductRedirect($request) ?? $next($request);
                });
            }
            // Plugins may call the native cart controller directly. Both paths emit this view hook.
            \think\facade\Event::listen('cart_view_append', [\CRA1\Theme\Presentation\OfficialCart::class, 'adminOrderFrameAssets']);
            \think\facade\Event::listen('clientarea_view_append', [\CRA1\Theme\Presentation\OfficialCart::class, 'domainRegistrationAssets']);
            // Native dispatch resolves this controller through the container.
            // The adapter delegates every other theme/plugin back to V10.
            app()->bind('app\\home\\controller\\ViewClientController', home\ViewClientController::class);
            app()->bind('app\\home\\controller\\ViewCartController', home\ViewCartController::class);
            if (class_exists(MemberGuard::class) && class_exists(OperationGuard::class)) {
                app()->bind('app\\http\\middleware\\CheckHome', MemberGuard::class);
                app()->bind('app\\http\\middleware\\CheckClientOperatePassword', OperationGuard::class);
            }
        });
        if (\CRA1\Theme\Context::memberActive()) Routes::register();
        elseif (\CRA1\Theme\Context::active()) Routes::register(true);
    }
}
