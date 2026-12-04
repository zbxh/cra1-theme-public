<?php
declare(strict_types=1);
namespace CRA1\Theme\Http;

use app\home\model\CartModel;
use think\facade\Cache;
use think\facade\Db;

/** V10 stores the entire basket, including when it initializes a signed-in read. */
final class CartWriteGuard
{
    public function handle($request, \Closure $next)
    {
        $guard = (string)$request->header('x-cra1-cart', '');
        $method = strtoupper($request->method());
        $client = (int)get_client_id();
        $guest = (string)cookie('cra1_cart_scope');
        if (!$client && !preg_match('/^[0-9a-f]{32}$/D', $guest)) {
            if ($guard === '' && $method === 'GET') return $next($request);
            $guest = bin2hex(random_bytes(16));
            $this->guestCookie('cra1_cart_scope', $guest, $request);
        }
        $owner = $client ? 'client:'.$client : 'guest:'.$guest;
        $lock = 'cra1_cart_'.substr(hash('sha256', $owner), 0, 48);
        $db = Db::connect();
        $acquired = $db->query('SELECT GET_LOCK(?, 5) AS acquired', [$lock], true);
        if ((int)($acquired[0]['acquired'] ?? 0) !== 1) {
            return $this->conflict('购物车正在保存其他操作，请稍后核对商品再试。');
        }
        try {
            // A guest's native cart is a request cookie. Two in-flight requests may carry
            // identical old cookies even after the first response updates the browser.
            $scope = substr(hash('sha256', $owner.':'.(int)get_client_id(false)), 0, 24);
            $generation = $client ? '' : (string)cookie('cra1_cart_generation');
            if (!$client && $method !== 'GET') {
                $current = (string)Cache::get($lock.':generation', '');
                if ($current !== '' && !hash_equals($current, $generation)) {
                    return $this->conflict('购物车已更新，请刷新后核对商品。');
                }
            }
            if ($guard !== '' && $method !== 'GET') {
                $basket = (new CartModel())->indexCart()['list'];
                if (!preg_match('/^[a-f0-9]{64}$/D', $guard) ||
                    !hash_equals($this->revision($basket, $scope, $generation), $guard)) {
                    return $this->conflict('购物车已更新，请返回购物车核对商品后再操作。');
                }
                $path = rtrim($request->pathinfo(), '/');
                $issue = self::domainIssue($basket, $method, basename($path), $request->param());
                if ($issue !== '') {
                    return json(['status'=>422, 'code'=>'DOMAIN_REGISTRATION_QUANTITY', 'msg'=>$issue], 422)
                        ->header(['Cache-Control'=>'private, no-store']);
                }
            }
            $response = $next($request);
            $payload = $response->getData();
            if (!is_array($payload) || (int)($payload['status'] ?? 0) !== 200) return $response;
            if (!$client && $method !== 'GET') {
                $generation = bin2hex(random_bytes(12));
                Cache::set($lock.':generation', $generation, 2592000);
                $this->guestCookie('cra1_cart_generation', $generation, $request);
            }
            if ($guard === '') return $response;
            $rows = $method === 'GET' ? ($payload['data']['list'] ?? null) : (new CartModel())->indexCart()['list'];
            if (!is_array($rows)) return $response;
            $payload['data']['cra1_revision'] = $this->revision($rows, $scope, $generation);
            if ($method !== 'GET' && $request->header('x-cra1-cart-list') === '1') {
                $payload['data']['cra1_list'] = $rows;
            }
            return $response->data($payload)->content(null)->header(['Cache-Control'=>'private, no-store']);
        } finally {
            $db->query('SELECT RELEASE_LOCK(?)', [$lock], true);
        }
    }

    private function conflict(string $message)
    {
        return json(['status'=>409, 'code'=>'CART_CHANGED', 'msg'=>$message], 409)
            ->header(['Cache-Control'=>'private, no-store']);
    }

    /** One registration per DNS name, across terms, products and native batch adds. */
    public static function domainIssue(array $rows, string $method, string $action, array $params): string
    {
        if ($method === 'DELETE') return '';
        $nameOf = static function (array $row): string {
            if ((int)(((array)($row['customfield'] ?? []))['is_domain'] ?? 0) !== 1) return '';
            $name = rtrim(trim((string)(((array)($row['config_options'] ?? []))['domain'] ?? '')), '.');
            if ($name !== '' && function_exists('idn_to_ascii')) $name = idn_to_ascii($name, IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46) ?: $name;
            return strtolower($name);
        };
        $names = array_map($nameOf, $rows);
        $counts = array_count_values($names);
        $duplicate = '该域名已在购物车中。请保留需要的注册年限，移除重复条目。';
        $one = '一个域名只能注册一份，请在域名购物车中将数量调整为 1。';
        if ($method === 'POST' && $action === 'settle') {
            foreach ((array)($params['positions'] ?? []) as $pos) {
                if (!is_scalar($pos)) continue;
                $name = $names[$pos] ?? '';
                if ($name === '') continue;
                if ($counts[$name] > 1) return $duplicate;
                if ((int)$rows[$pos]['qty'] !== 1) return $one;
            }
        } elseif ($method === 'PUT' && $action === 'qty') {
            $pos = $params['position'] ?? null;
            if (is_scalar($pos) && ($names[$pos] ?? '') !== '' && (int)($params['qty'] ?? 0) !== 1) return $one;
        } elseif (($method === 'POST' && $action === 'cart') || ($method === 'PUT' && ctype_digit($action))) {
            if ($method === 'PUT' && isset($names[(int)$action])) --$counts[$names[(int)$action]];
            foreach ($method === 'POST' && !empty($params['products']) ? (array)$params['products'] : [$params] as $entry) {
                if (!is_array($entry) || ($name = $nameOf($entry)) === '') continue;
                if (!empty($counts[$name])) return $duplicate;
                if ((int)($entry['qty'] ?? 0) !== 1) return $one;
                $counts[$name] = 1;
            }
        }
        return '';
    }

    private function guestCookie(string $name, string $value, $request): void
    {
        cookie($name, $value, ['expire'=>2592000, 'httponly'=>true, 'secure'=>$request->isSsl(), 'path'=>'/', 'samesite'=>'Lax']);
    }

    private function revision(array $rows, string $scope, string $generation): string
    {
        $hash = hash_init('sha256');
        hash_update($hash, $scope.':'.$generation."\n");
        foreach ($rows as $row) {
            // Names, stock, displayed prices and currency are not cart identity.
            $fields = [(int)$row['product_id'], (int)$row['qty'], $row['config_options'] ?? [],
                $row['customfield'] ?? [], $row['self_defined_field'] ?? []];
            hash_update($hash, json_encode($fields, JSON_THROW_ON_ERROR)."\n");
        }
        // A stable owner prefix lets a preserved edit be explicitly reconciled after
        // reordering, without applying it to another logged-in customer or guest cart.
        return $scope.substr(hash_final($hash), 0, 40);
    }
}
