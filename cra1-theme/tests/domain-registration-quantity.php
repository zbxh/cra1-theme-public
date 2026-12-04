<?php
require __DIR__.'/../backend/Http/CartWriteGuard.php';
use CRA1\Theme\Http\CartWriteGuard as Guard;
$row=static fn($name,$term=1,$qty=1)=>['product_id'=>44,'qty'=>$qty,'config_options'=>['domain'=>$name,'year'=>$term],'customfield'=>['is_domain'=>1]];
$one=$row('first.example');$two=$row('FIRST.EXAMPLE.',2);$batch=$row('another.example');
$cases=[
 ['single',[],'POST','cart',$one,true],['stale duplicate',[$one],'POST','cart',$two,false],
 ['bulk distinct',[],'POST','cart',['products'=>[$one,$batch]],true],['bulk repeat',[],'POST','cart',['products'=>[$one,$two]],false],
 ['other product',[$one],'POST','cart',array_replace($two,['product_id'=>45]),false],
 ['year change',[$one],'PUT','0',$two,true],['term collision',[$one,$two],'PUT','0',$two,false],
 ['history qty',[$row('first.example',1,2)],'POST','settle',['positions'=>[0]],false],
 ['remove',[$one,$two],'DELETE','0',[],true],['keep one',[$row('first.example',1,3)],'PUT','qty',['position'=>0,'qty'=>1],true],
 ['qty up',[$one],'PUT','qty',['position'=>0,'qty'=>2],false],['settle',[$one,$batch],'POST','settle',['positions'=>[0,1]],true],
 ['other terms',[$one,$two],'POST','settle',['positions'=>[0]],false],['ordinary unaffected',[$one,$two,['qty'=>3]],'POST','settle',['positions'=>[2]],true],
 ['unicode',[$row('中国.example')],'POST','cart',$row('xn--fiqs8s.example'),!function_exists('idn_to_ascii')]
];
foreach ($cases as [$tag,$rows,$method,$action,$params,$allow]) if ((Guard::domainIssue($rows,$method,$action,$params)==='')!==$allow) throw new Exception($tag);
echo json_encode(['passed'=>count($cases),'cases'=>array_column($cases,0)]);
