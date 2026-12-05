//! Fallback controller connection through Windows file transfer (MTP), for when USB debugging
//! is not available. Uses the Windows Shell (the same engine as File Explorer) from a hidden
//! PowerShell process. DJI Fly cannot be restarted this way — the pilot closes and reopens it.
//!
//! Path on the device: <device>\<storage>\Android\data\dji.go.v5 (or dji.go.v6)\files\waypoint\<UUID>\<UUID>.kmz

use std::path::PathBuf;
use std::process::Command;
use tauri::ipc::{InvokeBody, Request, Response};

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const SCRIPT: &str = r#"
$ErrorActionPreference = 'Stop'
$sh = New-Object -ComObject Shell.Application
function Kid($folder, $name) { if ($folder -eq $null) { return $null }; foreach ($i in $folder.Items()) { if ($i.Name -eq $name) { return $i } }; return $null }
function Size($item) { $s = $item.ExtendedProperty('System.Size'); if (-not $s) { $s = $item.Size }; return [int64]$s }
function Dirs() {
  $res = @()
  foreach ($dev in $sh.NameSpace(17).Items()) {
    if ($dev.Path -match '^[A-Za-z]:\\') { continue }
    if (-not $dev.IsFolder) { continue }
    foreach ($st in $dev.GetFolder.Items()) {
      if (-not $st.IsFolder) { continue }
      $a = Kid $st.GetFolder 'Android'; if ($a -eq $null) { continue }
      $d = Kid $a.GetFolder 'data'; if ($d -eq $null) { continue }
      foreach ($pkg in @('dji.go.v6', 'dji.go.v5')) {
        $j = Kid $d.GetFolder $pkg; if ($j -eq $null) { continue }
        $f = Kid $j.GetFolder 'files'; if ($f -eq $null) { continue }
        $w = Kid $f.GetFolder 'waypoint'; if ($w -eq $null) { continue }
        $res += ,@($dev.Name, $st.Name, $w.GetFolder, $pkg)
      }
    }
  }
  return ,$res
}
function Target() {
  foreach ($x in (Dirs)) {
    if ($x[0] -ne $env:MM4_DEV -or $x[1] -ne $env:MM4_STOR) { continue }
    $u = Kid $x[2] $env:MM4_UUID; if ($u -eq $null) { continue }
    return ,@($u.GetFolder, (Kid $u.GetFolder ($env:MM4_UUID + '.kmz')))
  }
  throw 'Mission folder not found on the controller.'
}
switch ($env:MM4_OP) {
  'list' {
    foreach ($x in (Dirs)) {
      foreach ($u in $x[2].Items()) {
        if (-not $u.IsFolder) { continue }
        $k = Kid $u.GetFolder ($u.Name + '.kmz'); if ($k -eq $null) { continue }
        $t = [int64](($k.ModifyDate.ToUniversalTime() - [datetime]'1970-01-01').TotalSeconds)
        Write-Output ("{0}|{1}|{2}|{3}|{4}" -f $x[0], $x[1], $u.Name, (Size $k), $t)
      }
    }
  }
  'read' {
    $t = Target; if ($t[1] -eq $null) { throw 'Mission file not found.' }
    $want = Size $t[1]
    $sh.NameSpace($env:MM4_TMP).CopyHere($t[1], 4 + 16 + 1024)
    $p = Join-Path $env:MM4_TMP ($env:MM4_UUID + '.kmz')
    for ($i = 0; $i -lt 240; $i++) { if ((Test-Path $p) -and ((Get-Item $p).Length -eq $want)) { Write-Output 'ok'; exit 0 }; Start-Sleep -Milliseconds 250 }
    throw 'Timed out reading the mission file.'
  }
  'write' {
    $t = Target
    $t[0].CopyHere($env:MM4_FILE, 4 + 16 + 1024)
    $want = [int64]$env:MM4_SIZE
    for ($i = 0; $i -lt 480; $i++) {
      $k = Kid $t[0] ($env:MM4_UUID + '.kmz')
      if ($k -ne $null -and (Size $k) -eq $want) { Write-Output 'ok'; exit 0 }
      Start-Sleep -Milliseconds 250
    }
    throw 'Timed out writing the mission file (if Windows asked to replace it, choose Replace).'
  }
}
"#;

fn ps(envs: &[(&str, String)]) -> Result<String, String> {
    let mut cmd = Command::new("powershell");
    cmd.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", SCRIPT]);
    for (k, v) in envs {
        cmd.env(k, v);
    }
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let o = cmd.output().map_err(|e| format!("could not start Windows file transfer ({e})"))?;
    if !o.status.success() {
        let err = String::from_utf8_lossy(&o.stderr);
        let line = err.lines().find(|l| !l.trim().is_empty()).unwrap_or("unknown error").trim().to_string();
        return Err(line);
    }
    Ok(String::from_utf8_lossy(&o.stdout).into_owned())
}

fn tmp_dir() -> Result<PathBuf, String> {
    let n = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let d = std::env::temp_dir().join(format!("mymavic4-mtp-{n}"));
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

#[tauri::command]
pub async fn mtp_list() -> Result<String, String> {
    ps(&[("MM4_OP", "list".into())])
}

#[tauri::command]
pub async fn mtp_read(dev: String, stor: String, uuid: String) -> Result<Response, String> {
    let dir = tmp_dir()?;
    let r = ps(&[("MM4_OP", "read".into()), ("MM4_DEV", dev), ("MM4_STOR", stor), ("MM4_UUID", uuid.clone()), ("MM4_TMP", dir.to_string_lossy().into_owned())]);
    let file = dir.join(format!("{uuid}.kmz"));
    let out = r.and_then(|_| std::fs::read(&file).map_err(|e| e.to_string()));
    let _ = std::fs::remove_dir_all(&dir);
    Ok(Response::new(out?))
}

#[tauri::command]
pub async fn mtp_write(request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected file bytes".into());
    };
    let h = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).map(crate::adb::decode);
    let (dev, stor, uuid) = (h("x-dev").ok_or("missing device")?, h("x-stor").ok_or("missing storage")?, h("x-uuid").ok_or("missing mission id")?);
    let dir = tmp_dir()?;
    let file = dir.join(format!("{uuid}.kmz"));
    std::fs::write(&file, bytes).map_err(|e| e.to_string())?;
    let r = ps(&[
        ("MM4_OP", "write".into()), ("MM4_DEV", dev), ("MM4_STOR", stor), ("MM4_UUID", uuid),
        ("MM4_FILE", file.to_string_lossy().into_owned()), ("MM4_SIZE", bytes.len().to_string()),
    ]);
    let _ = std::fs::remove_dir_all(&dir);
    r.map(|_| ())
}
