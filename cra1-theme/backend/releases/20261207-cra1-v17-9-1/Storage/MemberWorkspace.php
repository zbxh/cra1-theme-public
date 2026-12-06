<?php
declare(strict_types=1);
namespace CRA1\Theme\Storage;

use CRA1\Theme\Files;

final class MemberWorkspace
{
    private string $file;
    private string $actor;
    public function __construct(string $root, int $owner, int $actor)
    {
        if ($owner < 1 || $actor < 1) throw new \InvalidArgumentException('登录已失效');
        $this->actor = $owner.'.'.$actor;
        $this->file = $root.'/runtime/cra1_theme/member-workspace/'.$owner.'/'.$actor.'.json';
    }

    private static function widgets(): array
    {
        static $widgets;
        if ($widgets === null) $widgets = array_column(Files::json(__DIR__.'/home-widgets.json'), null, 'id');
        return $widgets;
    }

    public static function policy(array $input = []): array
    {
        $catalog = self::widgets();
        $rows = self::layoutRows($input['modules'] ?? [], true);
        $seen = array_column($rows, 'id');
        foreach ($catalog as $id => $w) {
            if (!in_array($id, $seen, true)) $rows[] = ['id'=>$id,'allowed'=>1,'visible'=>(int)$w['visible'],'width'=>$w['width'],'style'=>array_key_first($w['styles'])];
        }
        return ['enabled'=>(int)(bool)($input['enabled'] ?? 1),'modules'=>$rows];
    }

    private static function layoutRows($input, bool $policy): array
    {
        if (!is_array($input)) throw new \InvalidArgumentException('请选择首页模块');
        $catalog = self::widgets(); $rows = [];
        foreach ($input as $v) {
            $id = is_array($v) && is_string($v['id'] ?? null) ? $v['id'] : '';
            if (!isset($catalog[$id]) || isset($rows[$id])) continue;
            $w = $catalog[$id];
            $row = ['id'=>$id,'width'=>in_array($v['width'] ?? null,['full','half'],true) ? $v['width'] : $w['width'],
                    'style'=>is_string($v['style'] ?? null) && isset($w['styles'][$v['style']]) ? $v['style'] : array_key_first($w['styles'])];
            if ($policy) $row += ['allowed'=>(int)(bool)($v['allowed'] ?? 1),'visible'=>(int)(bool)($v['visible'] ?? $w['visible'])];
            $rows[$id] = $row;
        }
        return array_values($rows);
    }

    public function read(): array
    {
        return ['actor'=>$this->actor] + Files::json($this->file, true) +
            ['layout'=>null,'filters'=>[],'layoutRevision'=>0,'filterRevision'=>0];
    }

    private static function layout($value): ?array
    {
        if ($value === null) return null;
        if (!is_array($value) || !isset($value['rows'])) throw new \InvalidArgumentException('首页布局无效');
        $links = [];
        foreach (is_array($value['links'] ?? null) ? $value['links'] : [] as $url) {
            if (is_string($url) && strlen($url)<=512 && preg_match('~^/(?!/)[a-z0-9_./-]+\.htm(?:[?#][^\s\\\\<>]*)?$~iD',$url)) $links[]=$url;
        }
        $ids = array_filter(is_array($value['hosts'] ?? null) ? $value['hosts'] : [],static function($id){return is_int($id) && $id > 0;});
        return ['rows'=>self::layoutRows($value['rows'],false),'links'=>array_slice(array_values(array_unique($links)),0,16),'hosts'=>array_slice(array_values(array_unique($ids)),0,6)];
    }

    public function change(array $data): array
    {
        return Files::locked($this->file.'.lock', function () use ($data): array {
            $state = $this->read(); unset($state['actor']);
            $action = $data['action'] ?? '';
            if (!in_array($action,['layout','filter','delete'],true)) throw new \InvalidArgumentException('请选择个人设置操作');
            $rev = $action==='layout' ? 'layoutRevision' : 'filterRevision';
            if (($data['revision'] ?? null) !== $state[$rev]) return ['status'=>409,'msg'=>'设置已在其他窗口更新，请重新读取后再保存'];
            if ($action === 'layout') {
                $state['layout'] = self::layout($data['layout'] ?? null);
            } else {
                $filters = array_column($state['filters'],null,'id');
                $id = $data['id'] ?? '';
                if (!is_string($id) || ($id !== '' && !isset($filters[$id]))) throw new \InvalidArgumentException('保存的筛选不存在');
                if ($action==='delete') {
                    unset($filters[$id]);
                } else {
                    $f=$data['filter'] ?? [];
                    if (!is_array($f) || !is_string($f['name'] ?? null) || trim($f['name'])==='') throw new \InvalidArgumentException('请填写筛选名称');
                    if ($id==='') {
                        if (count($filters)>=30) throw new \InvalidArgumentException('最多可保存 30 个筛选');
                        $id=bin2hex(random_bytes(8));
                    }
                    $filters[$id]=['id'=>$id,'name'=>mb_substr(trim($f['name']),0,40),'keywords'=>mb_substr(trim((string)($f['keywords']??'')),0,100),
                        'category'=>mb_substr((string)($f['category']??'all'),0,100),'tab'=>in_array($f['tab']??'', ['current','using','expiring','overdue','all','deleted'],true)?$f['tab']:'current',
                        'pinned'=>!empty($f['pinned']),'home'=>!empty($f['home'])];
                }
                $state['filters']=array_values($filters);
            }
            $state[$rev]++;
            Files::putJson($this->file,$state,0600);
            return ['status'=>200,'data'=>['actor'=>$this->actor]+$state];
        });
    }
}
