use drawer_core::{archive, fsops, net, run_job, thumb, Jobs, Progress, Sink, CANCELLED};
use std::fs;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::Path;
use std::sync::{Arc, Mutex};

fn sink() -> (Sink, Arc<Mutex<Vec<Progress>>>) {
    let log = Arc::new(Mutex::new(Vec::new()));
    let l = log.clone();
    (Arc::new(move |p: &Progress| l.lock().unwrap().push(p.clone())), log)
}

fn write(p: &Path, s: &str) {
    fs::create_dir_all(p.parent().unwrap()).unwrap();
    fs::write(p, s).unwrap();
}

fn tree(root: &Path) -> Vec<String> {
    let (files, dirs) = fsops::walk(root.to_str().unwrap());
    let mut v: Vec<String> = files.into_iter().map(|f| f.0).chain(dirs.into_iter().map(|d| format!("{d}/"))).collect();
    v.sort();
    v
}

fn s(p: &Path) -> String {
    p.to_string_lossy().to_string()
}

#[test]
fn browse_and_folders() {
    let t = tempfile::tempdir().unwrap();
    write(&t.path().join("a/one.txt"), "1");
    write(&t.path().join(".hidden"), "x");
    let l = fsops::list(&s(t.path())).unwrap();
    assert_eq!(l.len(), 2);
    assert!(l.iter().find(|e| e.name == "a").unwrap().is_dir);
    assert!(l.iter().find(|e| e.name == ".hidden").unwrap().hidden);
    fsops::mkdir(&s(&t.path().join("b/c"))).unwrap();
    assert!(t.path().join("b/c").is_dir());
    fsops::rename(&s(&t.path().join("a/one.txt")), "two.txt").unwrap();
    assert!(t.path().join("a/two.txt").exists());
    write(&t.path().join("a/three.txt"), "3");
    assert!(fsops::rename(&s(&t.path().join("a/two.txt")), "three.txt").is_err());
    assert_eq!(fsops::exists(&[s(&t.path().join("a")), s(&t.path().join("zzz"))]), vec![true, false]);
    let (b, f, d) = fsops::size_of(&[s(t.path())]);
    assert_eq!((f, d), (3, 3));
    assert!(b >= 3);
    let (txt, tr) = fsops::read_text(&s(&t.path().join("a/three.txt")), 10).unwrap();
    assert_eq!((txt.as_str(), tr), ("3", false));
    let (txt, tr) = fsops::read_text(&s(&t.path().join("a/three.txt")), 0).unwrap();
    assert_eq!((txt.as_str(), tr), ("", true));
}

#[test]
fn copy_move_remove_search() {
    let t = tempfile::tempdir().unwrap();
    write(&t.path().join("src/d/x.txt"), "xx");
    write(&t.path().join("src/y.txt"), "yyy");
    let (sk, log) = sink();
    let jobs = Jobs::new();
    let items = vec![(s(&t.path().join("src")), s(&t.path().join("copy")))];
    run_job(&jobs, &sk, "j1", "copy", |j| fsops::copy_items(j, &items, false, false)).unwrap();
    assert_eq!(tree(&t.path().join("copy")), vec!["d/", "d/x.txt", "y.txt"]);
    let last = log.lock().unwrap().last().cloned().unwrap();
    assert_eq!((last.state.as_str(), last.done, last.total, last.files_total), ("done", 5, 5, 2));
    // existing files are kept unless overwrite
    write(&t.path().join("src/y.txt"), "NEW");
    run_job(&jobs, &sk, "j2", "copy", |j| fsops::copy_items(j, &items, false, false)).unwrap();
    assert_eq!(fs::read_to_string(t.path().join("copy/y.txt")).unwrap(), "yyy");
    run_job(&jobs, &sk, "j3", "copy", |j| fsops::copy_items(j, &items, false, true)).unwrap();
    assert_eq!(fs::read_to_string(t.path().join("copy/y.txt")).unwrap(), "NEW");
    // a folder cannot go inside itself
    let bad = vec![(s(&t.path().join("src")), s(&t.path().join("src/d/src")))];
    assert!(run_job(&jobs, &sk, "j4", "copy", |j| fsops::copy_items(j, &bad, false, false)).is_err());
    // move
    let mv = vec![(s(&t.path().join("copy")), s(&t.path().join("moved")))];
    run_job(&jobs, &sk, "j5", "move", |j| fsops::copy_items(j, &mv, true, false)).unwrap();
    assert!(!t.path().join("copy").exists());
    assert_eq!(tree(&t.path().join("moved")), vec!["d/", "d/x.txt", "y.txt"]);
    // search
    let r = drawer_core::quiet_job(&jobs, "s1", |j| fsops::search(j, &s(t.path()), "X.TXT", 10)).unwrap().unwrap();
    assert_eq!(r.0.len(), 2); // src/d/x.txt and moved/d/x.txt
    let r = drawer_core::quiet_job(&jobs, "s2", |j| fsops::search(j, &s(t.path()), "txt", 1)).unwrap().unwrap();
    assert!(r.1 && r.0.len() == 1);
    // delete for good
    run_job(&jobs, &sk, "j6", "delete", |j| fsops::remove(j, &[s(&t.path().join("moved"))], false)).unwrap();
    assert!(!t.path().join("moved").exists());
}

