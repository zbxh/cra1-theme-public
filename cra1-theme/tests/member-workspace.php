<?php
declare(strict_types=1);
use CRA1\Theme\Storage\MemberWorkspace;
foreach (['Failure','Files','Storage/MemberWorkspace'] as $file) require __DIR__.'/../backend/'.$file.'.php';
$dir=sys_get_temp_dir().'/cra1-workspace-'.bin2hex(random_bytes(8));
function check($value, string $msg): void { if (!$value) throw new RuntimeException($msg); }
try {
    $main=new MemberWorkspace($dir,7,7);
    $sub=new MemberWorkspace($dir,7,12);
    check($main->read()['layout']===null && $sub->read()['actor']==='7.12','legacy account defaults');
    $policy=MemberWorkspace::policy(['enabled'=>0,'modules'=>[['id'=>'renew','visible'=>1,'allowed'=>1,'style'=>'calendar','width'=>'full']]]);
    check(count($policy['modules'])===13 && $policy['modules'][0]['style']==='calendar' && !$policy['enabled'],'site defaults and style');
    $a=$sub->change(['action'=>'layout','revision'=>0,'layout'=>['rows'=>[['id'=>'renew','style'=>'calendar'],['id'=>'unknown'],['id'=>'renew']],
        'links'=>['/security.htm?tab=ssh','/security.htm?tab=ssh','https://example.invalid/'],'hosts'=>[17,17,19]]]);
    check($a['status']===200 && count($a['data']['layout']['rows'])===1 && count($a['data']['layout']['links'])===1 && $a['data']['layout']['hosts']===[17,19],'personal layout normalization');
    check($main->read()['layout']===null && (new MemberWorkspace($dir,7,12))->read()===$a['data'],'account isolation and cross-device persistence');
    check($sub->change(['action'=>'layout','revision'=>0,'layout'=>null])['status']===409,'stale layout rejected');
    $filter=['name'=>'华东资源','category'=>'menu-a','tab'=>'expiring','keywords'=>'上海','pinned'=>true,'home'=>true];
    $f=$sub->change(['action'=>'filter','revision'=>0,'filter'=>$filter]);
    $id=$f['data']['filters'][0]['id'];
    check($f['data']['filters'][0]===['id'=>$id]+$filter || $f['data']['filters'][0]==['id'=>$id]+$filter,'all filter conditions persisted');
    check($sub->change(['action'=>'layout','revision'=>1,'layout'=>null])['data']['filters'][0]['id']===$id,'reset retains saved filters');
    $filter['home']=false;
    check(!$sub->change(['action'=>'filter','id'=>$id,'revision'=>1,'filter'=>$filter])['data']['filters'][0]['home'],'home shortcut can be hidden');
    check($sub->change(['action'=>'delete','revision'=>1,'id'=>$id])['status']===409,'stale filter rejected');
    $filter['name']='华东生产机';
    $edited=$sub->change(['action'=>'filter','id'=>$id,'revision'=>2,'filter'=>$filter]);
    check($edited['status']===200 && $edited['data']['filters']==[['id'=>$id]+$filter],'rename preserves shortcut and criteria');
    $filter['keywords']='杭州'; $filter['pinned']=false;
    check($sub->change(['action'=>'filter','id'=>$id,'revision'=>3,'filter'=>$filter])['data']['filters']==[['id'=>$id]+$filter],'replace conditions in place');
    check($sub->change(['action'=>'filter','id'=>$id,'revision'=>3,'filter'=>$filter])['status']===409,'overlapping edit rejected');
    check($main->read()['filters']===[],'preferences remain isolated from the main account');
    check($sub->change(['action'=>'delete','revision'=>4,'id'=>$id])['data']['filters']===[],'delete filter');
    echo "Member workspace persistence, revisions, defaults and actor isolation passed\n";
} finally {
    if (is_dir($dir)) {
        $files=new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir,FilesystemIterator::SKIP_DOTS),RecursiveIteratorIterator::CHILD_FIRST);
        foreach($files as $file) $file->isDir()?rmdir($file->getPathname()):unlink($file->getPathname());
        rmdir($dir);
    }
}
