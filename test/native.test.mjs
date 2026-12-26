import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const dllUrl = new URL('../build/msimg32.dll', import.meta.url);
const dllExists = existsSync(dllUrl);

function rvaToOffset(sections, rva) {
  for (const section of sections) {
    if (rva >= section.virtualAddress &&
        rva < section.virtualAddress + Math.max(section.virtualSize, section.rawSize)) {
      return section.rawPointer + (rva - section.virtualAddress);
    }
  }
  throw new Error(`RVA 0x${rva.toString(16)} is outside all sections`);
}

function readExports(file) {
  const buffer = readFileSync(file);
  assert.equal(buffer.toString('ascii', 0, 2), 'MZ');
  const peOffset = buffer.readUInt32LE(0x3c);
  assert.equal(buffer.toString('ascii', peOffset, peOffset + 4), 'PE\0\0');
  const machine = buffer.readUInt16LE(peOffset + 4);
  const sectionCount = buffer.readUInt16LE(peOffset + 6);
  const optionalSize = buffer.readUInt16LE(peOffset + 20);
  const optionalStart = peOffset + 24;
  assert.equal(buffer.readUInt16LE(optionalStart), 0x20b, 'PE32+ expected');

  const exportRva = buffer.readUInt32LE(optionalStart + 112);
  const exportSize = buffer.readUInt32LE(optionalStart + 116);
  assert.ok(exportRva > 0 && exportSize > 0);
  const sectionStart = optionalStart + optionalSize;
  const sections = [];
  for (let index = 0; index < sectionCount; index += 1) {
    const entry = sectionStart + index * 40;
    sections.push({
      virtualSize: buffer.readUInt32LE(entry + 8),
      virtualAddress: buffer.readUInt32LE(entry + 12),
      rawSize: buffer.readUInt32LE(entry + 16),
      rawPointer: buffer.readUInt32LE(entry + 20)
    });
  }

  const directory = rvaToOffset(sections, exportRva);
  const count = buffer.readUInt32LE(directory + 24);
  const functionsRva = buffer.readUInt32LE(directory + 28);
  const namesRva = buffer.readUInt32LE(directory + 32);
  const ordinalsRva = buffer.readUInt32LE(directory + 36);
  const functions = rvaToOffset(sections, functionsRva);
  const names = rvaToOffset(sections, namesRva);
  const ordinals = rvaToOffset(sections, ordinalsRva);
  const exports = [];
  for (let index = 0; index < count; index += 1) {
    const nameRva = buffer.readUInt32LE(names + index * 4);
    const nameOffset = rvaToOffset(sections, nameRva);
    let nameEnd = nameOffset;
    while (buffer[nameEnd] !== 0) nameEnd += 1;
    const name = buffer.toString('ascii', nameOffset, nameEnd);
    const ordinalIndex = buffer.readUInt16LE(ordinals + index * 2);
    const functionRva = buffer.readUInt32LE(functions + ordinalIndex * 4);
    exports.push({ name, ordinal: ordinalIndex + 1, rva: functionRva });
  }
  return { buffer, machine, exports };
}

test('msimg32.dll 导出名与序号和系统 msimg32 完全一致', { skip: !dllExists && '先运行 build.ps1' }, () => {
  const { buffer, machine, exports } = readExports(dllUrl);
  assert.equal(machine, 0x8664, 'x64 image expected');
  assert.deepEqual(
    exports.sort((left, right) => left.ordinal - right.ordinal),
    [
      { name: 'vSetDdrawflag', ordinal: 1 },
      { name: 'AlphaBlend', ordinal: 2 },
      { name: 'DllInitialize', ordinal: 3 },
      { name: 'GradientFill', ordinal: 4 },
      { name: 'TransparentBlt', ordinal: 5 }
    ].map(item => ({ ...item, rva: exports.find(entry => entry.name === item.name).rva }))
  );
  assert.ok(exports.every(entry => entry.rva > 0));

  const image = buffer.toString('latin1');
  const manifest = JSON.parse(readFileSync(new URL('../plugins/NiceNCM/manifest.json', import.meta.url), 'utf8'));
  const versionMarker = JSON.stringify({ slug: manifest.slug || 'NiceNCM', version: manifest.version });
  assert.ok(buffer.includes(versionMarker), 'DLL 缺少安装器识别的版本标记');
  const packedUrl = new URL('../build/runtime.lzms', import.meta.url);
  assert.ok(existsSync(packedUrl), '缺少压缩运行时 build/runtime.lzms');
  assert.ok(buffer.includes(readFileSync(packedUrl)), 'DLL 缺少压缩运行时载荷');

  const runtime = readFileSync(new URL('../build/runtime.js', import.meta.url), 'utf8');
  assert.ok(runtime.includes('Symbol.for(\'NiceNCM.framework\')'));
  assert.ok(runtime.includes('插件框架启动失败'));
  for (const marker of ['createLibrarySession', 'sdkVersion', 'themeSettings',
    '/api/v1/artist/songs', '/api/v1/album/', 'more-artist-songs', 'stopForSwitch', 'nicencm-reload=',
    '/nicencm/']) {
    assert.ok(runtime.includes(marker), `运行时缺少标记 ${marker}`);
  }
  for (const marker of ['PlayerProgress', 'X-NiceNCM-Token', 'Access-Control-Allow-Headers']) {
    assert.ok(image.includes(marker), `DLL 缺少原生标记 ${marker}`);
  }
  assert.ok(buffer.toString('utf16le').includes('__NiceNCMToken'));
});
