# 0.7.0 轻量化改动

相对 0.6.5：安装包 1.40 GB → 1.35 GB，装完 2053 MB → 1945 MB，首次展开镜像后再省 1070 MB 磁盘。

## 1. 运行时瘦身，脚本化（`build/trim-runtime.js`，`npm run trim`）

共删 108 MB：

- `qemu-system-x86_64-headless.exe` 54.7 MB —— headless 是 `emulator.exe -no-window` 实现的，不换 exe
- aarch64 / armel / i386 三组 qemu（0.6.5 已删，脚本保留以防重跑）
- `VkLayer_khronos_validation.dll` 19.8 MB —— 只在调试图形加载
- `libvulkan_lvp.dll`（lavapipe）
- `qtwebengine_devtools_resources.pak` × 2，各 8.2 MB
- `fastboot.exe`、`emulator/include`、Toren 演示素材约 17 MB

删完复测 `emulator.exe -version` / `-accel-check` 正常（WHPX 可用）。

## 2. 展开镜像后删压缩源（省 1 GB）

`src/core/provision.js` `materializeImages`，在 `fs.renameSync(part, j.dest)` 后追加：

```js
if (j.src !== j.dest) {
  try {
    const freed = fileSize(j.src);
    fs.rmSync(j.src, { force: true });
    onLog(`已释放压缩源 ${path.basename(j.src)}（${Math.round(freed / 1048576)} MB）`);
  } catch (_) {}
}
```

原行为是 `system.img.xz`（1.07 GB）与展开后的 `system.img`（2.96 GB）并排同目录，同一套镜像存两遍。

实测：展开后 system.img 2958 MB、xz 已删，安装目录 5973 MB → 4162 MB，模拟器正常开机。

## 3. 展开完界面不再挂「展开镜像」

`src/core/engine.js` `status()` 增加：

```js
needsExtract: !!env.needsExtract,
```

`src/ui/lite.js` `refreshRuntime()`：

```js
const extractDone = !!s.sysimgOk && !!s.emulatorOk && s.needsExtract === false;
else if (bundledFlag && extractDone) setRuntime(true, '运行时已就绪');
```

实测：展开后 `banner.hidden = true`，状态灯「运行时启动中…」→ 开机后转绿。

## 体积下限

`system.img.xz` 1070 MB 占安装包 79%，加 Electron 底板约 200 MB 压缩后，1.35 GB 就是基本盘。再小只能换系统镜像或改首启下载（与「装完不联网」冲突）。
