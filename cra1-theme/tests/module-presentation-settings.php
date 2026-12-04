<?php
declare(strict_types=1);
use CRA1\Theme\Compatibility\ModulePresentation;
use CRA1\Theme\Files;

foreach (['Failure', 'Files', 'Compatibility/ModulePresentation'] as $name) require __DIR__.'/../backend/'.$name.'.php';
$root = sys_get_temp_dir().'/cra1-module-presentation-'.bin2hex(random_bytes(6));
$settings = new ModulePresentation($root);
$catalogue = [
    'modules'=>[['name'=>'direct_admin','label'=>'DirectAdmin'], ['name'=>'mf_cloud','label'=>'魔方云'], ['name'=>'mf_cloud_ip','label'=>'魔方云 IP']],
    'res_modules'=>[['name'=>'direct_admin','label'=>'DirectAdmin 代理'], ['name'=>'idcsmart_common','label'=>'通用产品']],
];
$file = $root.'/runtime/cra1_theme/module-presentation.json';
function verify($condition, string $message): void { if (!$condition) throw new RuntimeException($message); }
$key = 'server:direct_admin';
$defaults = ['cart'=>ModulePresentation::STYLED,'panel'=>ModulePresentation::STYLED];
try {
    $listing = $settings->listing($catalogue);
    $rows = array_column($listing['modules'], null, 'key');
    verify(array_keys($rows) === [$key, 'server:mf_cloud_ip', 'reserver:direct_admin'], 'only supported third-party module keys are listed');
    verify(array_keys($listing['modes']) === ['styled', 'cra1', 'official'] && $listing['default_mode'] === 'styled', 'one ordered list of presentation modes');
    verify(array_intersect_key($rows[$key], $defaults) === $defaults && !is_file($file), 'unset modules use the new default without writing settings');

    Files::putJson($file, ['modules'=>[$key=>['cart'=>'official'], 'server:old_module'=>['panel'=>'official']]]);
    verify($settings->mode($key, 'cart') === 'official' && $settings->mode($key, 'panel') === 'styled', 'old official override survives upgrade and its unset field gets the default');
    $previous = ['cart'=>'official','panel'=>'styled'];
    $settings->save($catalogue, ['key'=>$key, 'previous'=>$previous,'cart'=>'official','panel'=>'cra1']);
    verify($settings->mode($key, 'cart') === 'official' && $settings->mode($key, 'panel') === 'cra1', 'cart and panel choices are independent');
    verify($settings->mode('reserver:direct_admin', 'cart') === 'styled', 'server and reseller choices are independent');
    verify($settings->mode('server:old_module', 'panel') === 'official', 'settings for modules no longer in the catalogue are retained');
    try {
        $settings->save($catalogue, ['key'=>$key, 'previous'=>$previous,'cart'=>'cra1','panel'=>'official']);
        throw new RuntimeException('Stale update accepted');
    } catch (InvalidArgumentException $expected) {
        verify($settings->mode($key, 'cart') === 'official', 'stale saves leave the current choices in place');
    }
    $previous = ['cart'=>'official','panel'=>'cra1'];
    try {
        $settings->save($catalogue, ['key'=>$key, 'previous'=>$previous,'cart'=>['styled'],'panel'=>'official']);
        throw new RuntimeException('Invalid mode accepted');
    } catch (InvalidArgumentException $expected) {
        verify($settings->mode($key, 'panel') === 'cra1', 'invalid modes are rejected without saving');
    }
    $settings->save($catalogue, ['key'=>$key,'previous'=>$previous,'cart'=>'cra1','panel'=>'official']);
    $reloaded = new ModulePresentation($root);
    verify($reloaded->mode($key, 'cart') === 'cra1' && $reloaded->mode($key, 'panel') === 'official', 'both prior presentation choices persist');
    $settings->save($catalogue, ['key'=>$key,'previous'=>['cart'=>'cra1','panel'=>'official']]+$defaults);
    verify(Files::json($file)['modules'] === ['server:old_module'=>['panel'=>'official']], 'reverting to default removes only that module override');
    echo "Module presentation settings passed\n";
} finally {
    foreach ([$file, $file.'.lock'] as $entry) if (is_file($entry)) unlink($entry);
    foreach (['/runtime/cra1_theme','/runtime',''] as $dir) if (is_dir($root.$dir)) rmdir($root.$dir);
}