#[test]
fn cancel_stops_a_copy() {
    let t = tempfile::tempdir().unwrap();
    for i in 0..5 {
        write(&t.path().join(format!("s/{i}.bin")), &"z".repeat(1000));
    }
    let (sk, log) = sink();
    let jobs = Jobs::new();
    let items = vec![(s(&t.path().join("s")), s(&t.path().join("d")))];
    let j2 = jobs.clone();
    let r = run_job(&jobs, &sk, "c1", "copy", |j| {
        j2.cancel("c1");
        fsops::copy_items(j, &items, false, false)
    })
    .unwrap();
    assert!(r.is_none());
    assert_eq!(log.lock().unwrap().last().unwrap().state, "cancelled");
    let _ = CANCELLED;
}

fn make_tree(root: &Path) {
    write(&root.join("pack/readme.txt"), "hello");
    write(&root.join("pack/docs/a.txt"), "AAA");
    write(&root.join("pack/docs/deep/b.txt"), "BBBB");
    fs::create_dir_all(root.join("pack/empty")).unwrap();
}

fn roundtrip(format: &str, ext: &str, password: &str) {
    let t = tempfile::tempdir().unwrap();
    make_tree(t.path());
    let (sk, _) = sink();
    let jobs = Jobs::new();
    let arc = s(&t.path().join(format!("out.{ext}")));
    run_job(&jobs, &sk, "a1", "archive", |j| archive::create(j, &[s(&t.path().join("pack"))], &arc, format, password)).unwrap();
    let (entries, enc) = archive::list(&arc, password).unwrap();
    let names: Vec<String> = entries.iter().map(|e| e.path.clone()).collect();
    assert!(names.contains(&"pack/readme.txt".to_string()), "{format}: {names:?}");
    assert!(names.contains(&"pack/docs/deep/b.txt".to_string()), "{format}: {names:?}");
    assert_eq!(enc, !password.is_empty() && format == "zip", "{format} encrypted flag");
    // all
    let dest = t.path().join("all");
    run_job(&jobs, &sk, "a2", "extract", |j| archive::extract(j, &arc, &s(&dest), &[], "", password, true)).unwrap();
    assert_eq!(fs::read_to_string(dest.join("pack/docs/deep/b.txt")).unwrap(), "BBBB");
    // selected folder with its parent stripped
    let dest2 = t.path().join("some");
    run_job(&jobs, &sk, "a3", "extract", |j| archive::extract(j, &arc, &s(&dest2), &["pack/docs".to_string()], "pack", password, true)).unwrap();
    assert_eq!(tree(&dest2), vec!["docs/", "docs/a.txt", "docs/deep/", "docs/deep/b.txt"], "{format}");
}

