import { spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
  statSync
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { writeBuild } from './build-js.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const buildDirectory = join(root, 'build');
const objDirectory = join(buildDirectory, 'obj');
const logDirectory = join(buildDirectory, 'logs');
const env = { ...process.env };

function safeLabel(label) {
  return label.replace(/[^A-Za-z0-9_.-]/g, '_');
}

function runTool(executable, args, label) {
  const stdoutPath = join(logDirectory, safeLabel(label) + '.out.log');
  const stderrPath = join(logDirectory, safeLabel(label) + '.err.log');
  const stdoutFd = openSync(stdoutPath, 'w');
  const stderrFd = openSync(stderrPath, 'w');
  let result;
  try {
    result = spawnSync(executable, args, {
      cwd: root,
      env,
      stdio: ['ignore', stdoutFd, stderrFd],
      windowsHide: true
    });
  } finally {
    closeSync(stdoutFd);
    closeSync(stderrFd);
  }
  const stdout = readFileSync(stdoutPath, 'utf8');
  const stderr = readFileSync(stderrPath, 'utf8');
  return { status: result.status, stdout, stderr, error: result.error };
}

function ensureSuccess(result, label) {
  if (result.status === 0) return;
  const details = [result.stdout.trim(), result.stderr.trim()]
    .filter(Boolean)
    .join('\n');
  const reason = result.error ? result.error.message :
    (result.signal ? `signal ${result.signal}` : `exit ${result.status}`);
  throw new Error(`${label} failed (${reason}).\n${details}`.trim());
}

function findVisualStudio() {
  const programFilesX86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const vswhere = join(programFilesX86, 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
  if (!existsSync(vswhere)) throw new Error('vswhere.exe was not found. Install Visual Studio with MSVC x64 build tools.');

  const query = runTool(vswhere, [
    '-latest', '-products', '*',
    '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64',
    '-property', 'installationPath'
  ], 'vswhere');
  ensureSuccess(query, 'vswhere');
  const installation = query.stdout.split(/\r?\n/).map(line => line.trim()).find(Boolean);
  if (!installation) throw new Error('MSVC x64 build tools were not found.');
  return installation;
}

function compareNumericVersions(a, b) {
  const pa = a.split('.').map(n => Number(n) || 0);
  const pb = b.split('.').map(n => Number(n) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pb[i] || 0) - (pa[i] || 0);
    if (diff !== 0) return diff;
  }
  return b.localeCompare(a);
}

function findMsvcToolset(vsInstall) {
  const toolsRoot = join(vsInstall, 'VC', 'Tools', 'MSVC');
  if (!existsSync(toolsRoot)) throw new Error(`MSVC tools directory not found: ${toolsRoot}`);
  const versionFile = join(vsInstall, 'VC', 'Auxiliary', 'Build', 'Microsoft.VCToolsVersion.default.txt');
  let version = existsSync(versionFile) ? readFileSync(versionFile, 'utf8').trim() : '';
  if (!version || !existsSync(join(toolsRoot, version))) {
    version = readdirSync(toolsRoot).filter(name =>
      statSync(join(toolsRoot, name)).isDirectory()
    ).sort(compareNumericVersions)[0];
  }
  if (!version) throw new Error('The MSVC toolset directory was not found.');
  return { version, directory: join(toolsRoot, version) };
}

function findWindowsSdk() {
  let sdkRoot = (env.WindowsSdkDir || '').replace(/[\\/]+$/, '');
  if (!sdkRoot) {
    const reg = join(env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');
    if (existsSync(reg)) {
      const query = runTool(reg, [
        'query', 'HKLM\\SOFTWARE\\Microsoft\\Windows Kits\\Installed Roots',
        '/v', 'KitsRoot10'
      ], 'reg-sdk');
      if (query.status === 0) {
        const match = query.stdout.match(/KitsRoot10\s+REG_\w+\s+(.+)/i);
        if (match) sdkRoot = match[1].trim().replace(/[\\/]+$/, '');
      }
    }
  }
  if (!sdkRoot) {
    const programFilesX86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    sdkRoot = join(programFilesX86, 'Windows Kits', '10');
  }

  const includeRoot = join(sdkRoot, 'Include');
  if (!existsSync(includeRoot)) throw new Error(`Windows SDK was not found under ${sdkRoot}.`);

  let version = (env.WindowsSDKVersion || '').replace(/[\\/]+$/, '');
  if (!version) {
    version = readdirSync(includeRoot).filter(name =>
      existsSync(join(includeRoot, name, 'um', 'Windows.h'))
    ).sort(compareNumericVersions)[0];
  }
  if (!version) throw new Error('A usable Windows SDK version was not found.');
  return { version, directory: join(sdkRoot, 'Include', version), root: sdkRoot };
}

function runtimeInclude(bytes, length, marker) {
  const lines = [];
  for (let offset = 0; offset < bytes.length; offset += 16) {
    const chunk = [...bytes.subarray(offset, offset + 16)]
      .map(byte => '0x' + byte.toString(16).padStart(2, '0'))
      .join(', ');
    lines.push('    ' + chunk + ',');
  }
  return [
    '// Generated by tools/build.mjs. Do not edit by hand.',
    `constexpr int kRuntimeLength = ${length};`,
    // Keep the installed-version signature readable by existing installers.
    `static const struct { char manifest[${marker.length + 1}]; unsigned char data[${bytes.length}]; } kRuntime = {`,
    `    ${JSON.stringify(marker)}, {`,
    ...lines,
    '}};',
    ''
  ].join('\n');
}

function main() {
  mkdirSync(objDirectory, { recursive: true });
  mkdirSync(logDirectory, { recursive: true });

  console.log('[NiceNCM] Generating JavaScript runtime...');
  const jsBuild = writeBuild({ root });
  console.log(`[NiceNCM] JavaScript runtime: ${jsBuild.plugins.length} plugin(s), ` +
    `${Buffer.byteLength(jsBuild.code, 'utf8')} bytes`);

  const vsInstall = findVisualStudio();
  const toolset = findMsvcToolset(vsInstall);
  const sdk = findWindowsSdk();
  const vcBin = join(toolset.directory, 'bin', 'Hostx64', 'x64');
  const cl = join(vcBin, 'cl.exe');
  const link = join(vcBin, 'link.exe');
  if (!existsSync(cl) || !existsSync(link)) {
    throw new Error(`MSVC x64 compiler or linker was not found under ${vcBin}.`);
  }

  env.INCLUDE = [
    join(toolset.directory, 'include'),
    join(sdk.directory, 'ucrt'),
    join(sdk.directory, 'shared'),
    join(sdk.directory, 'um'),
    join(sdk.directory, 'winrt'),
    join(sdk.directory, 'cppwinrt')
  ].join(';');
  env.LIB = [
    join(toolset.directory, 'lib', 'x64'),
    join(sdk.root, 'Lib', sdk.version, 'ucrt', 'x64'),
    join(sdk.root, 'Lib', sdk.version, 'um', 'x64')
  ].join(';');

  const minhookRoot = join(root, 'third_party', 'minhook');
  const minhookFlags = [
    '/nologo', '/c', '/O1', '/Gy', '/Gw', '/GL', '/MT', '/W3', '/D_CRT_SECURE_NO_WARNINGS',
    `/I${join(minhookRoot, 'include')}`,
    `/I${join(minhookRoot, 'src')}`
  ];
  const minhookObjects = [];
  const minhookSources = ['buffer.c', 'hook.c', 'trampoline.c', 'hde\\hde32.c', 'hde\\hde64.c'];
  for (const source of minhookSources) {
    const sourcePath = join(minhookRoot, 'src', source);
    const objectPath = join(objDirectory,
      'minhook_' + source.replace(/[\\/]/g, '_').replace(/\.c$/, '.obj'));
    console.log(`[NiceNCM] Compiling MinHook ${source}...`);
    ensureSuccess(runTool(cl, [...minhookFlags, `/Fo${objectPath}`, sourcePath],
      `minhook-${source}`), `cl ${source}`);
    minhookObjects.push(objectPath);
  }

  const nativeFlags = [
    '/nologo', '/c', '/O1', '/Gy', '/Gw', '/GL', '/GR-', '/MT', '/std:c++20', '/EHsc', '/W4', '/WX',
    '/DWIN32_LEAN_AND_MEAN', '/DNOMINMAX', '/DUNICODE', '/D_UNICODE',
    `/I${join(root, 'native')}`,
    `/I${join(root, 'third_party', 'cef')}`,
    `/I${join(minhookRoot, 'include')}`,
    `/I${buildDirectory}`
  ];
  const packer = join(buildDirectory, 'pack-runtime.exe');
  const packObject = join(objDirectory, 'pack-runtime.obj');
  ensureSuccess(runTool(cl, [...nativeFlags, `/Fo${packObject}`, join(root, 'tools', 'pack-runtime.cpp')],
    'pack-compile'), 'compile runtime compressor');
  ensureSuccess(runTool(link, ['/nologo', '/LTCG', '/INCREMENTAL:NO', `/OUT:${packer}`, packObject, 'cabinet.lib'],
    'pack-link'), 'link runtime compressor');
  ensureSuccess(runTool(packer, [], 'pack-runtime'), 'compress and verify runtime');
  const packed = readFileSync(join(buildDirectory, 'runtime.lzms'));
  const length = Buffer.byteLength(jsBuild.code);
  const version = jsBuild.plugins.find(p => p.manifest.slug === 'NiceNCM')?.manifest.version;
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Missing NiceNCM version');
  const marker = JSON.stringify({ slug: 'NiceNCM', version });
  writeFileSync(join(buildDirectory, 'runtime.inc'), runtimeInclude(packed, length, marker), 'ascii');
  console.log(`[NiceNCM] Verified LZMS runtime: ${length} -> ${packed.length} bytes`);

  const nativeObjects = [];
  const nativeSources = ['proxy.cpp', 'log.cpp', 'cef_hooks.cpp', 'plugins.cpp', 'now_playing.cpp', 'desktop_lyrics_model.cpp', 'desktop_lyrics.cpp', 'smtc.cpp', 'update_check.cpp', 'window_frame.cpp', 'dllmain.cpp'];
  for (const source of nativeSources) {
    const sourcePath = join(root, 'native', source);
    const objectPath = join(objDirectory, source.replace(/\.cpp$/, '.obj'));
    console.log(`[NiceNCM] Compiling native/${source}...`);
    ensureSuccess(runTool(cl, [...nativeFlags, `/Fo${objectPath}`, sourcePath],
      `native-${source}`), `cl ${source}`);
    nativeObjects.push(objectPath);
  }

  const outputDll = join(buildDirectory, 'msimg32.dll');
  rmSync(outputDll, { force: true });
  console.log('[NiceNCM] Linking build/msimg32.dll...');
  ensureSuccess(runTool(link, [
    '/nologo', '/DLL', '/MACHINE:X64', '/LTCG', '/INCREMENTAL:NO', '/OPT:REF', '/OPT:ICF',
    '/NODEFAULTLIB:libucrt.lib', '/DEFAULTLIB:ucrt.lib',
    `/DEF:${join(root, 'native', 'msimg32.def')}`,
    `/OUT:${outputDll}`,
    `/IMPLIB:${join(buildDirectory, 'msimg32.lib')}`,
    `/PDB:${join(buildDirectory, 'msimg32.pdb')}`,
    'user32.lib', 'gdi32.lib', 'advapi32.lib', 'd2d1.lib', 'dwrite.lib', 'dwmapi.lib', 'ws2_32.lib', 'winhttp.lib', 'bcrypt.lib', 'windowsapp.lib', 'shell32.lib', 'ole32.lib',
    'cabinet.lib', ...nativeObjects,
    ...minhookObjects
  ], 'link-msimg32'), 'link msimg32.dll');

  if (!existsSync(outputDll)) throw new Error('build/msimg32.dll was not produced.');
  const dll = readFileSync(outputDll);
  if (!dll.includes(marker) || !dll.includes(packed)) throw new Error('Missing DLL version or runtime');
  console.log(`[NiceNCM] Built ${outputDll} (${statSync(outputDll).size} bytes)`);
  if (process.argv.includes('--check-now-playing')) {
    const check = join(buildDirectory, 'now-playing-test.exe');
    const object = join(objDirectory, 'now-playing-test.obj');
    ensureSuccess(runTool(cl, [...nativeFlags, '/Fo' + object,
      join(root, 'test', 'native', 'now-playing-native.cpp')], 'now-playing-test'), 'compile NowPlaying fixtures');
    const dependencies = ['log', 'plugins', 'desktop_lyrics_model', 'desktop_lyrics', 'smtc', 'update_check', 'window_frame'];
    ensureSuccess(runTool(link, ['/nologo', '/LTCG', '/INCREMENTAL:NO', '/NODEFAULTLIB:libucrt.lib', '/DEFAULTLIB:ucrt.lib', '/OUT:' + check, object,
      ...dependencies.map(name => join(objDirectory, name + '.obj')),
      'user32.lib', 'gdi32.lib', 'advapi32.lib', 'd2d1.lib', 'dwrite.lib', 'dwmapi.lib', 'ws2_32.lib',
      'winhttp.lib', 'bcrypt.lib', 'windowsapp.lib', 'shell32.lib', 'ole32.lib'],
      'now-playing-test-link'), 'link NowPlaying fixtures');
    const result = runTool(check, [], 'now-playing-test-run');
    ensureSuccess(result, 'NowPlaying fixtures');
    console.log(result.stdout.trim());
  }
  if (process.argv.includes('--check-plugins')) {
    const check = join(buildDirectory, 'plugins-test.exe');
    const obj = join(objDirectory, 'plugins-test.obj');
    ensureSuccess(runTool(cl, [...nativeFlags, '/Fo' + obj, join(root, 'test', 'native', 'plugins-native.cpp')],
      'plugins-test'), 'compile plugin fixtures');
    ensureSuccess(runTool(link, ['/nologo', '/LTCG', '/INCREMENTAL:NO', '/NODEFAULTLIB:libucrt.lib', '/DEFAULTLIB:ucrt.lib', '/OUT:' + check, obj, 'windowsapp.lib', 'shell32.lib',
      'user32.lib', 'ole32.lib'], 'plugins-test-link'), 'link plugin fixtures');
    const result = runTool(check, [], 'plugins-test-run');
    ensureSuccess(result, 'plugin fixtures');
    console.log(result.stdout.trim());
  }
  if (process.argv.includes('--check-updates')) {
    const check = join(buildDirectory, 'update-check-test.exe');
    ensureSuccess(runTool(cl, [...nativeFlags, '/Fo' + join(objDirectory, 'update-check-test.obj'),
      join(root, 'test', 'native', 'update-check-native.cpp')], 'update-check-test'), 'compile update channel fixtures');
    ensureSuccess(runTool(link, ['/nologo', '/LTCG', '/INCREMENTAL:NO', '/NODEFAULTLIB:libucrt.lib', '/DEFAULTLIB:ucrt.lib', '/OUT:' + check,
      join(objDirectory, 'update-check-test.obj'), 'winhttp.lib', 'bcrypt.lib', 'shell32.lib', 'ole32.lib'], 'update-check-test-link'), 'link update channel fixtures');
    const result = runTool(check, [], 'update-check-test-run');
    ensureSuccess(result, 'update channel fixtures');
    console.log(result.stdout.trim());
  }
  if (process.argv.includes('--check-window-frame')) {
    const check = join(buildDirectory, 'window-frame-test.exe');
    const object = join(objDirectory, 'window-frame-test.obj');
    ensureSuccess(runTool(cl, [...nativeFlags, '/Fo' + object,
      join(root, 'test', 'native', 'window-frame-native.cpp')], 'window-frame-test'), 'compile window frame fixtures');
    ensureSuccess(runTool(link, ['/nologo', '/LTCG', '/INCREMENTAL:NO', '/NODEFAULTLIB:libucrt.lib', '/DEFAULTLIB:ucrt.lib', '/OUT:' + check, object,
      join(objDirectory, 'window_frame.obj'), 'user32.lib', 'gdi32.lib', 'advapi32.lib', 'dwmapi.lib'], 'window-frame-test-link'), 'link window frame fixtures');
    const result = runTool(check, [], 'window-frame-test-run');
    ensureSuccess(result, 'window frame fixtures');
    console.log(result.stdout.trim());
  }
  if (process.argv.includes('--check-chinese-text')) {
    const check = join(buildDirectory, 'chinese-text-test.exe');
    const object = join(objDirectory, 'chinese-text-test.obj');
    ensureSuccess(runTool(cl, [...nativeFlags, '/Fo' + object,
      join(root, 'test', 'native', 'chinese-text-native.cpp')], 'chinese-text-test'), 'compile Chinese text fixtures');
    ensureSuccess(runTool(link, ['/nologo', '/LTCG', '/INCREMENTAL:NO', '/NODEFAULTLIB:libucrt.lib', '/DEFAULTLIB:ucrt.lib', '/OUT:' + check, object],
      'chinese-text-test-link'), 'link Chinese text fixtures');
    const result = runTool(check, [], 'chinese-text-test-run');
    ensureSuccess(result, 'Chinese text fixtures');
    console.log(result.stdout.trim());
  }
  if (process.argv.includes('--check-desktop-lyrics')) {
    const check = join(buildDirectory, 'desktop-lyrics-test.exe');
    const object = join(objDirectory, 'desktop-lyrics-test.obj');
    ensureSuccess(runTool(cl, [...nativeFlags, '/Fo' + object,
      join(root, 'test', 'native', 'desktop-lyrics-native.cpp')], 'desktop-lyrics-test'), 'compile desktop lyrics fixtures');
    ensureSuccess(runTool(link, ['/nologo', '/LTCG', '/INCREMENTAL:NO', '/NODEFAULTLIB:libucrt.lib', '/DEFAULTLIB:ucrt.lib', '/OUT:' + check, object,
      join(objDirectory, 'desktop_lyrics_model.obj'), join(objDirectory, 'desktop_lyrics.obj'), join(objDirectory, 'log.obj'),
      'user32.lib', 'gdi32.lib', 'd2d1.lib', 'dwrite.lib', 'ole32.lib'],
      'desktop-lyrics-test-link'), 'link desktop lyrics fixtures');
    const result = runTool(check, [], 'desktop-lyrics-test-run');
    ensureSuccess(result, 'desktop lyrics fixtures');
    console.log(result.stdout.trim());
  }
  if (process.argv.includes('--check-safe-mode')) {
    const obj = join(objDirectory, 'safe-mode-probe.obj');
    const probe = join(buildDirectory, 'safe-mode-probe.exe');
    ensureSuccess(runTool(cl, [...nativeFlags, '/Fo' + obj, join(root, 'test', 'native', 'safe-mode-probe.cpp')],
      'safe-mode-probe-test'), 'compile standalone recovery gate probe');
    ensureSuccess(runTool(link, ['/nologo', '/LTCG', '/INCREMENTAL:NO', '/OUT:' + probe, obj, join(objDirectory, 'dllmain.obj')],
      'safe-mode-probe-link'), 'link recovery gate probe');
  }
  if (process.argv.includes('--check-smtc')) {
    const check = join(buildDirectory, 'smtc-check.exe');
    ensureSuccess(runTool(cl, [...nativeFlags, '/Fo' + join(objDirectory, 'check.obj'),
      join(root, 'test', 'native', 'smtc.cpp')], 'smtc-check'), 'compile SMTC test');
    ensureSuccess(runTool(link, ['/nologo', '/LTCG', '/INCREMENTAL:NO', '/NODEFAULTLIB:libucrt.lib', '/DEFAULTLIB:ucrt.lib', '/OUT:' + check,
      ...['check', 'log', 'smtc'].map(name => join(objDirectory, name + '.obj')),
      'windowsapp.lib'], 'smtc-check-link'), 'link SMTC test');
    const result = runTool(check, [], 'smtc-check-run');
    ensureSuccess(result, 'SMTC integration test');
    console.log(result.stdout);
  }
}

try {
  main();
} catch (error) {
  console.error('[NiceNCM] Build failed:', error.message || error);
  process.exitCode = 1;
}
