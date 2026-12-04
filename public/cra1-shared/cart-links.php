<?php
/** CRA1 theme cart entry URLs. No configuration or business data is written. */
declare(strict_types=1);

function cra1_cart_product_url($productId, array $query = [], array $category = []): string
{
    unset($query['id'], $query['product_id'], $query['view_html'], $query['embed'], $query['view_embed'], $query['embed_nonce'], $query['standalone'], $query['iframe_token'], $query['admin_order_mobile']);
    $id = is_scalar($productId) && preg_match('/^[0-9]+$/D', (string)$productId) ? (int)$productId : 0;
    $page = '/cart/goodsList.htm';
    if ($id > 0) {
        unset($query['fpg_id'], $query['spg_id']);
        if (in_array($category['type'] ?? '', ['domain', 'ssl'], true)
            && (int)($category['parent_id'] ?? 0) > 0 && (int)($category['id'] ?? 0) > 0) {
            $query = ['fpg_id' => (int)$category['parent_id'], 'spg_id' => (int)$category['id']] + $query;
        } else {
            $page = '/cart/goods.htm';
            $query = ['id' => $id] + $query;
        }
    }
    return $page . ($query ? '?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986) : '');
}

