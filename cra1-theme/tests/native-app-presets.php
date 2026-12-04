<?php
declare(strict_types=1);

namespace think\facade {
    final class Db
    {
        public static bool $enabled = true;
        public static function name(string $name): self
        {
            if ($name !== 'plugin') throw new \LogicException('Tasks are provided by the module API.');
            return new self();
        }
        public function where(string $field, $value): self { return $this; }
        public function find(): ?array { return self::$enabled ? ['name'=>'MfCloud'] : null; }
    }
}

namespace server\mf_cloud\controller\home {
    final class CloudController {}
    final class AppPresetController
    {
        public function tasks(): void {}
        public function logs(): void {}
    }
}

namespace {
    use CRA1\Theme\Compatibility\Capabilities;
    use think\facade\Db;

    function parse_name(string $name, int $type): string { return 'MfCloud'; }
    require dirname(__DIR__).'/backend/Compatibility/Capabilities.php';

    define('CRA1_THEME_ROOT', sys_get_temp_dir().'/cra1-app-preset-'.bin2hex(random_bytes(8)));
    $module = CRA1_THEME_ROOT.'/public/plugins/server/mf_cloud';
    mkdir($module, 0700, true);
    $file = $module.'/route.php';
    $memo = new ReflectionProperty(Capabilities::class, 'memo');
    $memo->setAccessible(true);
    $check = static function (bool $expected, string $case) use ($memo): void {
        $memo->setValue(null, []);
        if (Capabilities::appPresets() !== $expected) throw new RuntimeException($case);
    };

    try {
        $check(false, 'A controller without a route file does not expose the task tab.');
        file_put_contents($file, "<?php Route::get('mf_cloud/:id/status', 'CloudController@status');");
        $check(false, 'Modules without task routes retain their ordinary product controls.');
        file_put_contents($file, "<?php Route::get('mf_cloud/:id/app_preset_task', 'AppPresetController@tasks');");
        $check(true, 'A module that serves tasks through its API needs no local task table.');
        Db::$enabled = false;
        $check(false, 'Disabling the module removes the capability.');
        echo json_encode(['status'=>'passed', 'checks'=>4]).PHP_EOL;
    } finally {
        if (is_file($file)) unlink($file);
        for ($dir=$module; $dir !== dirname(CRA1_THEME_ROOT); $dir=dirname($dir)) rmdir($dir);
    }
}
