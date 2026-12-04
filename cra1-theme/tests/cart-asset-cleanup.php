<?php
declare(strict_types=1);
use CRA1\Theme\Files;
use CRA1\Theme\Release\CartAssetCleanup;
use CRA1\Theme\Release\Updater;

define('CRA1_THEME_BACKEND', dirname(__DIR__).'/backend');
require CRA1_THEME_BACKEND.'/bootstrap.php';
$archive = new ZipArchive();
if ($argc !== 2 || $archive->open($argv[1]) !== true) throw new RuntimeException('需要已交付的 17.8.9 安装 ZIP');
$old = json_decode($archive->getFromName('cra1-theme/release.json'),true);
if ($old['version'] !== 'v17.8.9') throw new RuntimeException('测试基线不匹配');
$root = sys_get_temp_dir().'/cra1-cart-cleanup-'.bin2hex(random_bytes(5));
$dist = $root.'/runtime/cra1_theme/distribution';
$history = 'fixture-cleanup-'.bin2hex(random_bytes(5));
$dir = $dist.'/history/'.$history;
$next = ['asset_bases'=>['cart'=>'/cart/template/pc/cra1/releases/fixture-cleanup'], 'backend_root'=>'candidate',
    'files'=>['candidate/Release/CartAssetCleanup.php'=>[]], 'references'=>[]];
$checks=0;
function verify($condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
    ++$GLOBALS['checks'];
}
try {
    $prefix = 'public'.$old['asset_bases']['cart'].'/';
    $paths=[];
    foreach ($old['files'] as $path=>$row) if (strpos($path,$prefix) === 0) {
        $bytes=$archive->getFromName($path);
        verify(hash('sha256',$bytes)===$row['sha256'],'旧包内容完整');
        Files::atomic($root.'/'.$path,$bytes,0644);
        $paths[]=$path;
    }
    verify(count($paths)===24,'旧购物车文件数量');
    [$changed,$removed,$linked,$referenced,$lateChange,$absent,$stillListed]=$paths;
    Files::atomic($root.'/'.$changed,'merchant',0644);
    unlink($root.'/'.$linked);
    symlink($root.'/'.$changed,$root.'/'.$linked);
    unlink($root.'/'.$absent);
    $next['references']['public/cart/template/mobile/cra1/current.css']=$referenced;
    $next['files'][$stillListed]=[];
    Files::atomic($root.'/'.$prefix.'merchant.js','merchant script');
    $active=$next;$active['asset_bases']['cart']=$old['asset_bases']['cart'];
    verify(!CartAssetCleanup::prepare($root,$active,$history),'当前版本目录受保护');
    verify(CartAssetCleanup::prepare($root,$next,$history),'准备旧资源备份');
    verify(is_file($root.'/'.$removed),'切换前旧资源仍可用');
    Files::putJson($dist.'/current.json',['history'=>$history]);
    Files::putJson($dist.'/pending.json',['state'=>'prepared']);
    try{CartAssetCleanup::finish($root,$history);throw new LogicException('不应清理未提交更新');}
    catch(RuntimeException $e){verify(is_file($root.'/'.$removed),'未提交事务禁止清理');}
    unlink($dist.'/pending.json');
    Files::atomic($root.'/'.$lateChange,'changed after preflight');
    $saved=$dir.'/cart-assets/'.$removed;
    $bytes=Files::read($saved);Files::atomic($saved,'damaged');
    $failed=CartAssetCleanup::finish($root,$history);
    verify($failed['state']==='pending' && strpos($failed['reason'],$removed)!==false && is_file($root.'/'.$removed),'备份损坏时暂停且能定位文件');
    Files::atomic($saved,$bytes,0600);
    // A previous worker removed this verified file and then lost its response.
    unlink($root.'/'.$removed);
    $result=(new Updater($root,'cra1admin'))->retryCartCleanup($history);
    verify($result['state']==='complete' && $result['removed']===18,'恢复未完成清理，数量准确');
    verify(count($result['kept'])===3 && Files::read($root.'/'.$changed)==='merchant' && is_link($root.'/'.$linked),'保留商家文件和链接');
    verify(is_file($root.'/'.$referenced)&&is_file($root.'/'.$stillListed)&&is_file($root.'/'.$prefix.'merchant.js'),'保留在用依赖和额外文件');
    verify(CartAssetCleanup::finish($root,$history)===$result,'重复清理幂等');
    Files::atomic($root.'/'.$removed,'new merchant file');
    try{CartAssetCleanup::restore($root,$dir);throw new LogicException('回退应识别冲突');}
    catch(RuntimeException $e){verify(Files::read($root.'/'.$removed)==='new merchant file','回退保护升级后的自定义文件');}
    unlink($root.'/'.$removed);
    CartAssetCleanup::restore($root,$dir);CartAssetCleanup::restore($root,$dir);
    verify(Files::read($root.'/'.$removed)===$bytes && (fileperms($root.'/'.$removed)&0777)===0644,'回退恢复原字节及权限');
    verify(!file_exists($root.'/'.$absent)&&Files::read($root.'/'.$lateChange)==='changed after preflight','还原保留原有站点差异');
    echo "购物车升级清理通过 ".$checks." 项检查\n";
} finally {
    $archive->close();
    if(is_dir($root)){
        foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root,FilesystemIterator::SKIP_DOTS),RecursiveIteratorIterator::CHILD_FIRST) as $f){
            if($f->isLink()||!$f->isDir())unlink($f->getPathname());else rmdir($f->getPathname());
        }
        rmdir($root);
    }
}
