//! LocalTutorsPort's Tauri side (src/adapters/local-tutors/tauri, ADR 0042): the course live in Tutors on
//! this computer. Serves the open course's built folder (json/) on 127.0.0.1 only, starts the reader with
//! `pnpm dev` only in a folder that is a copy of the Tutors repository, and shows the course in a Tutors
//! window of its own, which has no access to Studio's commands (capabilities name only the main window).
//! By default the reader is the one inside Studio (ADR 0045): its static files, which the installer carries,
//! served on 127.0.0.1 to GET and HEAD only, with their fallback page and a content security policy.

use serde::Serialize;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream, ToSocketAddrs};
use std::path::{Component, Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};

use crate::fs::CourseState;

/// The first port the course is served on, as in src/domain/live-tutors.ts; the next free one up to 8199 after.
const COURSE_PORT: u16 = 8190;
/// The reader's usual port under `pnpm dev`, where Studio looks for a Tutors already running.
const READER_PORT: u16 = 5173;
/// The first port the reader inside Studio is served on, as in src/domain/live-tutors.ts; the next free one up to 8209 after.
const INSIDE_READER_PORT: u16 = 8200;
/// The page the reader inside Studio answers for any path that names no file (SvelteKit's static fallback).
pub const READER_FALLBACK: &str = "200.html";
/// The reader inside Studio's content security policy, word for word as READER_CSP in src/domain/live-tutors.ts.
pub const READER_CSP: &str = "default-src 'self'; script-src 'self' 'unsafe-inline' https://acrobatservices.adobe.com; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: http://127.0.0.1:* https:; font-src 'self' data: https:; connect-src 'self' http://127.0.0.1:* https:; media-src 'self' http://127.0.0.1:* https:; frame-src 'self' http://127.0.0.1:* https:; object-src 'none'; base-uri 'self'; form-action 'none'";

/// How a folder is served: the course (with the CORS header Netlify sets) or the reader (its fallback and CSP).
#[derive(Clone, Copy)]
pub struct Site {
    cors: bool,
    fallback: Option<&'static str>,
    csp: Option<&'static str>,
}
pub(crate) const COURSE_SITE: Site = Site {
    cors: true,
    fallback: None,
    csp: None,
};
const READER_SITE: Site = Site {
    cors: false,
    fallback: Some(READER_FALLBACK),
    csp: Some(READER_CSP),
};

/// The Tutors repository's package name, and what the reader's /healthz names itself.
const TUTORS_PACKAGE: &str = "tutors-mono-repo";
const READER_APP: &str = "tutors-reader";
/// How long the first `pnpm dev` may take: it builds Tutors' UI packages before the reader starts.
const READER_WAIT: Duration = Duration::from_secs(300);
/// The label of Studio's Tutors window.
pub(crate) const WINDOW: &str = "tutors";

pub(crate) struct Server {
    pub(crate) port: u16,
    pub(crate) root: PathBuf,
    pub(crate) stop: Arc<AtomicBool>,
}

#[derive(Default)]
pub struct Live {
    server: Option<Server>,
    reader: Option<Child>,
    /// The reader inside Studio, while it is served.
    inside: Option<Server>,
}

pub struct LiveState(pub Mutex<Live>);

/// The path on the reader inside Studio that lists courses on Tutors' home page in the lecturer's browser, then
/// goes on to that page (ADR 0078): the reader's storage belongs to its address, so only a page there can list.
pub(crate) const STUDIO_HOME: &str = "/studio-home";

/// The page STUDIO_HOME answers, set by Studio before it opens the browser; None answers a page that only goes on.
pub(crate) static HOME_PAGE: Mutex<Option<String>> = Mutex::new(None);

/// The page that goes on to Tutors' home page, listing nothing.
const ON_HOME: &str = "<!doctype html><meta charset=\"utf-8\"><title>Tutors</title><script>location.replace('/')</script>";

