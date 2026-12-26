import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { buildRuntime } from '../tools/build-js.mjs';
import { createPage } from './helpers/page.mjs';
import { join } from 'node:path';

const zip = {};
vm.runInNewContext(readFileSync(new URL('../third_party/fflate/umd/index.js', import.meta.url), 'utf8'),
  { module: zip, exports: {}, TextEncoder, TextDecoder, Uint8Array });
function pack(version, extra = {}) {
  const raw = { manifest_version:1, name:'Demo', slug:'Demo', version, permissions:['fs','native'],
    injects:{ Main:[{file:'main.js'}] } };
  const bytes = zip.exports.zipSync({
    'Demo/manifest.json': new TextEncoder().encode(JSON.stringify(raw)),
    'Demo/main.js': new TextEncoder().encode(
      "plugin.onLoad(() => window.events.push(plugin.manifest.version));" +
      "plugin.onUnload(() => window.events.push('bye'));"),
    ...extra
  });
  return ['Demo.plugin', null, Buffer.from(bytes).toString('base64')];
}

async function fixture() {
  const page = createPage();
  const storage = new Map();
  const calls = [];
  const state = { rows: [pack('1')] };
  Object.assign(page.window, { events: [], __NiceNCMToken:'fixture', localStorage:{
    getItem: key => storage.get(key) ?? null, setItem: (key,v) => storage.set(key,v), removeItem: key => storage.delete(key)
  } });
  Object.assign(page.context, { atob, btoa, TextDecoder, TextEncoder, Blob,
    async fetch(url, options) {
      assert.equal(url, 'http://127.0.0.1:9863/nicencm/plugins');
      assert.equal(options.headers['X-NiceNCM-Token'], 'fixture');
      const item = JSON.parse(options.body);
      calls.push(item);
      if (item.op === 'write') state.data = item.data;
      if (item.op === 'importPackage' && state.failWrite) throw new Error('write failed');
      if (item.op === 'importPackage') state.rows = [...state.rows.filter(r => r[0] !== item.filename), [item.filename, null, item.data]];
      if (item.op === 'removePlugin') state.rows = state.rows.filter(r => r[0] !== item.name);
      const values = { scan: state.rows, apis:['system.uptime','clipboard.writeText'], call:123, list:state.list || [], read:state.data, write:true, importPackage:true, removePlugin:true };
      return { ok:true, json:async () => ({ value: values[item.op] }) };
    }
  });
  const { code } = buildRuntime({ plugins:[] });
  vm.runInContext(code.replace('/*__NICENCM_LOCAL_PLUGINS__*/', () => JSON.stringify(state.rows[0])), page.context);
  const app = page.window.NiceNCM;
  await app.start();
  assert.deepEqual(app.importErrors.length, 0, app.importErrors.join(','));
  return { app, state, calls, events:page.window.events };
}

test('插件导入拒绝重复标识与语法错误，加载或写入失败时恢复旧插件', async () => {
  const { app, state, events, calls } = await fixture();
  const original = state.rows[0][2];
  const update = (script, name = 'Demo.plugin') => {
    const row = pack('2', script ? { 'Demo/main.js': new TextEncoder().encode(script) } : {});
    return app.importPluginArchive(name, Buffer.from(row[2], 'base64'));
  };
  await assert.rejects(update(null, 'DemoV2.plugin'), /重复/);
  await assert.rejects(update('invalid function('), { name: 'SyntaxError' });
  assert.deepEqual(events, ['1']);
  await assert.rejects(update('plugin.onLoad(() => { throw Error("failed"); });'), /加载失败/);
  assert.deepEqual(events, ['1', 'bye', '1']);
  assert.ok(!calls.some(item => item.op === 'importPackage'));
  state.failWrite = true;
  await assert.rejects(update(), /write failed/);
  assert.equal(app.getStatus('Demo').status, 'loaded');
  assert.equal(app.getStatus('Demo').manifest.version, '1');
  assert.equal(state.rows[0][2], original);
  state.failWrite = false;
  await update();
  assert.equal(app.getStatus('Demo').manifest.version, '2');
  assert.equal(state.rows.length, 1);
});

