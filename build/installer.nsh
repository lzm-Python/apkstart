; ApkStart 自定义 NSIS 脚本
; 作用：卸载开始前，先结束可能仍在后台驻留的运行时进程，
; 否则它们会锁住安装目录里的文件，导致卸载不干净、第三方粉碎工具也删不掉。
;
; ApkStart 退出后仍可能留下 detached 的 qemu（为了下次秒开），
; 所以卸载环节必须自己兜底清一遍。

!include "LogicLib.nsh"
!include "FileFunc.nsh"

; 安装前：C 盘空间不足时把默认目录改到 D 盘。
; 程序本体解压后约 2.0 GB，首次启动还要把 2.9 GB 系统镜像展开到同一目录，
; 之后安卓数据分区（默认 24 GB）也在那里长，放系统盘迟早撑爆。
!macro customInit
  FileOpen $R2 "$TEMP\apkstart-init.log" "w"
  FileWrite $R2 "before: INSTDIR=[$INSTDIR]$\r$\n"

  ${DriveSpace} "C:\" "/D=F /S=M" $R0
  FileWrite $R2 "C_free_MB=[$R0]$\r$\n"

  ; $INSTDIR 为空说明此时还没定默认目录，等于默认路径说明是全新安装；
  ; 已有安装记忆（升级/重装）不动。
  StrCpy $R1 "$LOCALAPPDATA\Programs\${PRODUCT_NAME}"
  ${If} $INSTDIR == ""
  ${OrIf} $INSTDIR == $R1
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

; 安装前：结束 ApkStart 与它自己的模拟器进程，避免覆盖文件时被占用。
; 不用 electron-builder 自带的 CHECK_APP_RUNNING：它的 FIND_PROCESS 用
;   Get-CimInstance Win32_Process | ? { $_.Path.StartsWith('$INSTDIR') }
; 而 $INSTDIR 在安装前一刻才确定，静默安装（/S）会误判成所有进程都在跑，
; 接着 MessageBox /SD IDCANCEL 直接 Quit，退出码 2、一个文件都不装。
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
; electron-builder 的 createDesktopShortcut 个别环境（桌面被 OneDrive 重定向、
; 快捷方式被安全软件回滚）会生成失败。这里用 NSIS 原生 CreateShortcut 再写一次。
!macro customInstall
  DetailPrint "正在创建桌面快捷方式…"
  CreateShortcut "$DESKTOP\ApkStart.lnk" "$INSTDIR\ApkStart.exe" "" "$INSTDIR\ApkStart.exe" 0 \
    SW_SHOWNORMAL "" "ApkStart — 在电脑上直接运行安卓应用"
  CreateDirectory "$SMPROGRAMS\ApkStart"
  CreateShortcut "$SMPROGRAMS\ApkStart\ApkStart.lnk" "$INSTDIR\ApkStart.exe" "" "$INSTDIR\ApkStart.exe" 0 \
    SW_SHOWNORMAL "" "ApkStart — 在电脑上直接运行安卓应用"
!macroend

!macro customUnInstall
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
  Sleep 1500
!macroend
