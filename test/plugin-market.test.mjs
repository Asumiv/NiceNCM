import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildRuntime } from '../tools/build-js.mjs';
import { createPage } from './helpers/page.mjs';

const zip = {};
vm.runInNewContext(readFileSync(new URL('../third_party/fflate/umd/index.js', import.meta.url), 'utf8'),
  { module:zip, exports:{}, TextEncoder, TextDecoder, Uint8Array });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const runtime = buildRuntime({plugins:[]}).code;
function listing(version, script = 'plugin.onLoad(() => window.events.push(plugin.manifest.version));') {
  const manifest = {slug:'Demo',name:'Demo',version,description:'示例',permissions:['fs']};
  const bytes = zip.exports.zipSync({
    'manifest.json':new TextEncoder().encode(JSON.stringify({...manifest,manifest_version:1,injects:{Main:[{file:'main.js'}]}})),
    'main.js':new TextEncoder().encode(script)
  });
  const item = {...manifest,author:'Artist',repository:'Artist/Demo',tags:['示例'],category:'tools',
    min_nicencm_version:null,changelog:'首次发布',
    release:{asset:'Demo.zip',tag:'v'+version,size:bytes.length,sha256:hash(bytes)}};
  return {item,bytes};
}
async function setup() {
  const page = createPage();
  const storage = new Map(), requests = [];
  const state = {pkg:listing('1.0.0'), rows:[], revoked:[]};
  Object.assign(page.window, { events:[], __NiceNCMToken:'test', localStorage:{
    getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
  }});
  Object.assign(page.context, {atob,btoa,TextDecoder,TextEncoder,Blob,
    async fetch(url, options) {
      assert.equal(options.headers['X-NiceNCM-Token'],'test');
      if (url.endsWith('/market')) {
        requests.push(options.body);
        if (state.offline) return {ok:false};
        if (options.body === 'index') return {ok:true,json:async()=>({
          schema_version:1,updated_at:'2026-12-01T00:00:00Z',plugins:[structuredClone(state.pkg.item)],revoked:[...state.revoked]
        })};
        assert.equal(JSON.parse(options.body).sha256,hash(state.pkg.bytes));
        return {ok:true,arrayBuffer:async()=>state.pkg.bytes};
      }
      const {op,filename,data} = JSON.parse(options.body);
      if (op === 'packageDigest') return {ok:true,json:async()=>({value:state.modified ? 'changed' : hash(Buffer.from(state.rows[0][2],'base64'))})};
      if (op === 'importPackage') {
        if (state.failWrite) throw Error('write failed');
        state.rows = [[filename,null,data]];
      }
      if (op === 'removePlugin') state.rows = [];
      return {ok:true,json:async()=>({value:op === 'scan' ? state.rows : true})};
    }
  });
  vm.runInContext(runtime,page.context);
  const app=page.window.NiceNCM;
  await app.start();
  const api=app._market;
  return {app,api,state,storage,requests,events:page.window.events,load:async()=>(await api.refresh(true)).data.plugins[0]};
}

test('市场按需加载、缓存与离线浏览，校验失败保留旧索引', async()=>{
  const {api,requests,state,load}=await setup();
  assert.equal(requests.length,0);
  const item=await load();
  await api.refresh();
  assert.equal(requests.length,1);
  state.offline=true;
  await assert.rejects(load(),/索引/);
  assert.equal(api.cached().data.plugins[0],item);
  state.offline=false;
  for (const bad of [{repository:'org/../user'},{slug:'nicencm'},{release:{...item.release,asset:'../bad.zip'}},{permissions:['system']}]) {
    state.pkg.item={...item,...bad};
    await assert.rejects(load(),/条目/);
    assert.equal(api.cached().data.plugins[0],item);
  }
  api.cached().time-=86400001;
  await assert.rejects(api.install(item),/刷新/);
});

