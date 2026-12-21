const revision = '1.0.1';
const { fs, native_plugin: native, utils } = plugin;
const lines = new Map();
let output, running, unloaded = false;
const log = message => window.NiceNCM._postDiagnostic?.('ApiDemo', revision + ' ' + message);
function show(title, result) {
  lines.set(title, result);
  if (output) output.textContent = Array.from(lines, ([key, value]) => key + '  ' + value).join('\n');
}
function check(value, label) {
  if (!value) throw new Error(label);
}
async function mustReject(fn) {
  try { await fn(); } catch (_) { return; }
  throw new Error('预期拒绝的调用成功了');
}
async function testFiles() {
  const dir = 'check-' + Date.now();
  const a = dir + '/a.txt', b = dir + '/b.bin';
  let stop;
  await fs.mkdir(dir);
  try {
    let observed = false;
    stop = await fs.watchDirectory(dir, items => {
      observed = items.some(item => item.name === 'a.txt');
    });
    const text = '音乐 🎧\nNiceNCM';
    await fs.writeFileText(a, text);
    check(await fs.readFileText(a) === text, 'UTF-8');
    check((await fs.readDir(dir)).includes('a.txt'), 'readDir');
    check(await utils.waitForFunction(() => observed, 100, 5000), 'watchDirectory');
    stop();
    await fs.rename(a, b);
    check(!(await fs.exists(a)) && await fs.exists(b), 'rename');
    await fs.writeFile(b, new Uint8Array([0, 1, 255]));
    const bytes = new Uint8Array(await (await fs.readFile(b)).arrayBuffer());
    check(bytes.join() === '0,1,255', 'binary');
    await mustReject(() => fs.exists('../outside'));
    await fs.remove(b);
    check(!(await fs.exists(b)), 'remove');
  } finally {
    stop?.();
    for (const path of [a, b, dir]) if (await fs.exists(path)) await fs.remove(path);
  }
  return '文本、二进制、监听、重命名、删除和路径限制通过';
}
async function testNative() {
  const list = await native.getRegisteredAPIs();
  check(['display.primary', 'system.uptime'].every(key => list.includes(key)), 'getRegisteredAPIs');
  const screen = await native.call('display.primary');
  const uptime = await native.call('system.uptime');
  check(screen.width > 0 && screen.height > 0 && uptime > 0, 'native');
  await mustReject(() => native.call('unknown.example'));
  return screen.width + ' × ' + screen.height + ' · 系统已运行 ' + Math.floor(uptime / 60000) + ' 分钟';
}
async function run() {
  for (const [id, label, test] of [['fs', '文件', testFiles], ['native', '原生', testNative]]) {
    if (unloaded) return;
    show(label, '检查中…');
    try {
      show(label, await test());
      log(id + ' PASS');
    } catch (error) {
      show(label, error.message);
      log(id + ' FAIL ' + error.message);
    }
  }
}
function start() {
  return running || (running = run().finally(() => { running = null; }));
}
plugin.onLoad(function () {
  const count = plugin.getConfig('loads', 0) + 1;
  plugin.setConfig('loads', count);
  check(plugin.getConfig('loads') === count, 'getConfig');
  this.mainPlugin.run = start;
  show('版本', revision + ' · 第 ' + count + ' 次加载 · ' + plugin.ui.mode);
  log('LOAD ' + count + ' ' + plugin.ui.mode + ' sdk=' + plugin.sdk.version);
});
plugin.onAllPluginsLoaded(() => {
  log('READY export=' + (loadedPlugins.ApiDemo?.run === start));
});
plugin.onUnload(() => {
  unloaded = true;
  log('UNLOAD');
  return running;
});
plugin.onConfig(() => {
  output = dom('div', { style: { whiteSpace: 'pre-wrap', marginBottom: '10px', lineHeight: '1.8' } });
  show('使用', '勾选上方两项权限后运行，结果仅显示在本机。');
  const button = dom('button', { type: 'button', class: 'cc-action', innerText: '运行自检' });
  button.onclick = async () => {
    button.disabled = true;
    try { await start(); } finally { button.disabled = false; }
  };
  log('CONFIG');
  return dom('section', {}, output, button);
});