/// The port the reader inside Studio answers on, while Studio serves it.
pub(crate) fn inside_port(live: &LiveState) -> Option<u16> {
    live.0
        .lock()
        .ok()?
        .inside
        .as_ref()
        .map(|inside| inside.port)
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Facts {
    package_name: Option<String>,
    reader: bool,
    installed: bool,
}

/// What Studio can see in a folder the lecturer chose as their copy of Tutors.
pub fn facts_of(folder: &Path) -> Facts {
    let package_name = std::fs::read_to_string(folder.join("package.json"))
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .and_then(|json| {
            json.get("name")
                .and_then(|name| name.as_str())
                .map(str::to_string)
        });
    Facts {
        package_name,
        reader: folder.join("apps").join("reader").is_dir(),
        installed: folder.join("node_modules").is_dir(),
    }
}

/// The file a request path names inside `root`, or None for anything outside it or not a file.
pub fn file_for(root: &Path, request_path: &str) -> Option<PathBuf> {
    let path = request_path.split(['?', '#']).next().unwrap_or("");
    let decoded = percent_decode(path)?;
    let mut file = root.to_path_buf();
    for component in Path::new(decoded.trim_start_matches('/')).components() {
        match component {
            Component::Normal(part) => file.push(part),
            Component::CurDir => {}
            _ => return None,
        }
    }
    let file = file.canonicalize().ok()?;
    let file = if file.is_dir() {
        file.join("index.html")
    } else {
        file
    };
    (file.starts_with(root) && file.is_file()).then_some(file)
}

/// The file to answer a request with: the one it names, else the site's fallback page, if it has one.
fn file_or_fallback(root: &Path, request_path: &str, site: Site) -> Option<PathBuf> {
    file_for(root, request_path).or_else(|| {
        site.fallback
            .map(|page| root.join(page))
            .filter(|page| page.is_file())
    })
}

fn percent_decode(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = std::str::from_utf8(bytes.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

fn content_type(file: &Path) -> &'static str {
    match file
        .extension()
        .and_then(|e| e.to_str())
        .map(str::to_ascii_lowercase)
        .as_deref()
    {
        Some("json") => "application/json",
        Some("html") => "text/html",
        Some("md") => "text/markdown",
        Some("txt") => "text/plain",
        Some("csv") => "text/csv",
        Some("xml") => "application/xml",
        Some("pdf") => "application/pdf",
        Some("png") => "image/png",
        Some("jpg") => "image/jpeg",
        Some("jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("svg") => "image/svg+xml",
        Some("webp") => "image/webp",
        Some("avif") => "image/avif",
        Some("ico") => "image/x-icon",
        Some("zip") => "application/zip",
        Some("js") => "text/javascript",
        Some("mjs") => "text/javascript",
        Some("wasm") => "application/wasm",
        Some("css") => "text/css",
        Some("woff") => "font/woff",
        Some("woff2") => "font/woff2",
        Some("ttf") => "font/ttf",
        Some("otf") => "font/otf",
        Some("mp4") => "video/mp4",
        Some("webm") => "video/webm",
        Some("ogv") => "video/ogg",
        Some("mp3") => "audio/mpeg",
        Some("m4a") => "audio/mp4",
        Some("ogg") => "audio/ogg",
        Some("wav") => "audio/wav",
        Some("vtt") => "text/vtt",
        Some("webmanifest") => "application/manifest+json",
        _ => "application/octet-stream",
    }
}

/// Answers one request: GET or HEAD of a file inside `root`, with no caching, and the site's headers.
fn answer(mut stream: TcpStream, root: &Path, site: Site) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut head = Vec::new();
    let mut buffer = [0u8; 1024];
    while !head.windows(4).any(|w| w == b"\r\n\r\n") && head.len() < 16 * 1024 {
        match stream.read(&mut buffer) {
            Ok(0) | Err(_) => break,
            Ok(n) => head.extend_from_slice(&buffer[..n]),
        }
    }
    let head = String::from_utf8_lossy(&head);
    let mut parts = head.lines().next().unwrap_or("").split_whitespace();
    let (method, path) = (parts.next().unwrap_or(""), parts.next().unwrap_or("/"));
    let mut common = String::from("Cache-Control: no-store\r\nConnection: close\r\n");
    if site.cors {
        common.push_str("Access-Control-Allow-Origin: *\r\n");
    }
    if let Some(csp) = site.csp {
        common.push_str(&format!("Content-Security-Policy: {csp}\r\n"));
    }
    // The reader inside Studio's own page that lists courses on its home page in a browser (ADR 0078).
    if site.fallback.is_some() && (method == "GET" || method == "HEAD") && path == STUDIO_HOME {
        let body = HOME_PAGE
            .lock()
            .ok()
            .and_then(|page| page.clone())
            .unwrap_or_else(|| ON_HOME.to_string());
        let mut reply = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\n{common}\r\n",
            body.len()
        )
        .into_bytes();
        if method == "GET" {
            reply.extend_from_slice(body.as_bytes());
        }
        let _ = stream.write_all(&reply);
        return;
    }
    let reply = match (method, file_or_fallback(root, path, site)) {
        ("GET" | "HEAD", Some(file)) => match std::fs::read(&file) {
            Ok(body) => {
                let header = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: {}\r\nContent-Length: {}\r\n{common}\r\n",
                    content_type(&file),
                    body.len()
                );
                let mut reply = header.into_bytes();
                if method == "GET" {
                    reply.extend_from_slice(&body);
                }
                reply
            }
            Err(_) => {
                format!("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n{common}\r\n").into_bytes()
            }
        },
        ("GET" | "HEAD", None) => {
            format!("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n{common}\r\n").into_bytes()
        }
        _ => format!("HTTP/1.1 405 Method Not Allowed\r\nContent-Length: 0\r\n{common}\r\n")
            .into_bytes(),
    };
    let _ = stream.write_all(&reply);
}

/// Serves the course's `root` on the first free port from COURSE_PORT, on 127.0.0.1 only, until `stop` is set.
fn serve(root: PathBuf) -> Result<Server, String> {
    serve_site(root, COURSE_PORT, COURSE_SITE)
}

/// Serves `root` as `site` on the first free port of ten from `first`, on 127.0.0.1 only, until `stop` is set.
fn serve_site(root: PathBuf, first: u16, site: Site) -> Result<Server, String> {
    serve_on(root, first, 10, site)
}

/// Serves `root` as `site` on the first free port of `count` from `first`, on 127.0.0.1 only, until `stop` is set.
pub(crate) fn serve_on(
    root: PathBuf,
    first: u16,
    count: u16,
    site: Site,
) -> Result<Server, String> {
    let last = first + (count - 1);
    let listener = (first..=last)
        .find_map(|port| TcpListener::bind(("127.0.0.1", port)).ok())
        .ok_or_else(|| format!("Ports {first} to {last} are all in use on this computer."))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let stop = Arc::new(AtomicBool::new(false));
    let (flag, served) = (stop.clone(), root.clone());
    thread::spawn(move || {
        while !flag.load(Ordering::Relaxed) {
            match listener.accept() {
                Ok((stream, _)) => {
                    let _ = stream.set_nonblocking(false);
                    let root = served.clone();
                    thread::spawn(move || answer(stream, &root, site));
                }
                Err(_) => thread::sleep(Duration::from_millis(40)),
            }
        }
    });
    Ok(Server { port, root, stop })
}