#[test]
fn zip_7z_targz_roundtrip() {
    roundtrip("zip", "zip", "");
    roundtrip("7z", "7z", "");
    roundtrip("tar.gz", "tar.gz", "");
}

#[test]
fn zip_with_password() {
    roundtrip("zip", "zip", "s3cret");
    let t = tempfile::tempdir().unwrap();
    make_tree(t.path());
    let (sk, _) = sink();
    let jobs = Jobs::new();
    let arc = s(&t.path().join("p.zip"));
    run_job(&jobs, &sk, "p1", "archive", |j| archive::create(j, &[s(&t.path().join("pack"))], &arc, "zip", "s3cret")).unwrap();
    let no = run_job(&jobs, &sk, "p2", "extract", |j| archive::extract(j, &arc, &s(&t.path().join("n")), &[], "", "", true));
    assert!(no.unwrap_err().contains("password"));
    let wrong = run_job(&jobs, &sk, "p3", "extract", |j| archive::extract(j, &arc, &s(&t.path().join("w")), &[], "", "nope", true));
    assert!(wrong.unwrap_err().contains("password"));
}

#[test]
fn zip_slip_is_blocked() {
    let t = tempfile::tempdir().unwrap();
    let evil = t.path().join("evil.zip");
    {
        let mut z = zip::ZipWriter::new(fs::File::create(&evil).unwrap());
        let o = zip::write::SimpleFileOptions::default();
        z.start_file("../escaped.txt", o).unwrap();
        z.write_all(b"bad").unwrap();
        z.start_file("ok/fine.txt", o).unwrap();
        z.write_all(b"good").unwrap();
        z.finish().unwrap();
    }
    let (sk, _) = sink();
    let jobs = Jobs::new();
    let dest = t.path().join("dest");
    run_job(&jobs, &sk, "z1", "extract", |j| archive::extract(j, &s(&evil), &s(&dest), &[], "", "", true)).unwrap();
    assert!(!t.path().join("escaped.txt").exists());
    assert!(dest.join("ok/fine.txt").exists());
}

#[test]
fn single_file_compressors() {
    use flate2::write::GzEncoder;
    let t = tempfile::tempdir().unwrap();
    let gz = t.path().join("note.txt.gz");
    let mut e = GzEncoder::new(fs::File::create(&gz).unwrap(), flate2::Compression::default());
    e.write_all(b"gzip body").unwrap();
    e.finish().unwrap();
    let (sk, _) = sink();
    let jobs = Jobs::new();
    let (l, _) = archive::list(&s(&gz), "").unwrap();
    assert_eq!(l[0].path, "note.txt");
    run_job(&jobs, &sk, "g1", "extract", |j| archive::extract(j, &s(&gz), &s(&t.path().join("o")), &[], "", "", true)).unwrap();
    assert_eq!(fs::read_to_string(t.path().join("o/note.txt")).unwrap(), "gzip body");
    assert!(archive::list(&s(&t.path().join("x.dat")), "").is_err());
}

#[test]
fn thumbnails() {
    let t = tempfile::tempdir().unwrap();
    let p = t.path().join("pic.png");
    image::RgbImage::from_pixel(600, 300, image::Rgb([200, 80, 20])).save(&p).unwrap();
    let out = thumb::thumb(&s(&p), 192).unwrap();
    let small = image::open(&out).unwrap();
    assert_eq!((small.width(), small.height()), (192, 96));
    assert_eq!(thumb::thumb(&s(&p), 192).unwrap(), out); // cached
    write(&t.path().join("doc.txt"), "x");
    assert!(thumb::thumb(&s(&t.path().join("doc.txt")), 192).is_err());
}

