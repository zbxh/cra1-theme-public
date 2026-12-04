<?php
declare(strict_types=1);
namespace CRA1\Theme\Release;

use CRA1\Theme\Diagnostics as ThemeDiagnostics;
use CRA1\Theme\Failure;
use CRA1\Theme\Files;

/** Retire only the published 17.8.9 cart assets. The receipt belongs to one update's private backup. */
final class CartAssetCleanup
{
    private const PREFIX = 'public/cart/template/pc/cra1/releases/';
    private const RECEIPT = '/cart-cleanup.json';

    private static function originals(): array
    {
        $catalog = Files::json(__DIR__.'/cart-assets-v17.8.9.json');
        $paths = [];
        foreach ($catalog['releases'] as $release) {
            foreach ($catalog['files'] as $relative => $hash) {
                $path = Manifest::path(self::PREFIX.$release.'/'.$relative);
                if (!preg_match('~^[a-z0-9-]+/(css|js)/[a-zA-Z0-9_-]+\.(css|js)$~D', $relative)
                    || !preg_match('/^[a-f0-9]{64}$/D', $hash)) throw new \RuntimeException('旧购物车文件清单损坏，请重新上传完整安装包。');
                $paths[$path] = $hash;
            }
        }
        return $paths;
    }

    private static function backup(string $root, string $history): string
    {
        if (!preg_match('/^[a-z0-9][a-z0-9-]{3,80}-[a-f0-9]{10}$/D', $history)) throw new \RuntimeException('购物车清理记录与本次更新不匹配。');
        $dir = $root.'/runtime/cra1_theme/distribution/history/'.$history;
        Files::noLinks($dir);
        return $dir;
    }

    private static function protectedPaths(array $manifest): array
    {
        $paths = [];
        foreach ($manifest['asset_bases'] ?? [] as $base) $paths[] = 'public/'.trim($base, '/');
        foreach ($manifest['references'] ?? [] as $source => $target) {
            $paths[] = $source;
            $paths[] = $target;
        }
        return array_unique($paths);
    }

    // A link or a directory at an expected file is a local customization.
    private static function inspect(string $root, string $path): string
    {
        $file = $root.'/'.$path;
        clearstatcache(true);
        for ($part = $file; $part !== $root; $part = dirname($part)) {
            if (is_link($part)) return '保留站点自定义链接';
            if (is_dir($part) && !is_executable($part)) throw new Failure('读取目录', $part, 'Permission denied');
        }
        Files::noLinks($file);
        if (!file_exists($file)) return 'missing';
        if (!is_file($file)) return '该位置已换成其他类型的文件';
        return Failure::attempt('读取文件', $file, static function () use ($file) { return hash_file('sha256', $file); });
    }

    public static function prepare(string $root, array $manifest, string $history): bool
    {
        // A retained newer backend may be applying an older or mixed-release package.
        $base = 'public'.($manifest['asset_bases']['cart'] ?? '');
        if (strpos($base, self::PREFIX) !== 0 || !isset($manifest['files'][($manifest['backend_root'] ?? '').'/Release/CartAssetCleanup.php'])) return false;
        $dir = self::backup($root, $history);
        $protected = self::protectedPaths($manifest);
        $receipt = ['state'=>'ready', 'files'=>[], 'kept'=>[], 'removed'=>0, 'reason'=>''];
        foreach (self::originals() as $path => $hash) {
            if (isset($manifest['files'][$path])) continue;
            foreach ($protected as $inUse) {
                if ($path === $inUse || strpos($path, $inUse.'/') === 0) continue 2;
            }
            $observed = self::inspect($root, $path);
            if ($observed === 'missing') continue;
            if ($observed !== $hash) {
                $receipt['kept'][$path] = strlen($observed) === 64 && ctype_xdigit($observed) ? '文件内容已修改' : $observed;
                continue;
            }
            $file = $root.'/'.$path;
            if (!is_writable(dirname($file))) throw new Failure('移出主题文件', $file, 'Permission denied', 0644);
            $bytes = Files::read($file);
            if (hash('sha256', $bytes) !== $hash) {
                $receipt['kept'][$path] = '文件在更新期间被修改';
                continue;
            }
            $saved = $dir.'/cart-assets/'.$path;
            Files::atomic($saved, $bytes, 0600);
            if (hash_file('sha256', $saved) !== $hash) throw new \RuntimeException('旧购物车文件备份校验失败：'.$path);
            $receipt['files'][$path] = fileperms($file) & 0777;
        }
        if (!$receipt['files'] && !$receipt['kept']) return false;
        Files::putJson($dir.self::RECEIPT, $receipt, 0600);
        return true;
    }

