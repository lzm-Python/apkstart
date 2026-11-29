// 运行时瘦身：把 emulator 里这台 Windows x64 机器用不到的东西删掉。
// 用法：node build/trim-runtime.js [runtime 目录]（默认 build/runtime）

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, 'runtime'));

const TARGETS = [
  // headless 模式是 emulator.exe 传 -no-window 实现的，不换 exe，这个副本永远是死的
  'emulator/qemu/windows-x86_64/qemu-system-x86_64-headless.exe',
  // 非 x64 架构的 qemu，x64 主机上不可达
  'emulator/qemu/windows-x86_64/qemu-system-aarch64.exe',
  'emulator/qemu/windows-x86_64/qemu-system-aarch64-headless.exe',
  'emulator/qemu/windows-x86_64/qemu-system-armel.exe',
  'emulator/qemu/windows-x86_64/qemu-system-armel-headless.exe',
  'emulator/qemu/windows-x86_64/qemu-system-i386.exe',
  'emulator/qemu/windows-x86_64/qemu-system-i386-headless.exe',
  // Vulkan 校验层只在调试图形问题时加载
  'emulator/lib64/vulkan/layers/VkLayer_khronos_validation.dll',
  // lavapipe（CPU 软件 Vulkan），GPU 模式下用主机驱动或 swiftshader
  'emulator/lib64/vulkan/libvulkan_lvp.dll',
  // QtWebEngine devtools 资源，只有打开远程调试面板才用
  'emulator/lib64/qt/bin/qtwebengine_devtools_resources.pak',
  'emulator/lib64/qt/resources/qtwebengine_devtools_resources.pak',
  // platform-tools 里只有 adb 是运行必需的
  'platform-tools/fastboot.exe',
];

/** emulator/resources 下的演示场景素材 */
const RESOURCE_PATTERNS = [/^Toren1BD/i, /^default360/i, /^Track_.*\.mp4$/i, /^Walk_.*\.mp4$/i, /^default\.mp4$/i];

/** C++ 开发头文件，运行不需要 */
const DIRS = ['emulator/include'];

function sizeOf(p) {
  let st;
  try { st = fs.statSync(p); } catch (_) { return 0; }
  if (st.isFile()) return st.size;
  let sum = 0;
  for (const name of fs.readdirSync(p)) sum += sizeOf(path.join(p, name));
  return sum;
}

function main() {
  if (!fs.existsSync(ROOT)) {
    console.error(`运行时目录不存在：${ROOT}\n先跑 node build/prepare-runtime.js`);
    process.exit(1);
  }

  let removed = 0;
  let removedBytes = 0;
  const before = sizeOf(ROOT);

  for (const rel of [...TARGETS, ...DIRS]) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const bytes = sizeOf(abs);
    fs.rmSync(abs, { recursive: true, force: true });
    removed += 1;
    removedBytes += bytes;
    console.log(`删 ${rel}  ${(bytes / 1048576).toFixed(1)} MB`);
  }

  const resDir = path.join(ROOT, 'emulator', 'resources');
  if (fs.existsSync(resDir)) {
    for (const name of fs.readdirSync(resDir)) {
      if (!RESOURCE_PATTERNS.some((re) => re.test(name))) continue;
      const abs = path.join(resDir, name);
      const bytes = sizeOf(abs);
      fs.rmSync(abs, { recursive: true, force: true });
      removed += 1;
      removedBytes += bytes;
      console.log(`删 emulator/resources/${name}  ${(bytes / 1048576).toFixed(1)} MB`);
    }
  }

  const after = sizeOf(ROOT);
  console.log('');
  console.log(`共删 ${removed} 项，运行时 ${(before / 1048576).toFixed(0)} MB → ${(after / 1048576).toFixed(0)} MB，省 ${(removedBytes / 1048576).toFixed(0)} MB`);
}

main();
