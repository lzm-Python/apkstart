# 0.7.1 换小镜像

## 镜像

把内置的系统镜像从 `google_apis_playstore`（Android 14 + Play 商店 + GMS + ARM 翻译层）换成 `default`（AOSP，无商店、无 GMS、无 ARM 翻译层）。

| 项 | 0.7.0 | 0.7.1 |
|---|---|---|
| 官方 zip | 1441 MB | 687 MB |
| system.img 原始 | 2958 MB | 1547 MB |
| system.img.xz | 1070 MB | **471 MB** |
| vendor.img.xz | 20.4 MB | 19.2 MB |
| 运行时目录 | 1713 MB | **1113 MB** |

压缩掉的 599 MB 是这一版的主要收益。`runtime-out` 里旧 `google_apis_playstore` 目录已整个删除，只留 `system-images/android-34/default/x86_64/`。

## 代价

AOSP `default` 镜像不带 native bridge（libndk_translation / houdini），**只发布 arm64-v8a 的 APK 装不进或起来就闪**。微信、抖音、淘宝这类国内主流应用属于这一类；x86_64 或带 x86 库的应用照常。

如果后面发现真要跑纯 ARM 应用，换回 `google_apis_playstore` 只需改三处：

```js
// src/core/provision.js
const PLAY_SYSIMG = { api: '34', tag: 'google_apis_playstore', abi: 'x86_64' };
sysimgFallback: '.../sys-img/google_apis_playstore/x86_64-34_r14.zip',
playImgIndex:   '.../sys-img/google_apis_playstore/sys-img2-3.xml',
playImgFallback:'.../sys-img/google_apis_playstore/x86_64-34_r14.zip',
```

## 代码改动

1. `src/core/provision.js`：`PLAY_SYSIMG.tag` → `default`；`sysimgFallback` / `playImgIndex` / `playImgFallback` 三个镜像地址改到 `sys-img/android/` 目录（`x86_64-34_r04.zip`）。
2. `src/core/layers.js`：镜像探测路径同时认 `default` 与旧的 `google_apis_playstore`，避免老用户目录里的旧镜像认不出来。
3. `src/main.js` 的 `compatImage` 判断本来就是「tag 里带 playstore/google_apis 才开兼容模式」，AOSP 镜像自动得到 `false`，不用改。
4. `package.json` 版本 0.7.1。

## 镜像目录约定

```
system-images/android-34/default/x86_64/
  system.img.xz      471 MB   （首次启动就地展开成 system.img 1547 MB）
  vendor.img.xz       19 MB
  kernel-ranchu       16.6 MB
  encryptionkey.img   18 MB
  ramdisk.img         1.7 MB
  userdata.img        1 MB
  data/  build.prop  advancedFeatures.ini  VerifiedBootParams.textproto
```

# 0.7.0 轻量化改动

相对 0.6.5：安装包 1.40 GB → 1.35 GB，装完 2053 MB → 1945 MB，首次展开镜像后再省 1070 MB 磁盘。

## 1. 运行时瘦身，脚本化（`build/trim-runtime.js`，`npm run trim`）

共删 108 MB：headless qemu 副本 54.7 MB、aarch64/armel/i386 三组 qemu、Vulkan 校验层 19.8 MB、lavapipe、两份 devtools 资源各 8.2 MB、`fastboot.exe`、`emulator/include`、Toren 演示素材约 17 MB。

## 2. 展开镜像后删压缩源（省 1 GB）

`src/core/provision.js` 的 `materializeImages`：`renameSync` 成功后 `fs.rmSync(j.src)`，避免 `system.img.xz` 与展开出的 `system.img` 同目录并存。

## 3. 展开完界面不再挂「展开镜像」

`engine.js` 的 `status()` 增加 `needsExtract`，`ui/lite.js` 的 `refreshRuntime()` 增加 `extractDone` 分支：展开完提示条收起，状态灯转琥珀「运行时启动中…」，开机后转绿。