test('迁移前的市场缓存即使未满一天也要刷新，离线时不下载旧包', async()=>{
  const {api,state,requests,storage}=await setup();
  const {item}=state.pkg;
  item.repository='Asumiv/NiceNCM-Plugins';
  item.release.tag='a'.repeat(40);
  const old={...item,repository:'Asumiv/NiceNCM-Examples'};
  storage.set('NiceNCM.market.v1',JSON.stringify({time:Date.now(),data:{
    schema_version:1,updated_at:new Date().toISOString(),plugins:[old],revoked:[]
  }}));
  state.offline=true;
  await assert.rejects(api.refresh(),/索引/);
  assert.ok(!api.cached());
  await assert.rejects(api.install(old),/刷新/);
  state.offline=false;
  const fresh=await api.refresh();
  assert.deepEqual(requests,['index','index']);
  await api.install(fresh.data.plugins[0]);
  assert.equal(JSON.parse(requests.at(-1)).repo,'NiceNCM-Plugins');
});

test('只有版本和摘要均相同的旧市场记录可以迁移，不接管其他来源', async()=>{
  const {api,state,storage,load}=await setup();
  const {item}=state.pkg;
  item.repository='Asumiv/NiceNCM-Plugins';
  item.release.tag='b'.repeat(40);
  await api.install(await load());
  const key='NiceNCM.market.v1.Demo';
  const record={repository:'Asumiv/NiceNCM-Examples',version:item.version,sha256:item.release.sha256};
  for (const change of [{sha256:'0'.repeat(64)},{version:'0.9.0'},{repository:'Other/Demo'}]) {
    storage.set(key,JSON.stringify({...record,...change}));
    assert.equal(api.state(await load()).label,'本地插件');
  }
  storage.set(key,JSON.stringify(record));
  assert.equal(api.state(await load()).label,'已安装');
  assert.equal(JSON.parse(storage.get(key)).repository,item.repository);
});

test('官方示例使用插件仓库中的固定提交和同名 ZIP', async()=>{
  const {api,state,load,requests}=await setup();
  const {item}=state.pkg;
  item.repository='Asumiv/NiceNCM-Plugins';
  await assert.rejects(load(),/条目/);
  item.release.tag='a'.repeat(40);
  item.release.asset='Other.zip';
  await assert.rejects(load(),/条目/);
  item.release.asset='Demo.zip';
  await api.install(await load());
  assert.equal(JSON.parse(requests.at(-1)).repo,'NiceNCM-Plugins');
});

test('市场安装、手动更新、摘要冲突与回滚、卸载后清除来源', async()=>{
  const {app,api,state,events,load}=await setup();
  app.grantPermission('Demo','fs',true);
  const first=await load();
  await api.install(first);
  assert.equal(app.hasPermission('Demo','fs'),false);
  assert.equal(state.rows[0][0],'Demo.plugin');
  assert.equal(api.state(first).label,'已安装');
  await assert.rejects(api.install(first),/刷新/);
  state.pkg=listing('1.1.0');
  const next=await load();
  assert.equal(api.state(next).label,'更新');
  state.modified=true;
  await assert.rejects(api.install(next),/变更/);
  assert.deepEqual(events,['1.0.0']);
  state.modified=false;
  state.failWrite=true;
  await assert.rejects(api.install(next),/write failed/);
  assert.equal(app.getStatus('Demo').manifest.version,'1.0.0');
  state.failWrite=false;
  await api.install(next);
  assert.equal(app.getStatus('Demo').manifest.version,'1.1.0');
  assert.equal(state.rows.length,1);
  await app.uninstallLocalPlugin('Demo');
  assert.equal(api.state(next).label,'安装');
  await app.importPluginArchive('Demo.plugin',state.pkg.bytes);
  assert.equal(api.state(next).label,'本地插件');
});

test('撤回、版本限制和包内权限不一致均在执行脚本前阻止', async()=>{
  const {api,state,events,load}=await setup();
  state.revoked=[state.pkg.item.release.sha256];
  let p=await load();
  assert.equal(api.state(p).label,'已撤回');
  await assert.rejects(api.install(p));
  state.revoked=[];
  state.pkg.item.min_nicencm_version='999.0.0';
  p=await load();
  assert.equal(api.state(p).label,'不兼容');
  state.pkg.item.min_nicencm_version=null;
  state.pkg.item.permissions=[];
  p=await load();
  await assert.rejects(api.install(p),/清单/);
  assert.deepEqual(events,[]);
  assert.equal(state.rows.length,0);
});
