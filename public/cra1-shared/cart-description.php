<?php
/** Unauthenticated projection of the effective description for one visible cart selection. */
declare(strict_types=1);

use CRA1\Theme\Compatibility\CartCatalog;
use CRA1\Theme\Content\CartDescriptions;
use CRA1\Theme\Storage\CartThemeStore;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex');

try {
    $root = dirname(__DIR__, 2);
    if (is_file($root.'/runtime/cra1_theme/distribution/pending.json')) throw new RuntimeException();
    require_once $root.'/cra1-theme/backend/bootstrap.php';
    require_once CRA1_THEME_BACKEND.'/Storage/cart_store.php';
    // Older open pages send all selected IDs from the catalogue, and only a product ID from configuration.
    $placement = $_GET['placement'] ?? (isset($_GET['product_id']) && !isset($_GET['fpg_id']) && !isset($_GET['spg_id']) ? 'product' : 'catalog');
    if (!is_string($placement) || !isset(CartDescriptions::PLACEMENTS[$placement])) {
        http_response_code(400);
        echo '{"status":400}';
        return;
    }
    $rules = (new CartThemeStore($root.'/runtime'))->topDescriptionRules();
    $scope = CartDescriptions::PLACEMENTS[$placement][0];
    $parameter = ['first'=>'fpg_id', 'second'=>'spg_id', 'product'=>'product_id'][$scope];
    $id = CartDescriptions::id($_GET[$parameter] ?? 0);
    $input = [$scope=>$id];
    if ($scope === 'second') $input['first'] = CartDescriptions::id($_GET['fpg_id'] ?? 0);
    $selection = $id && isset($rules[$scope][$id]) ? (new CartCatalog())->selection($input) : [];
    echo json_encode(['status'=>200, 'data'=>CartDescriptions::storefront($rules, $selection, time(), $placement)],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    http_response_code(503);
    echo '{"status":503}';
}