test('插件诊断记录带来源的导入、扫描与生命周期失败；清除不改变加载状态', async () => {
  const { app, state } = await fixture();
  const badManifest = { manifest_version: 2, name: 'Future', version: '1' };
  const row = pack('2', { 'Demo/manifest.json': new TextEncoder().encode(JSON.stringify(badManifest)) });
  await assert.rejects(app.importPluginArchive('Future.plugin', Buffer.from(row[2], 'base64')), /manifest_version.*支持 1/);
  assert.equal(app.getPluginDiagnostics()[0].source, 'Future.plugin');
  assert.equal(app.getPluginDiagnostics()[0].phase, '导入插件包');
  const incompatibleTheme = pack('2', { 'Demo/main.js': new TextEncoder().encode(
    "plugin.onLoad(() => plugin.themes.register({id:'future',apiVersion:999,mount(){}}));") });
  await assert.rejects(app.importPluginArchive('Demo.plugin', Buffer.from(incompatibleTheme[2], 'base64')), /不兼容的主题 API/);
  assert.ok(app.getPluginDiagnostics().some(row => row.source === 'Demo' && row.phase === '加载' &&
    row.message.includes('主题声明 999') && row.message.includes('当前 SDK 为 ' + app.sdkVersion)));
  assert.equal(app.themes.list().includes('future'), false);
  state.rows.push(['Broken', JSON.stringify(badManifest), []]);
  await app.reloadPlugins();
  assert.equal(app.getPluginDiagnostics()[0].phase, '扫描');
  assert.equal(app.getPluginDiagnostics()[0].source, 'Broken');
  assert.match(app.getPluginDiagnostics()[0].message, /插件声明 2/);
  const boom = pack('2', { 'Demo/main.js': new TextEncoder().encode(
    "plugin.onLoad(()=>{});plugin.onAllPluginsLoaded(()=>{throw Error('post-load')});") });
  await app.importPluginArchive('Demo.plugin', Buffer.from(boom[2], 'base64'));
  assert.ok(app.getPluginDiagnostics().some(row => row.source === 'Demo' && row.phase === '加载后回调' && row.message === 'post-load'));
  app.clearPluginDiagnostics();
  assert.equal(app.getPluginDiagnostics().length, 0);
  assert.equal(app.getStatus('Demo').status, 'loaded');
});

test('诊断历史有界、重复消息合并且读取副本不能改写记录', async () => {
  const { app } = await fixture();
  for (let i = 0; i < 55; i++) app._recordPluginIssue('demo', '加载', '错误' + i);
  app._recordPluginIssue('demo', '加载', '错误54');
  const rows = app.getPluginDiagnostics();
  assert.equal(rows.length, 50);
  assert.equal(rows[0].count, 2);
  assert.equal(rows.at(-1).message, '错误5');
  rows[0].message = 'edited';
  assert.equal(app.getPluginDiagnostics()[0].message, '错误54');
});

test('压缩包热重载仅重建变更项，拒绝目录穿越，移除时清理', async () => {
  const { app, state, events } = await fixture();
  await app.reloadPlugins();
  assert.deepEqual(events,['1']);
  state.rows = [pack('bad', {'../evil.js':new Uint8Array(0)})];
  await app.reloadPlugins();
  assert.match(app.importErrors[0], /路径/);
  assert.deepEqual(events,['1']);
  state.rows = [pack('2')];
  await Promise.all([app.reloadPlugins(), app.reloadPlugins()]);
  assert.deepEqual(events,['1','bye','2']);
  state.rows = [];
  await app.reloadPlugins();
  assert.deepEqual(events,['1','bye','2','bye']);
  assert.equal(app.getPlugin('Demo'), undefined);
});

test('插件权限、文本往返、目录监听取消与原生调用', async () => {
  const { app, calls, state } = await fixture();
  const { fs, native_plugin } = app.getPlugin('Demo');
  await assert.rejects(fs.readFileText('data'), /授权/);
  await assert.rejects(native_plugin.call('system.uptime'), /授权/);
  assert.equal(calls.length, 0);
  app.grantPermission('Demo', 'fs', true);
  app.grantPermission('Demo', 'native', true);
  await fs.writeFileText('data','音乐🎵');
  assert.equal(calls[0].slug,'Demo');
  assert.equal(await fs.readFileText('data'),'音乐🎵');
  assert.deepEqual(await native_plugin.getRegisteredAPIs(),['system.uptime','clipboard.writeText']);
  assert.equal(await native_plugin.call('system.uptime'),123);
  await native_plugin.call('clipboard.writeText', 'hello');
  assert.equal(calls.at(-1).text, 'hello');
  const changes = [];
  const stop = await fs.watchDirectory('', items => changes.push(items.length));
  state.list = [{name:'data'}];
  await app.utils.delay(1150);
  stop();
  assert.deepEqual(changes,[1]);
  app.grantPermission('Demo', 'fs', false);
  await assert.rejects(fs.readDir(''), /授权/);
});