/// Whether the Tutors reader answers on `port` of this computer (IPv4 or IPv6, as `localhost` resolves).
fn reader_answers(port: u16) -> bool {
    let Ok(addresses) = ("localhost", port).to_socket_addrs() else {
        return false;
    };
    addresses.into_iter().any(|address| {
        let Ok(mut stream) = TcpStream::connect_timeout(&address, Duration::from_millis(800))
        else {
            return false;
        };
        let _ = stream.set_read_timeout(Some(Duration::from_secs(3)));
        if stream
            .write_all(
                format!("GET /healthz HTTP/1.0\r\nHost: localhost:{port}\r\n\r\n").as_bytes(),
            )
            .is_err()
        {
            return false;
        }
        let mut body = String::new();
        let _ = stream.take(256 * 1024).read_to_string(&mut body);
        body.contains(READER_APP)
    })
}

/// The address a line of `pnpm dev`'s output says the reader answers on ("Local:   http://localhost:5174/").
pub fn origin_in(line: &str) -> Option<String> {
    let mut plain = String::new();
    let mut chars = line.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\u{1b}' {
            for next in chars.by_ref() {
                if next.is_ascii_alphabetic() {
                    break;
                }
            }
        } else {
            plain.push(c);
        }
    }
    let after = plain.split("Local:").nth(1)?.trim_start();
    let rest = after
        .strip_prefix("http://localhost:")
        .or_else(|| after.strip_prefix("http://127.0.0.1:"))?;
    let digits: String = rest.chars().take_while(char::is_ascii_digit).collect();
    let host = if after.starts_with("http://localhost:") {
        "localhost"
    } else {
        "127.0.0.1"
    };
    (!digits.is_empty()).then(|| format!("http://{host}:{digits}"))
}

/// True for a link Studio shows in its Tutors window: a reader on this computer reading a course on this computer.
pub fn is_live_link(link: &str) -> bool {
    let Some(rest) = link
        .strip_prefix("http://localhost:")
        .or_else(|| link.strip_prefix("http://127.0.0.1:"))
    else {
        return false;
    };
    let Some((port, course)) = rest.split_once("/course/127.0.0.1:") else {
        return false;
    };
    let numeric = |s: &str| !s.is_empty() && s.len() <= 5 && s.chars().all(|c| c.is_ascii_digit());
    numeric(port) && numeric(course)
}

/// The home page of a reader on this computer, where it lists the courses read in it (isReaderHome in
/// src/domain/live-tutors.ts, STU-0311).
pub fn is_reader_home(link: &str) -> bool {
    let Some(rest) = link
        .strip_prefix("http://localhost:")
        .or_else(|| link.strip_prefix("http://127.0.0.1:"))
    else {
        return false;
    };
    let port = rest.strip_suffix('/').unwrap_or(rest);
    !port.is_empty() && port.len() <= 5 && port.chars().all(|c| c.is_ascii_digit())
}

fn stop_child(child: &mut Child) {
    #[cfg(unix)]
    {
        // `pnpm dev` runs Vite as a child of its own: stop the whole group Studio started it in. Signal
        // it directly: some `kill` programs (procps 3.3 on Ubuntu 22.04) read `-TERM -<group>` as
        // `-1`, every process the user may signal.
        extern "C" {
            fn kill(pid: i32, signal: i32) -> i32;
        }
        const SIGTERM: i32 = 15;
        if let Ok(group) = i32::try_from(child.id()) {
            if group > 1 {
                unsafe {
                    kill(-group, SIGTERM);
                }
            }
        }
    }
    #[cfg(windows)]
    {
        let _ = Command::new("taskkill")
            .args(["/PID", &child.id().to_string(), "/T", "/F"])
            .status();
    }
    let _ = child.kill();
    let _ = child.wait();
}

/// On unix the reader runs under a small shell, in a process group of its own, that holds the read end
/// of a pipe only Studio writes to. However Studio ends (quit, crash, force quit, Ctrl-C under
/// `pnpm tauri dev`) the pipe closes and the shell stops the whole group, `pnpm`, Vite and all (STU-0444).
/// If the program stops by itself, the shell ends with its status, so Studio still hears it stop.
#[cfg(unix)]
const READER_GUARD: &str = "exec 3<&0 0</dev/null
\"$@\" 3<&- &
p=$!
{ read -r line <&3; kill -TERM 0; } &
w=$!
wait $p
s=$?
kill $w 2>/dev/null
exit $s";

/// The command that runs a program as the reader Studio starts: one that can't outlive Studio (STU-0444).
fn reader_command(program: &[&str]) -> Command {
    #[cfg(unix)]
    let mut command = {
        use std::os::unix::process::CommandExt;
        let mut c = Command::new("sh");
        c.args(["-c", READER_GUARD, "sh"]).args(program);
        c.process_group(0);
        c
    };
    #[cfg(windows)]
    let mut command = {
        use std::os::windows::process::CommandExt;
        let mut c = Command::new("cmd");
        c.arg("/C").args(program);
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        c
    };
    command.stdin(Stdio::piped());
    command
}

/// On Windows, puts the reader in a job that Windows closes when Studio's process ends, however it ends,
/// and that stops every process in it when it closes (STU-0444). On unix the guard shell does this.
#[cfg(windows)]
fn bind_to_studio(child: &Child) {
    use std::sync::OnceLock;
    static STUDIO_JOB: OnceLock<usize> = OnceLock::new();
    let job = *STUDIO_JOB.get_or_init(|| windows_job::kill_on_close() as usize);
    if job != 0 {
        windows_job::assign(job as windows_job::Handle, child);
    }
}

