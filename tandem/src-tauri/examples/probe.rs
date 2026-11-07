// Manual check of the adb host-protocol client against a real adb server (no device needed).
use tandem_lib::{adb, files};
use std::time::Duration;

fn main() {
    adb::set_adb_path(std::env::args().nth(1).unwrap_or("adb".into()).into());
    adb::kill_server();
    std::thread::sleep(Duration::from_millis(500));
    println!("start_server: {:?}", adb::start_server());
    println!("devices: {:?}", adb::list_devices());
    println!("version: {:?}", adb::host_query("host:version"));
    match adb::shell("nonexistent123", "echo hi", Duration::from_secs(5)) {
        Ok(o) => println!("shell unexpectedly ok: {:?}", o.out()),
        Err(e) => println!("shell on missing device -> error: {e}"),
    }
    println!("list_dir missing -> {:?}", files::list_dir("nonexistent123", "/sdcard"));
    let t = std::thread::spawn(|| {
        let mut n = 0;
        let r = adb::track_devices(|l| {
            n += 1;
            println!("track update {n}: {} devices", l.len());
        });
        println!("track ended: {r:?}");
    });
    std::thread::sleep(Duration::from_millis(800));
    adb::kill_server();
    let _ = t.join();
    tandem_lib::log::init(&std::env::temp_dir().join("tandem-probe-logs"));
    tandem_lib::tlog!("test", "probe line");
    println!("{}", tandem_lib::diag::report("probe", None));
}

#[allow(dead_code)]
fn report_check() {}
