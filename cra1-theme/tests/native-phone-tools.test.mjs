import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const adapter = fs.readFileSync(new URL('../../public/cra1-shared/src/native-module-view.js', import.meta.url), 'utf8');

function hookFor(pathname) {
  let mixin;
  vm.runInNewContext(adapter, {
    window: {location: {pathname}, Vue: {mixin(value) { mixin = value; }}},
    document: {documentElement: {matches() { return false; }}, querySelector() { return null; }},
  });
  return mixin.beforeCreate;
}

for (const [tool, quota] of [['app', 'appNum'], ['live', 'liveNum']]) {
  test(`cloud phone ${tool} uses the module quota and recovers when it cannot read a base configuration`, async () => {
    const messages = [];
    let reads = 0;
    const instance = {
      [quota]: 10,
      $message: {error(text) { messages.push(text); }},
      $options: {
        methods: {
          async getBaseConfig(reply) {
            reads++;
            this[quota] = reply.base_config.limit;
            return reply.base_config;
          },
        },
      },
    };
    hookFor('/module/chinac_cloud_phone/chinac_phone_' + tool + '.htm').call(instance);
    const load = instance.$options.methods.getBaseConfig.bind(instance);
    await load({base_config: null});
    assert.equal(instance[quota], 0);
    assert.equal(messages.length, 1);
    assert.match(messages[0], /机房/);
    const config = {limit: 7};
    assert.equal(await load({base_config: config}), config);
    assert.equal(instance[quota], 7);
    assert.equal(reads, 2);
    assert.equal(messages.length, 1);
  });
}

test('unrelated modules and child components retain their own method', () => {
  const original = async () => 5;
  for (const [pathname, parent] of [
    ['/module/example/chinac_phone_app.htm', null],
    ['/module/chinac_cloud_phone/chinac_phone_app.htm', {}],
  ]) {
    const instance = {$parent: parent, $options: {methods: {getBaseConfig: original}}};
    hookFor(pathname).call(instance);
    assert.equal(instance.$options.methods.getBaseConfig, original);
  }
});