#[cfg(unix)]
fn bind_to_studio(_child: &Child) {}

/// The three calls into kernel32 a job that ends with Studio needs; Rust's standard library links kernel32.
#[cfg(windows)]
mod windows_job {
    use std::ffi::c_void;
    use std::os::windows::io::AsRawHandle;
    use std::process::Child;

    pub type Handle = *mut c_void;
    const JOB_OBJECT_EXTENDED_LIMIT_INFORMATION: i32 = 9;
    const JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE: u32 = 0x2000;

    #[repr(C)]
    #[derive(Default)]
    struct BasicLimits {
        per_process_user_time_limit: i64,
        per_job_user_time_limit: i64,
        limit_flags: u32,
        minimum_working_set_size: usize,
        maximum_working_set_size: usize,
        active_process_limit: u32,
        affinity: usize,
        priority_class: u32,
        scheduling_class: u32,
    }

    #[repr(C)]
    #[derive(Default)]
    struct ExtendedLimits {
        basic: BasicLimits,
        io_counters: [u64; 6],
        process_memory_limit: usize,
        job_memory_limit: usize,
        peak_process_memory_used: usize,
        peak_job_memory_used: usize,
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateJobObjectW(attributes: *mut c_void, name: *const u16) -> Handle;
        fn SetInformationJobObject(
            job: Handle,
            class: i32,
            info: *const c_void,
            length: u32,
        ) -> i32;
        fn AssignProcessToJobObject(job: Handle, process: Handle) -> i32;
        fn CloseHandle(handle: Handle) -> i32;
    }

    /// A new job that stops every process in it when its last handle closes; null if Windows refuses.
    pub fn kill_on_close() -> Handle {
        unsafe {
            let job = CreateJobObjectW(std::ptr::null_mut(), std::ptr::null());
            if job.is_null() {
                return job;
            }
            let mut limits = ExtendedLimits::default();
            limits.basic.limit_flags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            let set = SetInformationJobObject(
                job,
                JOB_OBJECT_EXTENDED_LIMIT_INFORMATION,
                &limits as *const ExtendedLimits as *const c_void,
                std::mem::size_of::<ExtendedLimits>() as u32,
            );
            if set == 0 {
                CloseHandle(job);
                return std::ptr::null_mut();
            }
            job
        }
    }

    pub fn assign(job: Handle, child: &Child) -> bool {
        unsafe { AssignProcessToJobObject(job, child.as_raw_handle() as Handle) != 0 }
    }

    pub fn close(job: Handle) {
        unsafe {
            CloseHandle(job);
        }
    }
}

/// Stops serving the course and the reader Studio started; heard when Studio quits, too.
pub fn stop_all(live: &mut Live) {
    if let Some(server) = live.server.take() {
        server.stop.store(true, Ordering::Relaxed);
    }
    if let Some(mut child) = live.reader.take() {
        stop_child(&mut child);
    }
    if let Some(inside) = live.inside.take() {
        inside.stop.store(true, Ordering::Relaxed);
    }
}

/// The reader's static files this copy of Studio carries: `TUTORS_READER` for development, else the
/// installer's `reader` resource; None when neither holds the fallback page.
pub fn reader_folder(resources: Option<PathBuf>) -> Option<PathBuf> {
    let candidates = [
        std::env::var_os("TUTORS_READER").map(PathBuf::from),
        resources.map(|dir| dir.join("reader")),
        // `pnpm tauri dev` copies no resources: there, the reader `pnpm bundle reader` built in the source tree (ADR 0066).
        cfg!(debug_assertions).then(|| {
            Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("resources")
                .join("reader")
        }),
    ];
    candidates
        .into_iter()
        .flatten()
        .find(|dir| dir.join(READER_FALLBACK).is_file())
        .and_then(|dir| dir.canonicalize().ok())
}

fn inside_reader(app: &AppHandle) -> Option<PathBuf> {
    reader_folder(app.path().resource_dir().ok())
}

#[tauri::command]
pub fn tutors_inside_present(app: AppHandle) -> bool {
    inside_reader(&app).is_some()
}

/// Serves the reader inside Studio, once; the address it answers on.
#[tauri::command]
pub fn tutors_inside_start(app: AppHandle, live: State<LiveState>) -> Result<String, String> {
    let root = inside_reader(&app).ok_or("This copy of Studio carries no Tutors reader.")?;
    let mut live = live.0.lock().map_err(|e| e.to_string())?;
    if let Some(inside) = &live.inside {
        return Ok(format!("http://127.0.0.1:{}", inside.port));
    }
    let inside = serve_site(root, INSIDE_READER_PORT, READER_SITE)?;
    let origin = format!("http://127.0.0.1:{}", inside.port);
    live.inside = Some(inside);
    Ok(origin)
}

#[tauri::command]
pub fn tutors_facts(folder: String) -> Facts {
    facts_of(Path::new(&folder))
}

/// Serves the open course's json/ folder, starting again if a different course was served before; the port.
#[tauri::command]
pub fn tutors_serve(course: State<CourseState>, live: State<LiveState>) -> Result<u16, String> {
    let root = crate::fs::open_root(&course)?
        .join("json")
        .canonicalize()
        .map_err(|_| "The course hasn't been built yet.".to_string())?;
    let mut live = live.0.lock().map_err(|e| e.to_string())?;
    if let Some(server) = &live.server {
        if server.root == root {
            return Ok(server.port);
        }
        server.stop.store(true, Ordering::Relaxed);
        thread::sleep(Duration::from_millis(100));
    }
    let server = serve(root)?;
    let port = server.port;
    live.server = Some(server);
    Ok(port)
}

