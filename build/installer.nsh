; ApkStart 自定义 NSIS 脚本
; 作用：卸载开始前，先结束可能仍在后台驻留的运行时进程，
; 否则它们会锁住安装目录里的文件，导致卸载不干净、第三方粉碎工具也删不掉。
;
; ApkStart 退出后仍可能留下 detached 的 qemu（为了下次秒开），
; 所以卸载环节必须自己兜底清一遍。

; 本脚本被 include 的时机早于 electron-builder 的部分模板，先把要用的头文件带上
; （重复 include 有 header guard，不影响主脚本）。
!include "LogicLib.nsh"
!include "FileFunc.nsh"

; 安装前：C 盘空间不足时把默认目录改到 D 盘。
; 原因：程序本体解压后约 2.0 GB，首次启动还要把 2.9 GB 系统镜像展开到同一目录。
; 默认目录在 C 盘（%LOCALAPPDATA%\Programs），本机实测 C 盘只剩几百 MB 时
; 向导会直接报空间不足、安装无法继续（静默安装退出码 2）。
; 用户仍可在向导里手动改成任意目录，这里只是把默认值挪到有空间的地方。
!macro customInit
  ; 记日志，便于排查静默安装的实际取值（$TEMP\apkstart-init.log）
  FileOpen $R2 "$TEMP\apkstart-init.log" "w"
  FileWrite $R2 "before: INSTDIR=[$INSTDIR]$\r$\n"

  ${DriveSpace} "C:\" "/D=F /S=M" $R0
  FileWrite $R2 "C_free_MB=[$R0]$\r$\n"

  ; $INSTDIR 为空说明此时还没定默认目录（electron-builder 的 .onInit 早于
  ; multiUser 赋默认值），等于默认路径说明是全新安装。两种情况才改，
  ; 已有安装记忆（升级/重装）不动。
  StrCpy $R1 "$LOCALAPPDATA\Programs\${PRODUCT_NAME}"
  ${If} $INSTDIR == ""
  ${OrIf} $INSTDIR == $R1
    ; C 盘是系统盘，装完还要展开 2.9 GB 镜像、之后 AVD 数据分区会持续长大，
    ; 所以 C 盘不算宽裕（低于 20 GB）就优先挪到 D 盘。
    ${DriveSpace} "D:\" "/D=F /S=M" $R3
    ${If} $R0 < 20000
    ${AndIf} $R3 > 20000
      StrCpy $INSTDIR "D:\ApkStart"
      FileWrite $R2 "action: moved to D:\ApkStart$\r$\n"
    ${ElseIf} $R0 < 6000
      FileWrite $R2 "action: C too small and D not usable$\r$\n"
    ${Else}
      StrCpy $INSTDIR $R1
      FileWrite $R2 "action: keep default$\r$\n"
    ${EndIf}
  ${EndIf}

  FileWrite $R2 "after: INSTDIR=[$INSTDIR]$\r$\n"
  FileClose $R2
!macroend

; 安装前：结束 ApkStart 与它自己的模拟器进程，避免覆盖文件时被占用。;
; 为什么不用 electron-builder 自带的那套 CHECK_APP_RUNNING：
; 它的 FIND_PROCESS 在 PowerShell 可用时用
;   Get-CimInstance Win32_Process | ? { $_.Path.StartsWith('$INSTDIR') }
; 判断“应用在运行”。$INSTDIR 在安装前一刻才确定，静默安装（/S）时按目录前缀
; 匹配会误把所有进程算成在跑，接着走 KILL→再检测→仍判定在跑→
; MessageBox /SD IDCANCEL → 直接 Quit，退出码 2、目录里一个文件都没有。
; 实测本机静默装 3 次全部 exit=2，交互式则反复弹「ApkStart 无法关闭」。
; 这里按进程名处理，逻辑简单，静默/交互一致。
!macro customCheckAppRunning
  DetailPrint "正在结束可能占用文件的进程…"
  nsExec::Exec 'taskkill.exe /F /IM ApkStart.exe'
  nsExec::Exec 'taskkill.exe /F /IM emulator.exe'
  nsExec::Exec 'taskkill.exe /F /IM qemu-system-x86_64.exe'
  nsExec::Exec 'taskkill.exe /F /IM qemu-system-i386.exe'
  nsExec::Exec 'taskkill.exe /F /IM adb.exe'
  Sleep 800
!macroend

; 安装收尾：再兜一层桌面图标。
; electron-builder 的 createDesktopShortcut 走的是它自己的 CreateShortcuts 流程，
; 个别环境（桌面被 OneDrive 重定向、快捷方式被安全软件回滚）里会生成失败，
; 用户装完发现桌面上什么都没有。这里用 NSIS 原生的 CreateShortcut 再写一次：
; $DESKTOP 走 SHGetFolderPath，能正确跟随桌面的重定向路径；写成幂等操作，
; 和 electron-builder 的重复执行也只是覆盖同一个 .lnk。
!macro customInstall
  DetailPrint "正在创建桌面快捷方式…"
  CreateShortcut "$DESKTOP\ApkStart.lnk" "$INSTDIR\ApkStart.exe" "" "$INSTDIR\ApkStart.exe" 0 \
    SW_SHOWNORMAL "" "ApkStart — 在电脑上直接运行安卓应用"
  CreateDirectory "$SMPROGRAMS\ApkStart"
  CreateShortcut "$SMPROGRAMS\ApkStart\ApkStart.lnk" "$INSTDIR\ApkStart.exe" "" "$INSTDIR\ApkStart.exe" 0 \
    SW_SHOWNORMAL "" "ApkStart — 在电脑上直接运行安卓应用"
!macroend

!macro customUnInstall
  ; 先删自己写的快捷方式入口（未安装 ApkStart 时也应无残留）
  Delete "$DESKTOP\ApkStart.lnk"
  Delete "$SMPROGRAMS\ApkStart\ApkStart.lnk"
  RMDir "$SMPROGRAMS\ApkStart"

  DetailPrint "正在结束 ApkStart 残留进程…"
  ; /F 强杀 /T 连带子进程。进程不存在时 taskkill 返回 128，忽略即可。
  nsExec::Exec 'taskkill.exe /F /T /IM ApkStart.exe'
  nsExec::Exec 'taskkill.exe /F /T /IM qemu-system-x86_64.exe'
  nsExec::Exec 'taskkill.exe /F /T /IM qemu-system-i386.exe'
  nsExec::Exec 'taskkill.exe /F /T /IM emulator.exe'
  nsExec::Exec 'taskkill.exe /F /T /IM emulator-check.exe'
  nsExec::Exec 'taskkill.exe /F /T /IM adb.exe'
  nsExec::Exec 'taskkill.exe /F /T /IM netsimd.exe'
  ; 给一点时间让进程真正退出、释放文件句柄
  Sleep 1500
!macroend
