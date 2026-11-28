# ApkStart 极简版 0.6.5

在 Windows 上直接运行安卓应用的启动器。源码基于 GitHub `RoutineMiku/apkstart`（main 分支）改造，去掉了大半个界面和全部在线下载流程，安装包内置完整的安卓运行时。

## 这一版做了什么

界面砍到只剩顶栏、应用列表、底栏：炭底 `#14110f`、米白 `#efe6d9`、砖红 `#b4552f`，状态色暗绿 `#5f8b6f` 与琥珀 `#c08a3e`。设置页、主题、多语言、搜索、更新检查、横竖屏面板全部删除，一律用代码默认值。

图标换成炭色磁贴加米白 APK 加砖红 start，托盘是砖红底加米白播放三角。

安卓运行时（emulator 37.4.1.0、platform-tools、Android 34 google_apis_playstore x86_64 系统镜像）整理成 `build/runtime` 打进安装包，装完不需要联网。系统镜像压成 `system.img.xz`（2.9 GB 压到 1.07 GB），emulator 里用不到的 armel、aarch64、i386 三组 qemu 和 lavapipe 删掉，运行时从 4.11 GB 降到 1.78 GB。

首次启动把镜像展开到安装目录，2–3 分钟，只做一次，状态灯绿了才能装 APK。

## 目录说明

- `src/main.js` 主进程：窗口、托盘、IPC、运行时接管（`bootstrapBundledRuntime` 把安装目录里的 `resources/runtime` 写进设置）、splash 判空
- `src/ui/index.html`、`lite.css`、`lite.js` 极简界面
- `src/core/` 引擎、模拟器、adb、下载、驱动等原有模块（未改动）
- `build/prepare-runtime.js` 把现成运行时整理成可打包形态，镜像用 xz 压
- `build/installer.nsh` NSIS 兜底脚本，见下
- `electron-builder.yml` 打包配置

完整源码请以上游 `RoutineMiku/apkstart` 为基底，本仓库保存的是改造后的关键文件与改动说明（`CHANGES.md`）。

## 安装器的三处兜底

一是安装前按进程名清场：ApkStart、emulator、qemu-system-x86_64、qemu-system-i386、adb 全部 taskkill 再装。electron-builder 自带的检查按目录前缀匹配进程，静默安装时目录未定会误判，直接 Quit（退出码 2）。

二是安装前看磁盘：C 盘低于 20 GB 且 D 盘高于 20 GB 时，把默认目录从 `%LOCALAPPDATA%\Programs\ApkStart` 改成 `D:\ApkStart`。程序解压 2.0 GB、镜像展开 2.9 GB，之后安卓数据分区还能长到 24 GB，放系统盘迟早爆。已有安装记忆或用户自选目录不动。日志写在 `%TEMP%\apkstart-init.log`。

三是桌面临捷方式用 NSIS 原生再写一遍，防桌面被 OneDrive 重定向或安全软件回滚；卸载前先结束 qemu、adb、netsimd 残留进程，避免文件被锁删不干净。

## 自己打安装包

```
node node_modules\electron-builder\cli.js --win nsis --config electron-builder.yml
```

前提：`build/runtime` 已就绪（1.78 GB、404 文件、有 `.prepared`）。卡在 `downloaded electron progress=100%` 不动时，在 `electron-builder.yml` 临时加 `electronDist: <项目路径>\node_modules\electron\dist`，打完删掉。
