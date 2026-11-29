// 运行时瘦身：把 emulator 里这台 Windows x64 机器用不到的东西删掉。
//
// prepare-runtime.js 只负责「把 APPDATA 里的运行时整理成可打包形态」，
// 不判断哪些文件对当前架构无用。这一步单独做，理由是：
//   - emulator 官方包是多架构的，armel / aarch64 的 qemu 在 x64 主机上永远不会被调；
//   - 一部分文件只在开发调试时才会被加载（vulkan 校验层、devtools 资源、头文件）；
//   - 一部分是演示场景素材（Toren 场景的视频、模型），跟启动 APK 无关。
//
// 用法：node build/trim-runtime.js [runtime 目录]
// 默认目标是 build/runtime，跑完打印体积账。删错的代价是模拟器起不来，
// 所以下面每一项都写了「为什么可以删」。

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, 'runtime'));

/** 绝对路径相对 runtime 根的写法，方便核对 */
const TARGETS = [
  // emulator 包同时带 GUI 版和 headless 版 qemu exe。headless 模式是靠
  // emulator.exe 传 -no-window 实现的，不换 exe（见 src/core/emulator.js 的 spawn），
  // 所以 headless 那个 54 MB 的副本永远是死的。
  'emulator/qemu/windows-x86_64/qemu-system-x86_64-headless.exe',

  // 非 x64 架构的 qemu，x64 主机上不可达（上游包里 400+ MB 就是这几组）
  'emulator/qemu/windows-x86_64/qemu-system-aarch64.exe',
  'emulator/qemu/windows-x86_64/qemu-system-aarch64-headless.exe',
  'emulator/qemu/windows-x86_64/qemu-system-armel.exe',
  'emulator/qemu/windows-x86_64/qemu-system-armel-headless.exe',
  'emulator/qemu/windows-x86_64/qemu-system-i386.exe',
  'emulator/qemu/windows-x86_64/qemu-system-i386-headless.exe',

  // Vulkan 校验层只在调试图形问题时加载；正常启动不经过它
  'emulator/lib64/vulkan/layers/VkLayer_khronos_validation.dll',
  // lavapipe（CPU 软件 Vulkan）：GPU 模式下 emulator 用的是主机驱动或 swiftshader
  'emulator/lib64/vulkan/libvulkan_lvp.dll',

  // QtWebEngine 的 devtools 资源，只有打开远程调试面板才用
  'emulator/lib64/qt/bin/qtwebengine_devtools_resources.pak',
  'emulator/lib64/qt/resources/qtwebengine_devtools_resources.pak',

  // platform-tools 里只有 adb 是运行必需的，fastboot 是刷机用的
  'platform-tools/fastboot.exe',

  // C++ 开发头文件，运行不需要
  'emulator/include',
];

/** 目录级删除：整个目录都不要再走一遍逐文件匹配 */
const DIRS = ['emulator/include'];

/** resources 下的演示场景素材（Toren 虚拟场景 + 360 度演示视频） */
const RESOURCE_PATTERNS = [/^Toren1BD/i, /^default360/i, /^Track_.*\.mp4$/i, /^Walk_.*\.mp4$/i, /^default\.mp4$/i];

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

  for (const rel of TARGETS) {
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