    private static function receipt(string $dir): array
    {
        return Files::json($dir.self::RECEIPT, true);
    }

    public static function summary(string $dir): ?array
    {
        $record = self::receipt($dir);
        if (!$record) return null;
        return array_intersect_key($record, array_flip(['state','removed','kept','reason']));
    }

    private static function validateBackups(string $dir, array $record): array
    {
        $originals = self::originals();
        foreach ($record['files'] as $path => $mode) {
            if (!isset($originals[$path]) || !is_int($mode) || $mode < 0 || $mode > 0777) throw new \RuntimeException('购物车文件恢复清单损坏。');
            $file = $dir.'/cart-assets/'.$path;
            Files::noLinks($file);
            if (!is_file($file) || hash_file('sha256', $file) !== $originals[$path]) throw new \RuntimeException('购物车文件备份缺失或损坏：'.$path);
        }
        return $originals;
    }

    /** Caller holds the update lock. No public file is touched before the new release has committed. */
    public static function finish(string $root, string $history): ?array
    {
        $dir = self::backup($root, $history);
        $record = self::receipt($dir);
        if (!$record || $record['state'] === 'complete') return self::summary($dir);
        $dist = $root.'/runtime/cra1_theme/distribution';
        $current = Files::json($dist.'/current.json', true);
        if (($current['history'] ?? '') !== $history || is_file($dist.'/pending.json')) throw new \RuntimeException('当前版本已变化，请刷新备份记录。');
        try {
            $originals = self::validateBackups($dir, $record);
            foreach ($record['files'] as $path => $mode) {
                if (isset($record['kept'][$path])) continue;
                $observed = self::inspect($root, $path);
                if ($observed === 'missing') continue;
                if ($observed !== $originals[$path]) {
                    $record['kept'][$path] = '文件在更新期间被修改';
                    continue;
                }
                $file = $root.'/'.$path;
                Failure::attempt('移出主题文件', $file, static function () use ($file) { return unlink($file); }, 0644);
            }
            $record['state'] = 'complete';
            $record['removed'] = count(array_diff_key($record['files'], $record['kept']));
            $record['reason'] = '';
        } catch (\Throwable $error) {
            $record['state'] = 'pending';
            $record['reason'] = ThemeDiagnostics::reason($error, $root);
        }
        Files::putJson($dir.self::RECEIPT, $record, 0600);
        return self::summary($dir);
    }

    /** Restore assets before the old cart URL becomes active again. Safe to repeat after a lost response. */
    public static function restore(string $root, string $dir): void
    {
        $record = self::receipt($dir);
        if (!$record) return;
        $originals = self::validateBackups($dir, $record);
        foreach ($record['files'] as $path => $mode) {
            if (isset($record['kept'][$path])) continue;
            $observed = self::inspect($root, $path);
            if ($observed === $originals[$path]) continue;
            if ($observed !== 'missing') throw new \RuntimeException('回退遇到站点自定义文件，请先备份并移走该文件，再重试：'.$path);
            Files::atomic($root.'/'.$path, Files::read($dir.'/cart-assets/'.$path), $mode);
            if (self::inspect($root, $path) !== $originals[$path]) throw new \RuntimeException('旧购物车文件恢复校验失败：'.$path);
        }
    }

    /** 17.8.9 loads the verified candidate's migration inside its locked transaction. Its own journal cannot describe deletions. */
    public static function fromLegacyUpdater(string $root): void
    {
        $dist = $root.'/runtime/cra1_theme/distribution';
        $journal = Files::json($dist.'/pending.json', true);
        if (($journal['state'] ?? '') !== 'prepared' || empty($journal['backup'])) return;
        $manifest = Files::json($root.'/cra1-theme/release.json');
        if (($journal['release'] ?? '') !== ($manifest['release'] ?? null) || __DIR__ !== $root.'/'.($manifest['backend_root'] ?? '').'/Release') return;
        $id = basename($journal['backup']);
        if (self::backup($root, $id) !== $journal['backup']) throw new \RuntimeException('更新备份目录归属异常。');
        if (!self::prepare($root, $manifest, $id)) return;
        register_shutdown_function(static function () use ($root, $dist, $id) {
            try {
                Files::locked($dist.'/update.lock', static function () use ($root, $dist, $id) {
                    $current = Files::json($dist.'/current.json', true);
                    if (($current['history'] ?? '') === $id && !is_file($dist.'/pending.json')) self::finish($root, $id);
                });
            } catch (\Throwable $error) {
                ThemeDiagnostics::record($error, '清理旧购物车文件', $root);
            }
        });
    }
}