#[tauri::command]
pub async fn tutors_reader_answers() -> bool {
    tauri::async_runtime::spawn_blocking(|| reader_answers(READER_PORT))
        .await
        .unwrap_or(false)
}

/// Starts `pnpm dev` in the lecturer's copy of Tutors, in anonymous mode, and waits for the address it answers on.
#[tauri::command]
pub async fn tutors_reader_start(
    live: State<'_, LiveState>,
    folder: String,
) -> Result<String, String> {
    let folder = PathBuf::from(folder);
    let facts = facts_of(&folder);
    if facts.package_name.as_deref() != Some(TUTORS_PACKAGE) || !facts.reader {
        return Err("This folder isn't a copy of Tutors.".into());
    }
    let mut command = reader_command(&["pnpm", "dev"]);
    command
        .current_dir(&folder)
        .env("PUBLIC_ANON_MODE", "TRUE")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = command
        .spawn()
        .map_err(|e| format!("Studio couldn't run pnpm: {e}"))?;
    bind_to_studio(&child);
    let heard = Arc::new(Mutex::new((None::<String>, Vec::<String>::new())));
    for pipe in [
        child
            .stdout
            .take()
            .map(|p| Box::new(p) as Box<dyn Read + Send>),
        child
            .stderr
            .take()
            .map(|p| Box::new(p) as Box<dyn Read + Send>),
    ]
    .into_iter()
    .flatten()
    {
        let heard = heard.clone();
        thread::spawn(move || {
            for line in BufReader::new(pipe).lines().map_while(Result::ok) {
                let mut heard = heard.lock().unwrap();
                if heard.0.is_none() {
                    heard.0 = origin_in(&line);
                }
                heard.1.push(line);
                if heard.1.len() > 40 {
                    heard.1.remove(0);
                }
            }
        });
    }
    let started = Instant::now();
    let outcome = tauri::async_runtime::spawn_blocking(move || loop {
        let (origin, lines) = {
            let heard = heard.lock().unwrap();
            (
                heard.0.clone(),
                heard
                    .1
                    .iter()
                    .rev()
                    .take(12)
                    .rev()
                    .cloned()
                    .collect::<Vec<_>>()
                    .join("\n"),
            )
        };
        if let Some(origin) = origin {
            return (child, Ok(origin));
        }
        if let Ok(Some(status)) = child.try_wait() {
            return (child, Err(format!("pnpm dev stopped ({status}).\n{lines}")));
        }
        if started.elapsed() > READER_WAIT {
            return (
                child,
                Err(format!(
                    "Tutors didn't answer within {} seconds.\n{lines}",
                    READER_WAIT.as_secs()
                )),
            );
        }
        thread::sleep(Duration::from_millis(250));
    })
    .await
    .map_err(|e| e.to_string())?;
    let (mut child, result) = outcome;
    match result {
        Ok(origin) => {
            let mut live = live.0.lock().map_err(|e| e.to_string())?;
            if let Some(mut earlier) = live.reader.replace(child) {
                stop_child(&mut earlier);
            }
            Ok(origin)
        }
        Err(reason) => {
            stop_child(&mut child);
            Err(reason)
        }
    }
}

/// The script every page of the Tutors window starts with (STU-0325): a small bar, bottom left, with Back (one
/// page back, as a browser's button) and Home (the reader's home page, which lists the courses read in it), and
/// Alt+Left as a browser's shortcut for Back. The window has no browser controls of its own. Fixed: nothing in
/// it comes from a course or a page.
pub const NAV_SCRIPT: &str = "(()=>{const add=()=>{if(document.getElementById('tutors-studio-nav'))return;\
const n=document.createElement('nav');n.id='tutors-studio-nav';n.setAttribute('aria-label','Tutors window');\
n.style.cssText='position:fixed;left:16px;bottom:16px;z-index:2147483646;display:flex;gap:8px;padding:6px;\
border-radius:8px;background:#fff;box-shadow:0 4px 16px rgba(0,0,0,.18);font:14px/1.2 system-ui,sans-serif';\
const b=(label,go)=>{const e=document.createElement('button');e.type='button';e.textContent=label;\
e.style.cssText='min-height:36px;padding:6px 12px;border:1px solid #c9ced6;border-radius:6px;background:#fff;color:#1f2933;cursor:pointer;font:inherit';\
e.addEventListener('click',go);n.appendChild(e);};\
b('← Back',()=>history.back());b('Home',()=>{location.href=location.origin+'/';});document.body.appendChild(n);};\
addEventListener('keydown',e=>{if(e.altKey&&e.key==='ArrowLeft'){e.preventDefault();history.back();}});\
if(document.body)add();else addEventListener('DOMContentLoaded',add);})()";

/// Shows the course in Studio's Tutors window, opening it the first time.
#[tauri::command]
pub async fn tutors_show(app: AppHandle, link: String) -> Result<(), String> {
    if !is_live_link(&link) && !is_reader_home(&link) {
        return Err("Studio shows only a Tutors reader on this computer.".into());
    }
    let url = tauri::Url::parse(&link).map_err(|e| e.to_string())?;
    if let Some(window) = app.get_webview_window(WINDOW) {
        window.navigate(url).map_err(|e| e.to_string())?;
        let _ = window.set_focus();
        return Ok(());
    }
    let mut builder = WebviewWindowBuilder::new(&app, WINDOW, WebviewUrl::External(url))
        .title("Tutors on this computer")
        .inner_size(1200.0, 820.0)
        .initialization_script(NAV_SCRIPT);
    // The same WebView2 arguments as Studio's own window, or WebView2 won't open this one (lib.rs).
    if let Some(args) = crate::window_browser_args() {
        builder = builder.additional_browser_args(&args);
    }
    builder.build().map(|_| ()).map_err(|e| e.to_string())
}