#[test]
fn network_get_download_upload() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let got: Arc<Mutex<Vec<u8>>> = Arc::new(Mutex::new(Vec::new()));
    let g = got.clone();
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let mut st = stream.unwrap();
            let mut buf = vec![0u8; 65536];
            let mut data = Vec::new();
            // read headers
            let mut hdr_end = None;
            while hdr_end.is_none() {
                let n = st.read(&mut buf).unwrap();
                if n == 0 {
                    break;
                }
                data.extend_from_slice(&buf[..n]);
                hdr_end = data.windows(4).position(|w| w == b"\r\n\r\n");
            }
            let end = hdr_end.unwrap() + 4;
            let head = String::from_utf8_lossy(&data[..end]).to_string();
            if head.starts_with("PUT") {
                let len: usize = head.lines().find_map(|l| l.to_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse().unwrap())).unwrap();
                while data.len() < end + len {
                    let n = st.read(&mut buf).unwrap();
                    data.extend_from_slice(&buf[..n]);
                }
                *g.lock().unwrap() = data[end..end + len].to_vec();
                let body = b"{\"result\":0}";
                write!(st, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len()).unwrap();
                st.write_all(body).unwrap();
            } else if head.starts_with("GET /mega") {
                // MEGA serves encrypted bytes (vector from scripts/test-mega.mjs).
                let body = hex(MEGA_CIPHER);
                write!(st, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len()).unwrap();
                st.write_all(&body).unwrap();
            } else {
                let body = b"hello from server";
                write!(st, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len()).unwrap();
                st.write_all(body).unwrap();
            }
        }
    });
    let base = format!("http://127.0.0.1:{port}");
    assert_eq!(net::http_get(&format!("{base}/x")).unwrap(), "hello from server");
    let t = tempfile::tempdir().unwrap();
    let (sk, log) = sink();
    let jobs = Jobs::new();
    let dest = s(&t.path().join("got.txt"));
    run_job(&jobs, &sk, "d1", "download", |j| net::download(j, &format!("{base}/f"), &dest, 0)).unwrap();
    assert_eq!(fs::read_to_string(&dest).unwrap(), "hello from server");
    assert!(!Path::new(&format!("{dest}.part")).exists());
    let mdest = s(&t.path().join("mega.txt"));
    run_job(&jobs, &sk, "d2", "download", |j| net::download_decrypt(j, &format!("{base}/mega"), &mdest, 0, Some((MEGA_KEY, MEGA_IV)))).unwrap();
    assert_eq!(fs::read_to_string(&mdest).unwrap(), MEGA_PLAIN);
    let up = t.path().join("up.bin");
    fs::write(&up, vec![7u8; 300_000]).unwrap();
    let body = run_job(&jobs, &sk, "u1", "upload", |j| net::upload(j, &format!("{base}/up"), &s(&up))).unwrap().unwrap();
    assert!(body.contains("result"));
    assert_eq!(got.lock().unwrap().len(), 300_000);
    assert_eq!(log.lock().unwrap().last().unwrap().state, "done");
}

// AES-128-CTR vector made by scripts/test-mega.mjs --vector (same key derivation as megajs).
const MEGA_KEY: &str = "3e1ea0cb0d94943a8997db4b04d43ea7";
const MEGA_IV: &str = "c2018cc188d6d1d10000000000000000";
const MEGA_PLAIN: &str = "Drawer decrypts MEGA files on the device. 0123456789";
const MEGA_CIPHER: &str = "27fb6f53cb3e2be16faf8ac6a52d5af27767e0e60b22d1001ad5b60596ee0b45545b41e5a9b7adaecf5ccf2b6a9913b744e805cb";

fn hex(s: &str) -> Vec<u8> {
    (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap()).collect()
}

#[test]
fn mega_ctr_decrypts_in_pieces() {
    use aes::cipher::StreamCipher;
    let mut data = hex(MEGA_CIPHER);
    let mut c = net::ctr_cipher(MEGA_KEY, MEGA_IV).unwrap();
    // uneven pieces, as reads from the network arrive
    let (a, b) = data.split_at_mut(7);
    c.apply_keystream(a);
    let (b1, b2) = b.split_at_mut(20);
    c.apply_keystream(b1);
    c.apply_keystream(b2);
    assert_eq!(String::from_utf8(data).unwrap(), MEGA_PLAIN);
    assert!(net::ctr_cipher("zz", MEGA_IV).is_err());
}
