; Tandem installer hooks.
; Tandem's USB helper (adb.exe) can still be running from an earlier install; it keeps
; bin\adb.exe and its DLLs locked, so the files couldn't be replaced. Stop it first —
; only the copy inside Tandem's own folder, never adb from other programs.

!macro TANDEM_STOP_ADB
  DetailPrint "Closing Tandem's USB helper…"
  IfFileExists "$INSTDIR\bin\adb.exe" 0 +3
    nsExec::Exec '"$INSTDIR\bin\adb.exe" kill-server'
    Pop $0
  nsExec::Exec `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "Get-Process -Name adb -ErrorAction SilentlyContinue | Where-Object { $$_.Path -and $$_.Path.StartsWith('$INSTDIR\', [System.StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force -ErrorAction SilentlyContinue"`
  Pop $0
  Sleep 1000
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro TANDEM_STOP_ADB
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro TANDEM_STOP_ADB
!macroend
