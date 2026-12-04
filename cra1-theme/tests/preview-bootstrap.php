<?php
declare(strict_types=1);
/** An installed site must preview without initializing the native HTTP app. */
$root=dirname(__DIR__,2);
define('CRA1_THEME_ROOT',$root);
if(!defined('CRA1_THEME_BACKEND'))define('CRA1_THEME_BACKEND',$root.'/cra1-theme/backend');
define('CRA1_THEME_PREVIEW_DISPLAY_ONLY',true);
class PreviewUnavailableNativeEvent {
    public static int $calls=0;
    public static function listen($event,$listener): void {self::$calls++;throw new RuntimeException('Native HTTP container must not be used in a draft preview');}
}
class_alias(PreviewUnavailableNativeEvent::class,'think\\facade\\Event');
$registered=[];
function add_hook($name,$callback): void {$GLOBALS['registered'][]=$name;}
function runtime_path(): string {return CRA1_THEME_ROOT.'/runtime/';}
$GLOBALS['THEME_VERIFIED_PREVIEW']=['domain'=>'website','config'=>['cap1_title'=>'未保存的预览文案'],'expires'=>time()+900];
require $root.'/public/web/cra1/controller/Cra1.php';
require $root.'/public/web/cra1/controller/hooks.php';
$checks=0;
foreach([
    [PreviewUnavailableNativeEvent::$calls===0,'Native HTTP event service is not used'],
    [count($registered)===0,'No business or presentation hooks are registered'],
    [function_exists('cra1_theme_config'),'Display configuration resolver is available'],
    [function_exists('cra1_render_page_modules'),'Real page module renderer is available'],
    [function_exists('cra1_page_hero_resolve'),'Real hero resolver is available'],
]as[$ok,$label]){if(!$ok)throw new RuntimeException($label);$checks++;}
$config=cra1_theme_config();
if(($config['cap1_title']??'')!=='未保存的预览文案')throw new RuntimeException('The preview uses the unsaved configuration, not site storage');
$checks++;
$legacyNews='按分类浏览新闻资讯，分类内容以接口返回数据为准。';
foreach([$legacyNews=>'选择感兴趣的分类，查看相关新闻。','自定义简介'=>'自定义简介',''=>''] as $original=>$expected) {
    $saved=['page_hero_rows_text'=>'news-classify|新闻|'.$original,'_page_explicit_fields'=>['page_hero_rows_text']];
    if (cra1_page_hero_resolve('news-classify',$saved)['page_hero_desc']!==$expected) throw new RuntimeException('Saved news descriptions preserve customer copy and empty values');
    $checks++;
}
$key='copy_core_form_text';
$legacy="txt3|请选择建议类型\ntxt4|暂无可用反馈类型\ntxt5|已收到\ntxt6|简称\ntxt9|选填联系方式";
$saved=[$key=>$legacy,'_page_explicit_fields'=>[$key]];
$map=cra1_copy_effective_map('feedback','core_form',$saved);
foreach(['txt1'=>'请选择建议类型','txt2'=>'当前暂不支持在线反馈。如需帮助，请联系客服。','txt3'=>'已收到','txt4'=>'简称','contact_label'=>'选填联系方式'] as $field=>$expected) {
    if ($map[$field]!==$expected) throw new RuntimeException('Legacy feedback fields render in their original positions');
    $checks++;
}
$saved[$key]="txt2|请提交服务工单\ntxt4|";
$map=cra1_copy_effective_map('feedback','core_form',$saved);
if($map['txt2']!=='请提交服务工单' || $map['txt4']!=='')throw new RuntimeException('Custom feedback actions and blank prompts are preserved');
$checks++;
echo json_encode(['status'=>'passed','checks'=>$checks,'production_writes'=>0]).PHP_EOL;
