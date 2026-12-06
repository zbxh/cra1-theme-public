<?php
declare(strict_types=1);
namespace {
    define('CRA1_THEME_BACKEND', dirname(__DIR__).'/backend');
    require dirname(__DIR__).'/backend/bootstrap.php';
    final class NativeRouteFixture {
        public static array $routes=[];
        public static function rule($path,$target,$method) { self::$routes[]=[$path,$target,$method];return new self(); }
        public function pattern($values) { return $this; }
        public function middleware($value) {
            if ($value !== 'app\\http\\middleware\\CheckHome') throw new RuntimeException('Native member authentication middleware missing');
            self::$routes[count(self::$routes)-1][3] = $value;
            return $this;
        }
    }
    class_alias(NativeRouteFixture::class,'think\\facade\\Route');
    if(($argv[1]??'')==='search-only'){
        CRA1\Theme\Http\Routes::register(true);
        if(count(NativeRouteFixture::$routes)!==1||NativeRouteFixture::$routes[0][0]!=='console/v1/cra1-theme/member/search'||NativeRouteFixture::$routes[0][2]!=='GET'||(NativeRouteFixture::$routes[0][3]??'')!=='app\\http\\middleware\\CheckHome')throw new RuntimeException('Website-only search must expose only the authenticated member search');
        echo 'search-only passed';exit;
    }
    CRA1\Theme\Http\Routes::register();
    $checks=0;
    foreach(NativeRouteFixture::$routes as $route) {
        [$path,$target,$method] = $route;
        if (($route[3] ?? '') !== 'app\\http\\middleware\\CheckHome') throw new RuntimeException('Registered native route has no member authentication middleware');$checks++;
        if(!is_string($target)||strpos($target,'\\home\\')===false)throw new RuntimeException('Native V10 string/home route required');$checks++;
        [$class,$action]=explode('@',$target);
        $reflection=new ReflectionMethod($class,$action);
        if(!$reflection->isPublic()||$reflection->isStatic()||$reflection->getNumberOfRequiredParameters()!==1)throw new RuntimeException('Registered native action missing');$checks++;
        if(strpos($path,'console/v1/cra1-theme/')!==0||!in_array($method,['GET','POST','PUT','DELETE'],true))throw new RuntimeException('Native route escaped its scope');$checks++;
    }
    $routes=array_map(static function(array $row): string {return $row[2].' '.$row[0];},NativeRouteFixture::$routes);
    $expected = [
        'POST security/operation/verify', 'GET security/operation/status',
        'GET member/avatar', 'PUT member/avatar', 'POST member/avatar/upload',
        'GET member/products', 'GET member/product-list', 'PUT member/product-list/:id/pin',
        'GET member/workspace', 'PUT member/workspace', 'GET member/host/:id/ticket-entry',
        'GET member/search', 'GET member/host/:id/field/:field',
        'GET module/mf_cloud/:id/disk', 'GET module/mf_cloud/:id/flow',
        'DELETE module/mf_cloud/:id/disk/:disk/failed',
    ];
    $expected = array_map(static function (string $route): string {
        [$method, $path] = explode(' ', $route, 2);
        return $method.' console/v1/cra1-theme/'.$path;
    }, $expected);
    sort($expected, SORT_STRING);
    sort($routes, SORT_STRING);
    if ($routes !== $expected) throw new RuntimeException('Native route coverage changed');$checks++;
    $pipes=[];$process=proc_open([PHP_BINARY,__FILE__,'search-only'],[1=>['pipe','w'],2=>['pipe','w']],$pipes);
    $out=stream_get_contents($pipes[1]);$error=stream_get_contents($pipes[2]);fclose($pipes[1]);fclose($pipes[2]);
    if(proc_close($process)!==0||$out!=='search-only passed')throw new RuntimeException('Website-only route isolation failed: '.$error);$checks++;
    echo json_encode(['status'=>'passed','checks'=>$checks,'production_writes'=>0]).PHP_EOL;
}