test('支持第三方插件主题注册/卸载清理、插件包导入移除与自定义 CSS', async () => {
  const { app, state } = await fixture();
  const raw = { manifest_version: 1, name: 'Retro Theme', slug: 'RetroTheme', version: '1.0.0',
    injects: { Main: [{ file: 'main.js' }] } };
  const archiveBytes = zip.exports.zipSync({
    'RetroTheme/manifest.json': new TextEncoder().encode(JSON.stringify(raw)),
    'RetroTheme/main.js': new TextEncoder().encode(
      "plugin.onLoad(() => plugin.themes.register({ id: 'retro', name: '复古主题', description: '第三方复古风', apiVersion: plugin.sdk.version, mount() { return () => {}; } }));"
    )
  });
  await assert.rejects(app.importPluginArchive('bad.txt', archiveBytes), /扩展名/);
  const imported = await app.importPluginArchive('RetroTheme.plugin', archiveBytes);
  assert.equal(imported.slug, 'RetroTheme');
  assert.equal(app.isLocalPlugin('RetroTheme'), true);
  assert.ok(app.themes.list().includes('retro'), '第三方主题应注册成功');
  const desc = app.themes.describe().find(item => item.id === 'retro');
  assert.equal(desc?.name, '复古主题');
  assert.equal(desc?.builtin, false);

  assert.equal(app.ui.setCustomCss('.am { --accent: #ff6b9d; }'), '.am { --accent: #ff6b9d; }');
  assert.equal(app.ui.getCustomCss(), '.am { --accent: #ff6b9d; }');
  assert.equal(app.ui.setCustomCss(''), '');

  await app.uninstallLocalPlugin('RetroTheme');
  assert.equal(app.isLocalPlugin('RetroTheme'), false);
  assert.ok(!app.themes.list().includes('retro'), '卸载主题插件后应自动注销对应主题');
  assert.equal(state.rows.some(r => r[0] === 'RetroTheme.plugin'), false);
});

test('校验插件 min_nicencm_version 版本要求', async () => {
  const { app } = await fixture();
  const makeArchive = (manifest, script = 'plugin.onLoad(() => {});') => zip.exports.zipSync({
    'Pkg/manifest.json': new TextEncoder().encode(JSON.stringify(manifest)),
    'Pkg/main.js': new TextEncoder().encode(script)
  });

  await assert.rejects(
    app.importPluginArchive('BadVer.zip', makeArchive({
      manifest_version: 1, name: 'BadVer', slug: 'BadVer', version: '1.0.0', min_nicencm_version: 'v1.0',
      injects: { Main: [{ file: 'main.js' }] }
    })),
    /X\.Y\.Z/
  );
  await assert.rejects(
    app.importPluginArchive('TooNew.zip', makeArchive({
      manifest_version: 1, name: 'TooNew', slug: 'TooNew', version: '1.0.0', min_nicencm_version: '99.0.0',
      injects: { Main: [{ file: 'main.js' }] }
    })),
    /需要 NiceNCM v99\.0\.0/
  );
});

const examplesDir = process.env.NICENCM_EXAMPLES_DIR;
if (examplesDir) test('官方示例均可导入、加载、卸载，主题自动注销', async () => {
  const { app } = await fixture();
  const slugs = ['TrackPanel', 'SongSearch', 'ApiDemo', 'ThemeDemo'];
  const read = file => new Uint8Array(readFileSync(join(examplesDir, file)));
  for (const slug of slugs) {
    const files = { 'manifest.json':read(slug + '/manifest.json'), 'main.js':read(slug + '/main.js') };
    const archive = read('packages/' + slug + '.zip');
    assert.deepEqual({ ...zip.exports.unzipSync(archive) }, files);
    const loaded = await app.importPluginArchive(slug + '.zip', archive);
    assert.equal(loaded.slug, slug);
    assert.equal(app.getStatus(slug).status, 'loaded');
  }
  assert.ok(app.themes.list().includes('theme-demo-minimal'));
  for (const slug of slugs) {
    await app.uninstallLocalPlugin(slug);
    assert.equal(app.getPlugin(slug), undefined);
  }
  assert.ok(!app.themes.list().includes('theme-demo-minimal'));
});
