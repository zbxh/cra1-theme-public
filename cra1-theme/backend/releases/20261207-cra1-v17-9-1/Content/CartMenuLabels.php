<?php
declare(strict_types=1);

namespace CRA1\Theme\Content;

use InvalidArgumentException;

final class CartMenuLabels
{
    public const SCOPES = ['first', 'second', 'product'];

    public static function defaults(): array
    {
        return array_fill_keys(self::SCOPES, []);
    }

    private static function rule($value, bool $strict): ?array
    {
        static $presets;
        if ($presets === null) $presets = json_decode(file_get_contents(__DIR__.'/../Storage/cart-menu-label-presets.json'), true);
        $text = is_string($value['text'] ?? null) ? trim($value['text']) : null;
        $preset = $value['preset'] ?? 'gold';
        $shine = $value['shine'] ?? false;
        if (!is_array($value) || array_diff_key($value, ['text'=>1, 'preset'=>1, 'shine'=>1])
            || $text === null || !preg_match('/^[^\p{Cc}\r\n]{0,12}$/uD', $text)
            || !is_string($preset) || !isset($presets[$preset]) || !is_bool($shine)) {
            if ($strict) throw new InvalidArgumentException('菜单标签须使用单行文字（最多 12 个字符）、预置外观和扫光开关。');
            return null;
        }
        return $text === '' ? null : ['text'=>$text, 'preset'=>$preset, 'shine'=>$shine];
    }

    public static function normalize($input, bool $strict = false): array
    {
        $result = self::defaults();
        if (!is_array($input) || array_diff_key($input, $result)) {
            if ($strict) throw new InvalidArgumentException('菜单标签仅支持一级分组、二级分组和商品。');
            if (!is_array($input)) return $result;
        }
        foreach (self::SCOPES as $scope) {
            if (!array_key_exists($scope, $input)) continue;
            if (!is_array($input[$scope])) {
                if ($strict) throw new InvalidArgumentException('菜单标签的对象清单格式不正确。');
                continue;
            }
            foreach ($input[$scope] as $id => $value) {
                if (!CartDescriptions::id($id)) {
                    if ($strict) throw new InvalidArgumentException('菜单标签的分组或商品编号无效。');
                    continue;
                }
                $rule = self::rule($value, $strict);
                if ($rule !== null) $result[$scope][$id] = $rule;
            }
        }
        return $result;
    }

    /** Use the actual V10 response, including visitor permissions and plugin filters. */
    public static function forRows(array $rules, array $rows): array
    {
        $labels = [];
        foreach ($rows as $row) {
            $id = CartDescriptions::id($row['id'] ?? null);
            if (!$id || !isset($rules[$id]) || (int)($row['hidden'] ?? 0) === 1) continue;
            $label = self::rule($rules[$id], false);
            if ($label !== null) $labels[$id] = $label;
        }
        return $labels;
    }
}
