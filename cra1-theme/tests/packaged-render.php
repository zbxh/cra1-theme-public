<?php
declare(strict_types=1);
use CRA1\Theme\Compatibility\ModulePresentation;

// Render actual packaged templates with isolated data. Native libraries are read-only fixtures.
$site=realpath($argv[1]??'');$native=realpath($argv[2]??'');
if(!$site||!$native||$site===$native||!is_file($native.'/vendor/autoload.php'))throw new RuntimeException('Use an extracted candidate and an explicit native fixture root');
define('IDCSMART_ROOT',$site.'/');
function runtime_path(){return IDCSMART_ROOT.'runtime/';}
function add_hook($name,$callback){$GLOBALS['fixture_hooks'][$name][]=$callback;}
function parse_name($name,$type=0){return $name;}
function view_tpl_replace($content,$data,$name=''){return $content;}
function config($key){return '';}
function hook($name){return [];}
function configuration($key){$d=($GLOBALS['frameCartSettings']??[])+['website_name'=>'Fixture Site','enterprise_name'=>'Fixture','system_version'=>'10.7.4','web_theme'=>'cra1','lang_home'=>'zh-cn','home_no_login_pages'=>'/fixture-guest-page.htm'];return is_array($key)?array_intersect_key($d,array_flip($key)):($d[$key]??'');}
function use_mobile(){return $GLOBALS['frameMobile']??false;}
// Deliberately fail optional DB consumers instead of opening any system database.
class NoFixtureDatabase {public static function __callStatic($method,$args){throw new RuntimeException('No database in template fixture');}}
class_alias(NoFixtureDatabase::class,'think\\facade\\Db');
class NoFixtureEvent {public static function listen($name,$callback):void {}}
class_alias(NoFixtureEvent::class,'think\\facade\\Event');
require $native.'/vendor/autoload.php';
require $site.'/cra1-theme/backend/bootstrap.php';
$manifest=CRA1\Theme\Files::json($site.'/cra1-theme/release.json');
CRA1\Theme\Release\References::apply($site,$manifest['references']);
require $site.'/public/web/cra1/controller/Cra1.php';
require $site.'/public/web/cra1/controller/hooks.php';
$checks=0;$pages=[];$assets=[];
function packagedCheck($ok,string $label):void {if(!$ok)throw new RuntimeException($label);$GLOBALS['checks']++;}
function packagedRender(string $file,array $data,string $base,string $suffix):string {
    fwrite(STDERR,'render '.substr($file,strlen(IDCSMART_ROOT)).PHP_EOL);
    $tpl=new think\Template();$tpl->config(['cache_path'=>runtime_path().'template-fixture/','view_path'=>$base.'/','view_suffix'=>$suffix,'tpl_cache'=>false]);
    ob_start();try{$tpl->fetch($file,$data);return ob_get_clean();}catch(Throwable $e){ob_end_clean();throw $e;}
}
function packagedAssets(string $html,string $page):void {
    preg_match_all('~(?<![:A-Za-z])(?:src|href)="(/[^"<>]+)"~',$html,$matches);
    foreach(array_unique($matches[1]) as $url){
        $path=parse_url(html_entity_decode($url),PHP_URL_PATH);
        if(!preg_match('~\.(?:js|css)$~',$path)||strpos($path,'/upload/')===0)continue;
        // Standalone carts render the installed default document, whose complete
        // component dependencies remain in V10 rather than in the theme package.
        $nativeAsset=strpos($path,'..')===false && (
            strpos($path,'/plugins/server/')===0
            ||preg_match('~^/(?:clientarea|cart)/template/(?:pc|mobile)/default/~D',$path)
        );
        packagedCheck(is_file(IDCSMART_ROOT.'public'.$path)||($nativeAsset&&is_file($GLOBALS['native'].'/public'.$path)),'missing resource '.$path.' in '.$page);
        $GLOBALS['assets'][$path]=true;
    }
}
// Exercise the real header with CRA1-only data; no old theme data alias is provided.
$headerData=['cra1'=>['seo'=>['titleFull'=>'详情标题-验收站点','siteName'=>'验收站点']]];
$headerBase=IDCSMART_ROOT.'public/web/cra1';
$header=packagedRender($headerBase.'/header.html',['data'=>$headerData,'title'=>'验收站点','keywords'=>'','description'=>''],$headerBase,'html');
packagedCheck(strpos($header,'<title>详情标题-验收站点</title>')!==false,'CRA1-only SEO overrides a bare site title');
packagedCheck(strpos($header,'data-theme="cra1"')!==false,'website styling uses the CRA1 theme identifier');
$header=packagedRender($headerBase.'/header.html',['data'=>$headerData,'title'=>'系统详情标题','keywords'=>'','description'=>''],$headerBase,'html');
packagedCheck(strpos($header,'<title>系统详情标题</title>')!==false,'specific native detail titles remain intact');
$headerData['page_key']='home';
$headerData['cra1']['slides']=[['img'=>'/web/cra1/assets/img/banner/banner-hw-1.jpg']];
$header=packagedRender($headerBase.'/header.html',['data'=>$headerData,'title'=>'验收站点','keywords'=>'','description'=>''],$headerBase,'html');
packagedCheck(strpos($header,'rel="preload" as="image" type="image/webp" href="/web/cra1/assets/img/banner/banner-hw-1.webp"')!==false,'CRA1-only home data preloads the existing WebP companion');
$navigation = cra1_resolve_menu(implode("\n", [
    'Home|/', 'Open current|/#pricing', '> Pricing article|/document.html', '> 全部方案|/#pricing',
    'Open new|/news.html?a=1&b=2||1', '> News article|/about.html',
    'Blank group|', '> First page|/about.html',
    'Hash group|#', '> Second page|/contact.html',
    'Catalog|/cart/goodsList.htm', '> Direct page|/about.html', '> Compute|/cart/goodsList.htm?fpg_id=1',
    '>> Cloud category|/cart/goodsList.htm?fpg_id=1&spg_id=2||1', '>>> Model|/cart/goods.htm?id=4',
    '>> Page group|#', '>>> Custom destination|/document.html||1',
    '> Other group|#', '>> Other destination|/contact.html',
]), []);
$renderedNav = packagedRender($headerBase.'/public/header.html', ['data'=>[
    'cra1'=>['header_support'=>[], 'header_copy'=>[]],
    'header_nav'=>$navigation,
]], $headerBase, 'html');
$navDoc = new DOMDocument();
@$navDoc->loadHTML('<?xml encoding="UTF-8">'.$renderedNav);
$navPath = new DOMXPath($navDoc);
$desktop = '//nav[@aria-label="主导航"]';
$mobile = '//*[@id="cra1-mobile-navigation"]';
foreach ([$desktop, $mobile] as $layout) {
    packagedCheck($navPath->query($layout.'//a[@href="/#pricing" and not(@target)]')->length > 0, 'navigation preserves same-tab anchors');
    packagedCheck($navPath->query($layout.'//a[@href="/news.html?a=1&b=2" and @target="_blank" and @rel="noopener"]')->length > 0, 'navigation preserves configured new-tab destinations');
}
foreach (['Blank group', 'Hash group'] as $label) {
    packagedCheck($navPath->query($mobile.'//button[normalize-space(.)="'.$label.'"]')->length === 1 && !$navPath->query($mobile.'//a[normalize-space(.)="'.$label.'"]')->length, 'a linkless parent only expands its menu: '.$label);
}
$rail = $mobile.'//nav[@aria-label="主菜单"]';
$detail = $mobile.'//nav[@aria-label="下级菜单"]';
$shallow = $detail.'/section[h2[normalize-space(.)="Open current"]]';
$shallowTrigger = $navPath->query($rail.'/button[normalize-space(.)="Open current"]')->item(0);
packagedCheck($shallowTrigger && $shallowTrigger->getAttribute('aria-controls') === $navPath->query($shallow)->item(0)->getAttribute('id'), 'shallow root controls its detail panel directly');
packagedCheck($navPath->query($shallow.'/h2/a[@href="/#pricing"]')->length === 1 && $navPath->query($shallow.'//li')->length === 2, 'shallow parent destination is in the heading and its configured children are in the list');
packagedCheck($navPath->query($shallow.'//li/a[normalize-space(.)="全部方案"]')->length === 1 && !$navPath->query($rail.'//a[normalize-space(.)="Pricing article"]')->length, 'shallow children keep their labels and only appear in the detail pane');
$catalogTrigger = $navPath->query($rail.'/button[normalize-space(.)="Catalog"]')->item(0);
$categories = $rail.'/ul[@id="'.$catalogTrigger->getAttribute('aria-controls').'"]';
packagedCheck($navPath->query($categories.'/li[1]/a[normalize-space(.)="Direct page"]')->length === 1 && trim($navPath->query($categories.'//button')->item(0)->textContent) === 'Compute', 'a mixed branch preserves order and the first expandable group');
$compute = $detail.'/section[h2[normalize-space(.)="Compute"]]';
packagedCheck($navPath->query($compute.'/h2/a[@href="/cart/goodsList.htm?fpg_id=1"]')->length === 1 && $navPath->query($detail.'//a[@href="/cart/goodsList.htm"]')->length === 1, 'deep parent destinations remain available in the heading area');
packagedCheck(!$navPath->query($mobile.'//li/a[starts-with(normalize-space(.),"查看全部")] | '.$rail.'//button//svg')->length, 'no generated view-all rows or decorated rail triggers');
$third = $compute.'//li';
packagedCheck($navPath->query($third.'/a[@href="/cart/goodsList.htm?fpg_id=1&spg_id=2" and @target="_blank"]')->length === 1, 'a mobile category opens its actual cart listing');
packagedCheck(!$navPath->query($detail.'//li//svg | '.$detail.'//li//button | '.$mobile.'//a[@href="/cart/goods.htm?id=4"]')->length, 'mobile names have no expand control or fourth-level product list');
packagedCheck($navPath->query($third.'/a[@href="/document.html" and @target="_blank"]')->length === 1, 'a linkless category preserves its custom destinations in the same mobile panel');
packagedCheck($navPath->query($desktop.'//a[@href="/cart/goods.htm?id=4"]')->length === 1, 'the desktop fourth level keeps its product link');
$websitePages=cra1_page_module_manifest();
$websitePages['notifications']=['route'=>'/notifications.html'];
foreach($websitePages as $key=>$page){
    $tplName=(string)$key==='home'?'index':(string)$key;
    $_SERVER['REQUEST_URI']=$page['route'];$_SERVER['HTTP_HOST']='fixture.invalid';
    $data=[];foreach($GLOBALS['fixture_hooks']['web_data_custom']??[] as $hook){$r=$hook(['themes'=>'cra1','tpl_name'=>$tplName,'url'=>'https://fixture.invalid'.$page['route']]);$data=array_replace_recursive($data,$r['data']??[]);}
    $data['config']=cra1_system_display_config();$data['url']='https://fixture.invalid'.$page['route'];
    $html=packagedRender(IDCSMART_ROOT.'public/web/cra1/'.$tplName.'.html',['data'=>$data,'title'=>'Fixture','keywords'=>'','description'=>''],IDCSMART_ROOT.'public/web/cra1','html');
    packagedCheck(strpos($html,'<html')!==false&&strpos($html,'</html>')!==false,'website document '.$key);packagedAssets($html,'website:'.$key);$pages[]='website:'.$key;
    if (empty($page['aliasOf'])) packagedCheck(substr_count($html,'>主题：酷锐A1</a>')===1,'one fixed attribution per website footer '.$key);
}
foreach (['document-details', 'document-view', 'news-details', 'announce-details'] as $route) {
    $readingConfig = array_replace(cra1_theme_config(), [
        'article_sidebar_enabled'=>'1',
        'article_sidebar_html'=>'<h3>相关资源</h3><p><a href="/document.html">打开帮助文档</a></p>',
    ]);
    $reading = cra1_render_page_modules($route, $readingConfig);
    packagedCheck(substr_count($reading, ' data-cra1-article-content ')===1, 'one enabled reading sidebar module on '.$route);
    packagedCheck(strpos($reading,'<h3>相关资源</h3>')!==false && strpos($reading,'href="/document.html"')!==false, 'reading sidebar renders configured markup on '.$route);
    $readingConfig['article_sidebar_enabled']='0';
    $reading = cra1_render_page_modules($route, $readingConfig);
    packagedCheck(strpos($reading,'data-cra1-article-content')===false, 'disabled reading sidebar emits no custom content on '.$route);
}
$data['cra1']['show_footer_bottom']=0;
$hidden=packagedRender($headerBase.'/footer.html',['data'=>$data],$headerBase,'html');
packagedCheck(substr_count($hidden,'>主题：酷锐A1</a>')===1&&strpos($hidden,'https://github.com/zbxh/cra1-theme-public')!==false,'hiding merchant footer content preserves theme attribution and destination');
packagedCheck(strpos($hidden,'termsServiceUrl()')===false,'merchant footer visibility continues to hide merchant links');
foreach(['pc','mobile'] as $device){
    $themes=$device.'/cra1';$member=IDCSMART_ROOT.'public/clientarea/template/'.$themes;
    $vars=['title'=>'Fixture','addons'=>[],'template_catalog'=>'clientarea','template_catalog_home'=>'home','template_catalog_cart'=>'cart','themes'=>$themes,'themes_home'=>$themes,'themes_cart'=>$themes,'public_themes'=>$themes,'clientarea_theme_color'=>'default','system_version'=>'10.7.4','lang_home'=>'zh-cn','lang_home_follow_browser'=>0,'lang_home_open'=>0];
    foreach(glob(IDCSMART_ROOT.'public/clientarea/template/pc/cra1/*.php') as $file){
        $name=basename($file,'.php');if(in_array($name,['header','footer'],true))continue;
        $_SERVER['REQUEST_URI']='/'.$name.'.htm';
        $html=packagedRender($member.'/'.$name.'.php',$vars,$member,'php');
        packagedCheck(strpos($html,'<html')!==false&&strpos($html,'</html>')!==false,'member document '.$themes.'/'.$name);packagedAssets($html,'member:'.$themes.'/'.$name);$pages[]='member:'.$themes.'/'.$name;
    }
    $_SERVER['REQUEST_URI']='/home.htm';$html=packagedRender($member.'/header.php',$vars,$member,'php').packagedRender(IDCSMART_ROOT.'public/home/template/'.$themes.'/home.php',$vars,IDCSMART_ROOT.'public/home/template/'.$themes,'php').packagedRender($member.'/footer.php',$vars,$member,'php');
    packagedCheck(substr_count($html,'class="cra1-shell"')===1,'home renders one member shell '.$themes);
    packagedCheck(substr_count($html,'<aside-menu ')===1&&substr_count($html,'<top-menu ')===1,'home renders sidebar and header '.$themes);
    packagedCheck(substr_count($html,'id="cra1-content-slot"')===1&&strpos($html,'id="root"')===false,'home mounts React inside the member shell '.$themes);
    packagedCheck(strpos($html,'/js/shell.js')!==false,'home loads shell lifecycle '.$themes);
    packagedCheck(substr_count($html,'/cra1-shared.js')===1&&substr_count($html,'/cra1-shared.css')===1,'home loads shared assets once '.$themes);
    packagedAssets($html,'home:'.$themes);$pages[]='home:'.$themes;
    foreach (['mf_cloud','mf_dcim'] as $module) foreach (['product_list','product_detail'] as $nativeView) {
        $_SERVER['REQUEST_URI']='/module/'.$module.'/'.$nativeView.'.htm?id=1';
        $file=$native.'/public/plugins/server/'.$module.'/template/clientarea/pc/default/'.$nativeView.'.html';
        $html=packagedRender($member.'/header.php',$vars,$member,'php')
            .packagedRender($file,$vars,dirname($file),'html')
            .packagedRender($member.'/footer.php',$vars,$member,'php');
        $guardPos=strpos($html,'/js/native-capabilities.js');
        $businessPos=strpos($html,'/plugins/server/'.$module.'/template/clientarea/pc/default/js/');
        packagedCheck($guardPos!==false && $businessPos!==false && $guardPos<$businessPos,'capability adapter precedes native business scripts '.$themes.'/'.$module.'/'.$nativeView);
        packagedCheck(strpos($html,'/js/native-page.js')!==false,'native module navigation adapter '.$module.'/'.$nativeView);
        packagedCheck(strpos($html,'/components/pagination/pagination.js')<strpos($html,'/plugins/server/'.$module.'/template/clientarea/pc/default/js/'),'native module components precede business initialization '.$module.'/'.$nativeView);
        packagedAssets($html,'native:'.$themes.'/'.$module.'/'.$nativeView);$pages[]='native:'.$themes.'/'.$module.'/'.$nativeView;
    }
    $pluginVars=array_replace($vars,['cra1_plugin_id'=>71]);
    $html=packagedRender($member.'/header.php',$pluginVars,$member,'php')
        .packagedRender(CRA1_THEME_BACKEND.'/Views/announcement.html',$pluginVars,CRA1_THEME_BACKEND.'/Views','html')
        .packagedRender($member.'/footer.php',$pluginVars,$member,'php');
    packagedCheck(substr_count($html,'<cra1-announcement-page :plugin-id="71">')===1,'announcement uses its own consumer '.$themes);
    packagedCheck(substr_count($html,'/js/plugin-pages.js')===1,'plugin adapter loads once before native business scripts '.$themes);
    packagedAssets($html,'announcement:'.$themes);$pages[]='announcement:'.$themes;
    foreach([$device.'/default',$device.'/cloud',$device.'/mycra1'] as $otherTheme){
        $standalone=packagedRender(IDCSMART_ROOT.'public/home/template/'.$themes.'/home.php',array_replace($vars,['themes'=>$otherTheme]),IDCSMART_ROOT.'public/home/template/'.$themes,'php');
        packagedCheck(substr_count($standalone,'id="root"')===1&&strpos($standalone,'class="cra1-shell"')===false,'independent home preserves another member theme '.$otherTheme);
        packagedCheck(strpos($standalone,'id="mainLoading"')===false,'independent home has no shell-dependent loading overlay '.$otherTheme);
        packagedCheck(substr_count($standalone,'/cra1-shared.js')===1&&substr_count($standalone,'/cra1-shared.css')===1,'independent home supplies shared assets once '.$otherTheme);
    }
    foreach(['goodsList','goods','goods_iframe','goods_embed','index_iframe','shoppingCar','settlement','orderResult'] as $name){
        $cart=IDCSMART_ROOT.'public/cart/template/'.$themes;$_SERVER['REQUEST_URI']='/cart/'.$name.'.htm'.($name==='goods'?'?standalone=1':'');
        $html=packagedRender($member.'/header.php',$vars,$member,'php').packagedRender($cart.'/'.$name.'.php',$vars,$cart,'php').packagedRender($member.'/footer.php',$vars,$member,'php');
        packagedCheck(strpos($html,'<html')!==false&&strpos($html,'</html>')!==false,'cart document '.$themes.'/'.$name);packagedAssets($html,'cart:'.$themes.'/'.$name);$pages[]='cart:'.$themes.'/'.$name;
        if ($name === 'goods_iframe') {
            $GLOBALS['frameMobile'] = strpos($themes, 'mobile/') === 0;
            $GLOBALS['frameCartSettings'] = ['cart_theme'=>'cra1', 'cart_theme_mobile'=>'cra1'];
            $append = [CRA1\Theme\Presentation\OfficialCart::class, 'adminOrderFrameAssets'];
            $nativeFrame = ['cart_theme'=>'pc/default', 'view_html'=>'goods_iframe'];
            $head = $append($nativeFrame)['head'] ?? '';
            $asset = CRA1\Theme\Release\Assets::url('shared', 'admin-order-frame.js');
            $tag = '<script referrerpolicy="no-referrer" src="'.$asset.'"></script>';
            $frame = str_replace('</head>', $head.'</head>', $html);
            packagedCheck($head === $tag && substr_count($frame, $tag) === 1 && strpos($frame, $tag) < strpos($frame, '<body'),
                'native default order frame loads CRA1 before product mounting '.$themes);
            packagedCheck(str_replace($tag, '', $frame) === $html,
                'the order frame retains the entire selected V10 document '.$themes);
            packagedCheck(is_file(IDCSMART_ROOT.'public'.parse_url($asset, PHP_URL_PATH)), 'order frame asset is in the install package');
            packagedCheck($append(['cart_theme'=>$themes, 'view_html'=>'goods_iframe']) === ['head'=>$tag], 'native CRA1 frame receives the same adapter');
            packagedCheck($append(['cart_theme'=>'mobile/other', 'view_html'=>'goods_iframe']) === [], 'other mobile order theme retains its document');
            packagedCheck($append(['cart_theme'=>$themes, 'view_html'=>'goods_embed']) === [], 'storefront embed is independent');
            $GLOBALS['frameCartSettings'] = ['cart_theme'=>'default', 'cart_theme_mobile'=>'default'];
            packagedCheck($append($nativeFrame) === [], 'unrelated storefront cart keeps its stock order frame');
            unset($GLOBALS['frameCartSettings'], $GLOBALS['frameMobile']);
        }
        if ($name === 'index_iframe') {
            $policy = strpos($html, $manifest['asset_bases']['cart'].'/20261012-cart-entry-v1/js/module-policy.js');
            $loader = strpos($html, $manifest['asset_bases']['cart'].'/20261012-cart-entry-v1/js/goods.js');
            packagedCheck($policy !== false && $loader !== false && $policy < $loader,
                'legacy cart entry loads the current module policy before the configuration loader '.$themes);
            $_GET['embed'] = '1';
            $embedded = packagedRender($cart.'/index_iframe.php', $vars, $cart, 'php');
            unset($_GET['embed']);
            packagedCheck(strpos($embedded, '/js/cart-controls.js') !== false && strpos($html, '/js/cart-controls.js') === false,
                'legacy cart entry supplies integrated controls only for its embedded option '.$themes);
        }
        if ($name==='goods') {
            packagedCheck(strpos($html,'/cart/template/pc/default/js/goods.js')!==false,'standalone cart uses the actual installed native loader '.$themes);
            packagedCheck(strpos($html,'/clientarea/template/pc/default/utils/request.js')!==false,'standalone cart uses the same native request client '.$themes);
            packagedCheck(substr_count($html,'/native-cart-navigation.js')===1&&substr_count($html,'/native-cart-navigation.css')===1,'standalone cart loads the navigation-only bundle once '.$themes);
            packagedCheck(strpos($html,'/cra1-shared.js')===false&&strpos($html,'/cra1-shared.css')===false&&strpos($html,'cl-config-frame')===false,'standalone cart excludes theme business transformations and calculator '.$themes);
            packagedCheck(strpos($html,'data-cra1-native-cart')!==false&&strpos($html,'__CRA1_RUNTIME__')!==false,'standalone cart supplies navigation context without changing native common data '.$themes);
            packagedCheck(strpos($html,$manifest['asset_bases']['native'].'/components/asideMenu/asideMenu.js')!==false&&strpos($html,$manifest['asset_bases']['native'].'/components/topMenu/topMenu.js')!==false,'standalone cart substitutes only the CRA1 navigation components '.$themes);
            packagedCheck(substr_count($html,'<aside-menu>')===1&&substr_count($html,'<top-menu ')===1,'native standalone cart has one original navigation shell '.$themes);
            $_GET['product_id'] = '501';
            $body = packagedRender($cart.'/goods.php',$vars,$cart,'php');
            unset($_GET['product_id']);
            packagedAssets($body,'independent cart body:'.$themes);
            packagedCheck(strpos($body,'data-cra1-cart-description="501"')!==false
                && substr_count($body,'/cart-description.js')===1 && substr_count($body,'/cart-description.css')===1,
                'independent cart body supplies the description component without relying on the member header '.$themes);
            $mobile = $device === 'mobile';
            $disabled = CRA1\Theme\Presentation\OfficialCart::cartDocument($vars, $mobile, ModulePresentation::SHELL, 501);
            packagedCheck(strpos($disabled, 'class="cgs-trigger"') === false && strpos($disabled, 'class="cgs-list" href="/cart/goodsList.htm"') !== false,
                'disabled native chooser retains the catalog action '.$themes);
            $GLOBALS['frameCartSettings']['cart_change_product'] = 1;
            $nativeDocument = CRA1\Theme\Presentation\OfficialCart::cartDocument($vars, $mobile, ModulePresentation::SHELL, 501);
            packagedCheck($nativeDocument !== null && substr_count($nativeDocument, 'data-cra1-product-switch="501"') === 1
                && substr_count($nativeDocument, '/product-switcher.js') === 1 && substr_count($nativeDocument, '/product-switcher.css') === 1
                && strpos($nativeDocument, 'data-cra1-product-switch=') < strpos($nativeDocument, 'data-cra1-cart-description=')
                && preg_match('~data-cra1-cart-description="501"[^>]*></section><div class="config-box">~', $nativeDocument) === 1,
                'product chooser stays outside official configuration and loads once '.$themes);
            $groupHeading = CRA1\Theme\Presentation\OfficialCart::switcherHeading(['id'=>501,'groups'=>[
                'first'=>['id'=>12,'name'=>'A & B'],'second'=>['id'=>13,'name'=>'<型号>']]]);
            packagedCheck(strpos($groupHeading, 'data-first="12" data-second="13"') !== false
                && strpos($groupHeading, 'href="/cart/goodsList.htm?fpg_id=12"') !== false
                && strpos($groupHeading, 'href="/cart/goodsList.htm?fpg_id=12&amp;spg_id=13"') !== false
                && strpos($groupHeading, 'A &amp; B') !== false && strpos($groupHeading, '&lt;型号&gt;') !== false
                && substr_count($groupHeading,'class="cgs-trigger"') === 1, 'product toolbar escapes public group names '.$themes);
            $targets = new ReflectionProperty(ModulePresentation::class, 'cartTargets');
            $targets->setAccessible(true);
            $targets->setValue(null, [502=>['id'=>502,'name'=>'选配样品','module'=>'mf_cloud','integrated'=>true,
                'groups'=>['first'=>['id'=>12,'name'=>'分组一'],'second'=>['id'=>13,'name'=>'分组二']]]]);
            $_GET['id']='502';
            $integrated=packagedRender($cart.'/goods.php',$vars,$cart,'php');
            packagedCheck(strpos($integrated,'data-cra1-product-switch="502" data-first="12" data-second="13"') !== false
                && strpos($integrated,'<h1>{{ cartPageName }}</h1>') !== false && substr_count($integrated,'/product-switcher.js') === 1
                && strpos($integrated,'data-switch-products') === false, 'integrated cart mounts one public chooser outside the iframe '.$themes);
            $GLOBALS['frameCartSettings']['cart_change_product'] = 0;
            $disabledIntegrated=packagedRender($cart.'/goods.php',$vars,$cart,'php');
            packagedCheck(strpos($disabledIntegrated, 'class="cgs-trigger"') === false && strpos($disabledIntegrated, 'class="cgs-list"') !== false
                && strpos($disabledIntegrated, 'href="/cart/goodsList.htm?fpg_id=12&amp;spg_id=13"') !== false
                && strpos($disabledIntegrated, '<h1>{{ cartPageName }}</h1>') !== false, 'disabled integrated chooser retains the product title '.$themes);
            unset($_GET['id']);
            $GLOBALS['frameCartSettings']['cart_change_product'] = 1;
            if (preg_match('~window\.__NO_LOGIN_PAGES__\s*=\s*([^;]*);~', $nativeDocument, $guestPages)) {
                $expected = class_exists(\app\common\logic\ClientareaGuestPageLogic::class) ? ['/fixture-guest-page.htm'] : [];
                packagedCheck(json_decode(trim($guestPages[1]), true) === $expected,
                    'standalone cart supplies the guest-page JSON required by the installed header '.$themes);
            }
            if ($device === 'pc') {
                $controllerData = $vars + ['home_no_login_pages_json'=>'["/controller-guest-page.htm"]'];
                $nativeHeader = CRA1\Theme\Presentation\OfficialCart::render('header', $controllerData);
                if (preg_match('~window\.__NO_LOGIN_PAGES__\s*=\s*([^;]*);~', $nativeHeader, $guestPages)) {
                    packagedCheck(json_decode(trim($guestPages[1]), true) === ['/controller-guest-page.htm'],
                        'the official header fragment preserves native controller guest-page JSON');
                }
            }
            $official = CRA1\Theme\Presentation\OfficialCart::cartDocument($vars, $mobile, ModulePresentation::OFFICIAL, 501);
            packagedCheck($official !== null && strpos($official, 'data-cra1-product-switch') === false && strpos($official,'/product-switcher.js') === false, 'full official mode excludes theme classification '.$themes);
            packagedCheck(strpos($official, 'data-cra1-cart-description') === false && strpos($official, '/cart-description.js') === false,
                'full official mode excludes the theme description and its assets '.$themes);
            $_GET['embed'] = '1';
            $embedded = CRA1\Theme\Presentation\OfficialCart::cartDocument($vars, $mobile, ModulePresentation::SHELL, 501);
            unset($_GET['embed']);
            packagedCheck($embedded !== null && strpos($embedded, 'data-cra1-product-switch') === false && strpos($embedded,'/product-switcher.js') === false, 'embedded configuration excludes theme classification '.$themes);
            packagedCheck(strpos($embedded, 'data-cra1-cart-description') === false, 'embedded configuration excludes theme description '.$themes);
            $styled = CRA1\Theme\Presentation\OfficialCart::cartDocument($vars, $mobile, ModulePresentation::STYLED, 501);
            unset($GLOBALS['frameCartSettings']['cart_change_product']);
            $extraStylesheet = '~<link rel="stylesheet" href="[^"]*/native-module-style\.css[^"<>]*">~';
            packagedCheck(substr_count($styled, ' data-cra1-native-styled') === 1 && preg_match($extraStylesheet, $styled) === 1,
                'themed module cart uses the scoped stylesheet '.$themes);
            $withoutStyle = static function (string $document) use ($extraStylesheet): string {
                return preg_replace($extraStylesheet, '', str_replace(' data-cra1-native-styled', '', $document));
            };
            packagedCheck($withoutStyle($styled) === $nativeDocument,
                'themed cart adds only a scope and stylesheet to the existing shell '.$themes);
            packagedCheck($withoutStyle($official) === $official, 'full official cart excludes the extra style '.$themes);
            packagedAssets($styled, 'styled cart:'.$themes);

            $nativePanel = CRA1\Theme\Presentation\OfficialCart::panelDocument($vars, $mobile, ModulePresentation::SHELL);
            $styledPanel = CRA1\Theme\Presentation\OfficialCart::panelDocument($vars, $mobile, ModulePresentation::STYLED);
            packagedCheck($styledPanel !== null && CRA1\Theme\Presentation\OfficialCart::panelMode() === ModulePresentation::STYLED
                && substr_count($styledPanel, ' data-cra1-native-styled') === 1 && preg_match($extraStylesheet, $styledPanel) === 1,
                'themed module panel uses the scoped stylesheet '.$themes);
            packagedCheck($withoutStyle($styledPanel) === $nativePanel, 'themed panel retains the original template and module loader '.$themes);
            $officialPanel = CRA1\Theme\Presentation\OfficialCart::panelDocument($vars, $mobile, ModulePresentation::OFFICIAL);
            packagedCheck(strpos($officialPanel, 'native-cart-navigation') === false && $withoutStyle($officialPanel) === $officialPanel,
                'full official module panel excludes theme assets '.$themes);
            packagedAssets($styledPanel, 'styled panel:'.$themes);

            if ($device === 'pc') {
                if (!empty($argv[3])) file_put_contents($argv[3], $nativeDocument);
                if (!empty($argv[4])) file_put_contents($argv[4], $styled);
                if (!empty($argv[5])) file_put_contents($argv[5], $official);
            }
        }
    }
}
echo json_encode(['status'=>'passed','checks'=>$checks,'pages'=>$pages,'unique_assets'=>count($assets),'production_writes'=>0,'native_fixture'=>'installed native libraries; not official compatibility proof'],JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE).PHP_EOL;
