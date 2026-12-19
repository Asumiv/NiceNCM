import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

import { createPage, TARGET_PAGE } from '../test-utils/page.mjs';

const frameworkSource = readFileSync(
  new URL('../src/framework.js', import.meta.url), 'utf8');

function loadFramework(url = TARGET_PAGE) {
  const page = createPage({ url });
  vm.runInContext(frameworkSource, page.context, { filename: 'framework.js' });
  return page;
}

function manifest(slug) {
  return { manifest_version: 1, name: slug, slug, version: '1.0.0' };
}

test('先等待 DOM 就绪，再按注册顺序串行执行 onLoad', async () => {
  const page = loadFramework('https://example.test/app.html');
  const calls = [];
  const framework = new page.window.NiceNCMFramework({
    targetPage: 'https://example.test/app.html',
    window: page.window,
    document: page.document,
    console: page.window.console
  });
  framework.register({
    manifest: manifest('first'),
    factory(plugin) {
      plugin.onLoad(async ({ manifest: value }) => {
        calls.push('first-start:' + value.slug);
        await new Promise(resolve => setTimeout(resolve, 5));
        calls.push('first-end');
      });
    }
  });
  framework.register({
    manifest: manifest('second'),
    factory(plugin) {
      plugin.onLoad(() => calls.push('second'));
    }
  });

  const started = framework.start();
  await Promise.resolve();
  assert.deepEqual(calls, []);
  const firstStatuses = framework.getStatuses();
  assert.deepEqual(Array.from(firstStatuses, item => item.status),
    ['pending', 'pending']);

  page.fireDomReady();
  const statuses = await started;
  assert.deepEqual(calls, ['first-start:first', 'first-end', 'second']);
  assert.deepEqual(Array.from(statuses, item => item.status), ['loaded', 'loaded']);
  assert.equal(framework.ready, true);
});

test('单个插件失败不会阻断后续插件，并可通过 retry 重试', async () => {
  const page = loadFramework();
  const calls = [];
  let attempts = 0;
  const framework = new page.window.NiceNCMFramework({
    window: page.window,
    document: page.document,
    console: page.window.console
  });
  framework.register({
    manifest: manifest('broken'),
    factory(plugin) {
      plugin.onLoad(() => {
        attempts += 1;
        if (attempts === 1) throw new Error('boom');
        calls.push('broken-retried');
      });
    }
  });
  framework.register({
    manifest: manifest('healthy'),
    factory(plugin) {
      plugin.onLoad(() => calls.push('healthy'));
    }
  });

  const statuses = await framework.start();
  assert.deepEqual(Array.from(statuses, item => item.status), ['failed', 'loaded']);
  assert.equal(framework.getStatus('broken').error.message, 'boom');
  assert.deepEqual(calls, ['healthy']);
  assert.equal(page.errors.length, 1);

  assert.equal(await framework.retry('broken'), true);
  assert.equal(framework.getStatus('broken').status, 'loaded');
  assert.equal(attempts, 2);
  assert.deepEqual(calls, ['healthy', 'broken-retried']);
});

test('校验注册参数，没有 onLoad 的插件记为失败', async () => {
  const page = loadFramework();
  const framework = new page.window.NiceNCMFramework({
    window: page.window,
    document: page.document,
    console: page.window.console
  });
  assert.throws(() => framework.register(), /manifest/);
  framework.register({ manifest: manifest('empty'), factory() {} });
  assert.throws(() => framework.register({
    manifest: manifest('empty'), factory() {}
  }), /重复/);
  assert.throws(() => framework.register({
    manifest: manifest('invalid'), factory: 'not a function'
  }), /factory/);

  const statuses = await framework.start();
  assert.deepEqual(Array.from(statuses, item => item.slug), ['empty']);
  assert.equal(statuses[0].status, 'failed');
  assert.match(statuses[0].error.message, /没有注册加载入口/);
  assert.equal(page.errors.length, 1);
});

