'use strict';
/**
 * 一条命令出便携包：目录 + .zip + .7z，末尾打印体积账。
 *
 *   npm run pack:lite
 *
 * .zip 给「不想装 7-Zip、双击就能解压」的人（Windows 资源管理器原生支持）；
 * .7z 走 LZMA2，同样的目录体积小约三分之一，适合网盘/慢速网络分发。
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const PKG = require(path.join(ROOT, 'package.json'));
const DIST = path.join(ROOT, 'dist');
const DIR = path.join(DIST, 'ApkStart-win64-portable');
const BASE = `ApkStart-v${PKG.version}-win64-portable`;

function run(args) {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit', windowsHide: true });
  if (r.status !== 0) throw new Error(`命令失败（${r.status}）：node ${args.join(' ')}`);
}

function sizeOf(p) {
  try { return fs.statSync(p).size; } catch (_) { return 0; }
}

function dirSize(dir) {
  let n = 0;
  const walk = (d) => {
    for (const it of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, it.name);
      if (it.isDirectory()) walk(p); else n += fs.statSync(p).size;
    }
  };
  walk(dir);
  return n;
}

function mib(n) { return (n / 1024 / 1024).toFixed(2); }

function main() {
  console.log(`\n[1/3] 组装便携目录（v${PKG.version}）`);
  run([path.join('build', 'pack.js')]);
  const raw = dirSize(DIR);

  console.log('\n[2/3] 压 .zip（Deflate）');
  const zipOut = path.join(DIST, `${BASE}.zip`);
  run([path.join('build', 'zip.js'), DIR, zipOut, '--format', 'zip', '--limit-mb', '200']);

  console.log('\n[3/3] 压 .7z（LZMA2）');
  const sz7 = path.join(DIST, `${BASE}.7z`);
  run([path.join('build', 'zip.js'), DIR, sz7, '--format', '7z', '--limit-mb', '200']);

  const zipN = sizeOf(zipOut);
  const sz7N = sizeOf(sz7);
  console.log('\n体积账');
  console.log(`  解压后目录  ${mib(raw)} MiB`);
  console.log(`  .zip        ${mib(zipN)} MiB（压缩率 ${(zipN / raw * 100).toFixed(1)}%）`);
  console.log(`  .7z         ${mib(sz7N)} MiB（压缩率 ${(sz7N / raw * 100).toFixed(1)}%）`);
  console.log(`\n产物：\n  ${DIR}\n  ${zipOut}\n  ${sz7}`);
  void os;
}

if (require.main === module) {
  try { main(); } catch (e) {
    console.error(String((e && e.message) || e));
    process.exit(1);
  }
}