/// Reloads the Tutors window on the page it shows, so the reader reads the new build.
#[tauri::command]
pub fn tutors_refresh(app: AppHandle) -> Result<(), String> {
    match app.get_webview_window(WINDOW) {
        Some(window) => window.eval("location.reload()").map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

/// The script that puts Studio's note over the course in the Tutors window, or replaces the one there. The text
/// goes in as a JSON string, so nothing in it runs. A reload (tutors_refresh) clears it.
pub fn note_script(text: &str, failed: bool) -> String {
    let text = serde_json::to_string(text).unwrap_or_else(|_| "\"\"".into());
    let edge = if failed { "#b42318" } else { "#0f766e" };
    format!(
        "(()=>{{let n=document.getElementById('tutors-studio-note');if(!n){{n=document.createElement('div');n.id='tutors-studio-note';\
n.setAttribute('role','status');n.style.cssText='position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:360px;\
padding:12px 16px;border-radius:8px;background:#fff;color:#1f2933;font:14px/1.4 system-ui,sans-serif;\
box-shadow:0 4px 16px rgba(0,0,0,.18);border-left:4px solid {edge}';document.body.appendChild(n);}}\
n.style.borderLeftColor='{edge}';n.textContent={text};}})()"
    )
}

/// Shows Studio's note in the Tutors window: that it is updating the course, or that a change didn't build.
#[tauri::command]
pub fn tutors_note(app: AppHandle, text: String, failed: bool) -> Result<(), String> {
    match app.get_webview_window(WINDOW) {
        Some(window) => window
            .eval(note_script(&text, failed))
            .map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

#[tauri::command]
pub fn tutors_stop(app: AppHandle, live: State<LiveState>) -> Result<(), String> {
    stop_all(&mut *live.0.lock().map_err(|e| e.to_string())?);
    if let Some(window) = app.get_webview_window(WINDOW) {
        let _ = window.close();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ends_within(child: &mut Child, seconds: u64) -> Option<std::process::ExitStatus> {
        let started = Instant::now();
        while started.elapsed() < Duration::from_secs(seconds) {
            if let Ok(Some(status)) = child.try_wait() {
                return Some(status);
            }
            thread::sleep(Duration::from_millis(50));
        }
        None
    }

    #[cfg(unix)]
    fn group_alive(group: u32) -> bool {
        // A stopped process can linger as a zombie until something reaps it: count only the living.
        let listing = Command::new("ps")
            .args(["-eo", "pgid=,stat="])
            .output()
            .unwrap();
        String::from_utf8_lossy(&listing.stdout)
            .lines()
            .any(|line| {
                let mut fields = line.split_whitespace();
                fields.next() == Some(&group.to_string())
                    && !fields.next().unwrap_or("Z").starts_with('Z')
            })
    }

    #[cfg(unix)]
    #[test]
    fn the_reader_and_everything_it_started_stop_when_studio_goes_however_it_goes() {
        // `sh -c 'sleep 300 & wait'` stands for pnpm running Vite as a child of its own.
        let mut child = reader_command(&["sh", "-c", "sleep 300 & wait"])
            .spawn()
            .unwrap();
        let group = child.id();
        thread::sleep(Duration::from_millis(300));
        assert!(group_alive(group));
        // Studio ending closes its end of the pipe: nothing else is needed.
        drop(child.stdin.take());
        assert!(
            ends_within(&mut child, 5).is_some(),
            "the guard shell kept running"
        );
        let started = Instant::now();
        while group_alive(group) && started.elapsed() < Duration::from_secs(5) {
            thread::sleep(Duration::from_millis(50));
        }
        assert!(
            !group_alive(group),
            "a process the reader started outlived Studio"
        );
    }

    #[cfg(unix)]
    #[test]
    fn studio_still_hears_the_reader_stop_by_itself() {
        let mut child = reader_command(&["sh", "-c", "exit 3"]).spawn().unwrap();
        let status = ends_within(&mut child, 5).expect("the guard shell didn't end");
        assert_eq!(status.code(), Some(3));
    }

    #[cfg(unix)]
    #[test]
    fn stopping_the_reader_stops_everything_it_started() {
        let mut child = reader_command(&["sh", "-c", "sleep 300 & wait"])
            .spawn()
            .unwrap();
        let group = child.id();
        thread::sleep(Duration::from_millis(300));
        stop_child(&mut child);
        let started = Instant::now();
        while group_alive(group) && started.elapsed() < Duration::from_secs(5) {
            thread::sleep(Duration::from_millis(50));
        }
        assert!(!group_alive(group));
    }

    /// Studio stood in for: binds a reader the way `tutors_reader_start` does. The reader is Node starting
    /// Node and `cmd /C ping`, as `pnpm dev` starts Vite; it writes their ids to STUDIO_STANDIN. Run only
    /// by the tests below, as a process of its own they then end.
    #[cfg(windows)]
    #[test]
    #[ignore]
    fn studio_standin() {
        let Some(marker) = std::env::var_os("STUDIO_STANDIN") else {
            return;
        };
        let script = "const {spawn}=require('child_process');\
            const a=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});\
            const b=spawn('cmd',['/C','ping','-n','300','127.0.0.77'],{stdio:'ignore'});\
            require('fs').writeFileSync(process.env.STUDIO_STANDIN,[process.pid,a.pid,b.pid].join(' '));\
            setInterval(()=>{},1000);";
        let mut command = reader_command(&["node", "-e", script]);
        command.env("STUDIO_STANDIN", &marker);
        let child = command.spawn().unwrap();
        bind_to_studio(&child);
        let started = Instant::now();
        while !PathBuf::from(&marker).exists() && started.elapsed() < Duration::from_secs(30) {
            thread::sleep(Duration::from_millis(100));
        }
        // Long enough for the test to see the reader's processes running, then Studio closes.
        let waits = std::env::var("STUDIO_STANDIN_WAITS").map_or(0, |s| s.parse().unwrap_or(0));
        thread::sleep(Duration::from_secs(waits));
    }

    #[cfg(windows)]
    fn running(pid: &str) -> bool {
        let listing = Command::new("tasklist")
            .args(["/FI", &format!("PID eq {pid}"), "/NH", "/FO", "CSV"])
            .output()
            .unwrap();
        String::from_utf8_lossy(&listing.stdout).contains(&format!("\"{pid}\""))
    }

    /// Runs the stand-in Studio, ends it the way `end` says, and lists the reader's processes still running.
    #[cfg(windows)]
    fn left_running_after(waits: u64, end: impl FnOnce(&mut Child)) -> Vec<String> {
        let dir = tempfile::tempdir().unwrap();
        let marker = dir.path().join("pids");
        let mut command = Command::new(std::env::current_exe().unwrap());
        command
            .args([
                "live::tests::studio_standin",
                "--exact",
                "--ignored",
                "--nocapture",
            ])
            .env("STUDIO_STANDIN", &marker);
        command.env("STUDIO_STANDIN_WAITS", waits.to_string());
        let mut studio = command.spawn().unwrap();
        let started = Instant::now();
        while !marker.exists() && started.elapsed() < Duration::from_secs(60) {
            thread::sleep(Duration::from_millis(100));
        }
        thread::sleep(Duration::from_millis(500));
        let pids: Vec<String> = std::fs::read_to_string(&marker)
            .expect("the reader never started")
            .split_whitespace()
            .map(String::from)
            .collect();
        assert_eq!(pids.len(), 3);
        assert!(
            pids.iter().all(|pid| running(pid)),
            "the reader's processes didn't all start"
        );
        end(&mut studio);
        let started = Instant::now();
        while pids.iter().any(|pid| running(pid)) && started.elapsed() < Duration::from_secs(10) {
            thread::sleep(Duration::from_millis(200));
        }
        pids.into_iter().filter(|pid| running(pid)).collect()
    }

    #[cfg(windows)]
    #[test]
    fn everything_the_reader_started_stops_when_studio_is_killed() {
        let left = left_running_after(120, |studio| {
            studio.kill().unwrap();
            let _ = studio.wait();
        });
        assert!(
            left.is_empty(),
            "still running after Studio was killed: {left:?}"
        );
    }

    #[cfg(windows)]
    #[test]
    fn everything_the_reader_started_stops_when_studio_closes() {
        let left = left_running_after(4, |studio| {
            let _ = studio.wait();
        });
        assert!(
            left.is_empty(),
            "still running after Studio closed: {left:?}"
        );
    }

    #[cfg(windows)]
    #[test]
    fn the_reader_stops_when_the_job_studio_holds_closes() {
        let mut child = reader_command(&["ping", "-n", "300", "127.0.0.1"])
            .spawn()
            .unwrap();
        let job = windows_job::kill_on_close();
        assert!(!job.is_null());
        assert!(windows_job::assign(job, &child));
        thread::sleep(Duration::from_millis(300));
        assert!(child.try_wait().unwrap().is_none());
        windows_job::close(job);
        assert!(
            ends_within(&mut child, 5).is_some(),
            "the reader outlived Studio's job"
        );
    }

    #[test]
    fn serves_only_files_inside_the_built_folder() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("json");
        std::fs::create_dir_all(root.join("topic-01")).unwrap();
        std::fs::write(root.join("tutors.json"), "{}").unwrap();
        std::fs::write(root.join("topic-01/a b.png"), "x").unwrap();
        std::fs::write(dir.path().join("secret.txt"), "no").unwrap();
        let root = root.canonicalize().unwrap();
        assert!(file_for(&root, "/tutors.json?v=2").is_some());
        assert!(file_for(&root, "/topic-01/a%20b.png").is_some());
        assert!(file_for(&root, "/../secret.txt").is_none());
        assert!(file_for(&root, "/%2e%2e/secret.txt").is_none());
        assert!(file_for(&root, "/topic-01").is_none());
        assert!(file_for(&root, "/missing.json").is_none());
    }

    #[test]
    fn answers_with_cors_and_no_caching() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("tutors.json"), "{\"title\":\"Web\"}").unwrap();
        let server = serve(dir.path().canonicalize().unwrap()).unwrap();
        let mut stream = TcpStream::connect(("127.0.0.1", server.port)).unwrap();
        stream
            .write_all(b"GET /tutors.json HTTP/1.1\r\nHost: x\r\n\r\n")
            .unwrap();
        let mut reply = String::new();
        stream.read_to_string(&mut reply).unwrap();
        server.stop.store(true, Ordering::Relaxed);
        assert!(reply.starts_with("HTTP/1.1 200"));
        assert!(reply.contains("Access-Control-Allow-Origin: *"));
        assert!(reply.contains("Cache-Control: no-store"));
        assert!(reply.ends_with("{\"title\":\"Web\"}"));
    }

    #[test]
    fn serves_the_reader_with_its_fallback_and_policy() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join(READER_FALLBACK), "<html>reader</html>").unwrap();
        std::fs::create_dir_all(dir.path().join("_app")).unwrap();
        std::fs::write(dir.path().join("_app/start.js"), "export {}").unwrap();
        std::fs::write(dir.path().join("pdf.worker.min.mjs"), "export {}").unwrap();
        std::fs::write(dir.path().join("_app/film.mp4"), "mp4").unwrap();
        let server = serve_site(
            dir.path().canonicalize().unwrap(),
            INSIDE_READER_PORT,
            READER_SITE,
        )
        .unwrap();
        let ask = |request: &str| {
            let mut stream = TcpStream::connect(("127.0.0.1", server.port)).unwrap();
            stream.write_all(request.as_bytes()).unwrap();
            let mut reply = String::new();
            stream.read_to_string(&mut reply).unwrap();
            reply
        };
        let page = ask("GET /course/127.0.0.1:8190 HTTP/1.1\r\nHost: x\r\n\r\n");
        let script = ask("GET /_app/start.js HTTP/1.1\r\nHost: x\r\n\r\n");
        let worker = ask("GET /pdf.worker.min.mjs HTTP/1.1\r\nHost: x\r\n\r\n");
        let video = ask("GET /_app/film.mp4 HTTP/1.1\r\nHost: x\r\n\r\n");
        let post = ask("POST /api/x HTTP/1.1\r\nHost: x\r\nContent-Length: 0\r\n\r\n");
        let outside = ask("GET /../secret HTTP/1.1\r\nHost: x\r\n\r\n");
        server.stop.store(true, Ordering::Relaxed);
        assert!(page.starts_with("HTTP/1.1 200") && page.ends_with("<html>reader</html>"));
        assert!(page.contains(&format!("Content-Security-Policy: {READER_CSP}")));
        assert!(!page.contains("Access-Control-Allow-Origin"));
        assert!(script.contains("Content-Type: text/javascript") && script.ends_with("export {}"));
        // The PDF viewer's module worker and a page's video go with their own types (STU-0520).
        assert!(worker.contains("Content-Type: text/javascript"));
        assert!(video.contains("Content-Type: video/mp4"));
        assert!(post.starts_with("HTTP/1.1 405"));
        // A path outside the folder is never read; the reader's own page answers instead.
        assert!(outside.ends_with("<html>reader</html>"));
    }

    #[test]
    fn finds_the_reader_only_where_its_fallback_page_is() {
        let dir = tempfile::tempdir().unwrap();
        // A debug build falls back to the reader built in the source tree, when there is one.
        let source = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join("reader");
        let fallback = source
            .join(READER_FALLBACK)
            .is_file()
            .then(|| source.canonicalize().unwrap());
        assert_eq!(reader_folder(Some(dir.path().to_path_buf())), fallback);
        std::fs::create_dir_all(dir.path().join("reader")).unwrap();
        std::fs::write(dir.path().join("reader").join(READER_FALLBACK), "x").unwrap();
        assert_eq!(
            reader_folder(Some(dir.path().to_path_buf())),
            Some(dir.path().join("reader").canonicalize().unwrap())
        );
    }

    #[test]
    fn reads_the_readers_address_from_pnpm_dev() {
        assert_eq!(origin_in("  \u{1b}[32m➜\u{1b}[39m  \u{1b}[1mLocal\u{1b}[22m:   \u{1b}[36mhttp://localhost:\u{1b}[1m5174\u{1b}[22m/\u{1b}[39m"), Some("http://localhost:5174".into()));
        assert_eq!(origin_in("  ➜  Network: use --host to expose"), None);
    }

    #[test]
    fn shows_only_a_reader_and_course_on_this_computer() {
        assert!(is_live_link("http://localhost:5173/course/127.0.0.1:8190"));
        assert!(!is_live_link("https://evil.example/course/127.0.0.1:8190"));
        assert!(!is_live_link("http://localhost:5173/course/evil.example"));
        assert!(!is_live_link(
            "http://localhost:5173/course/127.0.0.1:8190/../x"
        ));
        assert!(is_reader_home("http://127.0.0.1:8200/"));
        assert!(is_reader_home("http://localhost:5173"));
        assert!(!is_reader_home("http://127.0.0.1:8200/course/evil.example"));
        assert!(!is_reader_home("https://127.0.0.1:8200/"));
        assert!(!is_reader_home("http://evil.example:8200/"));
    }

    #[test]
    fn the_tutors_window_has_back_and_home() {
        assert!(NAV_SCRIPT.contains("history.back()"));
        assert!(NAV_SCRIPT.contains("location.origin+'/'"));
        assert!(NAV_SCRIPT.contains("'← Back'") && NAV_SCRIPT.contains("'Home'"));
    }

    #[test]
    fn a_note_cannot_run_what_it_says() {
        let script = note_script("it's done'); alert(1); ('", false);
        assert!(script.contains("\"it's done'); alert(1); ('\""));
        assert!(note_script("x", true).contains("#b42318"));
    }

    #[test]
    fn knows_a_copy_of_tutors() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(
            dir.path().join("package.json"),
            "{\"name\":\"tutors-mono-repo\"}",
        )
        .unwrap();
        std::fs::create_dir_all(dir.path().join("apps/reader")).unwrap();
        assert_eq!(
            facts_of(dir.path()),
            Facts {
                package_name: Some("tutors-mono-repo".into()),
                reader: true,
                installed: false
            }
        );
    }
}