test('子框架与非目标页面不会启动', async () => {
  const child = loadFramework();
  child.window.top = {};
  const childFramework = new child.window.NiceNCMFramework({
    window: child.window,
    document: child.document,
    console: child.window.console
  });
  const childStatuses = await childFramework.start();
  assert.equal(childStatuses.length, 0);
  assert.equal(childFramework.ready, false);

  const other = loadFramework('https://example.test/other.html');
  const otherFramework = new other.window.NiceNCMFramework({
    window: other.window,
    document: other.document,
    console: other.window.console
  });
  let ran = false;
  otherFramework.register({
    manifest: manifest('never'),
    factory(plugin) { plugin.onLoad(() => { ran = true; }); }
  });
  await otherFramework.start();
  assert.equal(ran, false);
  assert.equal(otherFramework.getStatus('never').status, 'pending');
});

test('提供生命周期事件并可取消订阅', async () => {
  const page = loadFramework();
  const framework = new page.window.NiceNCMFramework({
    window: page.window,
    document: page.document,
    console: page.window.console
  });
  const events = [];
  const unsubscribe = framework.on('plugin:loading', detail => {
    events.push('loading:' + detail.slug);
  });
  const cancelled = framework.on('plugin:loading', () => events.push('cancelled'));
  const removedListener = () => events.push('removed');
  framework.on('plugin:loaded', removedListener);
  cancelled();
  framework.off('plugin:loaded', removedListener);
  let offRemoved = framework.on('plugin:loaded', detail => {
    events.push('loaded:' + detail.slug);
  });
  framework.register({
    manifest: manifest('events'),
    factory(plugin) { plugin.onLoad(() => {}); }
  });
  await framework.start();
  assert.deepEqual(events, ['loading:events', 'loaded:events']);
  unsubscribe();
  offRemoved();
});

test('控制中心停用扩展在下次启动生效，核心插件不会被禁用', async () => {
  const saved = new Map([['NiceNCM.disabled.NiceNCM','1']]);
  let loaded = 0;
  async function launch() {
    const page = loadFramework();
    page.window.localStorage = { getItem:key=>saved.get(key), setItem:(key,v)=>saved.set(key,v), removeItem:key=>saved.delete(key) };
    const app = page.window.NiceNCMFramework.create({window:page.window});
    for (const slug of ['NiceNCM','extra']) app.register({manifest:manifest(slug),factory:p=>p.onLoad(()=>loaded++)});
    await app.start();
    return app;
  }
  const first=await launch();
  assert.equal(loaded,2);
  assert.throws(()=>first.setPluginEnabled('NiceNCM',false));
  first.setPluginEnabled('extra',false);
  assert.equal(first.getStatus('extra').status,'loaded');
  const second=await launch();
  assert.equal(loaded,3);
  assert.equal(second.getStatus('extra').status,'disabled');
  await assert.rejects(second.retry('extra'));
  second.setPluginEnabled('extra',true);
  await launch();
  assert.equal(loaded,5);
});

test('启动队列中的插件不会被控制中心开关改变本次加载', async () => {
  const page = loadFramework();
  const saved = new Map([['NiceNCM.disabled.reenable', '1']]);
  page.window.localStorage = {
    getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value),
    removeItem: key => saved.delete(key)
  };
  const app = page.window.NiceNCMFramework.create({ window: page.window });
  let depart, ready;
  const slow = new Promise(resolve => { depart = resolve; });
  const entered = new Promise(resolve => { ready = resolve; });
  app.register({ manifest: manifest('NiceNCM'), factory: p => p.onLoad(() => { ready(); return slow; }) });
  for (const slug of ['disable', 'reenable'])
    app.register({ manifest: manifest(slug), factory: p => p.onLoad(() => {}) });
  const loading = app.start();
  await entered;
  app.setPluginEnabled('disable', false);
  app.setPluginEnabled('reenable', true);
  await assert.rejects(app.retry('reenable'), /已停用/);
  depart();
  await loading;
  assert.equal(app.getStatus('disable').status, 'loaded');
  assert.equal(app.pluginEnabled('disable'), false);
  assert.equal(app.getStatus('reenable').status, 'disabled');
  assert.equal(app.pluginEnabled('reenable'), true);
});
