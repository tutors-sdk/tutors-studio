//! FileSystemPort's Tauri side (src/adapters/fs/tauri/tauri-fs.ts). The WebView never gets general file
//! access: it opens one course folder, and every later call is a path relative to it that `resolve`
//! refuses to let escape (STU-0006).

use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};

pub struct OpenCourse {
    root: PathBuf,
    _watcher: Option<RecommendedWatcher>,
}

pub struct CourseState(pub Mutex<Option<OpenCourse>>);

#[derive(Serialize, Debug, PartialEq)]
pub struct DirEntry {
    name: String,
    kind: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    size: Option<u64>,
    /// Set for a link: the course map reads through it, emptying the bin takes only the link (ADR 0074).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    link: bool,
}

/// Joins a course-relative, "/"-separated path onto the root. Refuses absolute paths, drive prefixes,
/// "..", and backslashes, so nothing the WebView sends can reach outside the course folder.
pub fn resolve(root: &Path, relative: &str) -> Result<PathBuf, String> {
    if relative.contains('\\') {
        return Err(format!("{relative}: use / between folders"));
    }
    let mut out = root.to_path_buf();
    for component in Path::new(relative).components() {
        match component {
            Component::Normal(part) => out.push(part),
            Component::CurDir => {}
            _ => return Err(format!("{relative}: outside the course folder")),
        }
    }
    Ok(out)
}

/// The open course's root, for the publishing tools (tool.rs), which always run there.
pub fn open_root(state: &State<CourseState>) -> Result<PathBuf, String> {
    root_of(state)
}

fn root_of(state: &State<CourseState>) -> Result<PathBuf, String> {
    state
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .as_ref()
        .map(|c| c.root.clone())
        .ok_or_else(|| "no course is open".to_string())
}

fn at(state: &State<CourseState>, relative: &str) -> Result<PathBuf, String> {
    resolve(&root_of(state)?, relative)
}

/// A path Studio changes (writes, moves or removes): `resolve`, and no folder on the way to it may be a link,
/// so a change can never land in, or take from, a folder outside the course that a link points at (STU-0375).
/// The last part may be a link: moving or removing it touches only the link, and `write_copy` replaces it.
pub fn resolve_for_change(root: &Path, relative: &str) -> Result<PathBuf, String> {
    let full = resolve(root, relative)?;
    let mut folder = root.to_path_buf();
    let parts: Vec<_> = Path::new(relative)
        .components()
        .filter(|c| matches!(c, Component::Normal(_)))
        .collect();
    for part in parts.iter().take(parts.len().saturating_sub(1)) {
        folder.push(part);
        match fs::symlink_metadata(&folder) {
            Ok(meta) if meta.file_type().is_symlink() => {
                let linked = folder
                    .strip_prefix(root)
                    .unwrap_or(&folder)
                    .to_string_lossy()
                    .replace('\\', "/");
                return Err(format!("{relative}: {linked} is a link to a folder outside the course, so Studio won't change anything through it"));
            }
            Ok(_) => {}
            Err(_) => break,
        }
    }
    Ok(full)
}

fn changing(state: &State<CourseState>, relative: &str) -> Result<PathBuf, String> {
    resolve_for_change(&root_of(state)?, relative)
}

/// Writes `bytes` as a new file at `to`: written beside it, then renamed over it. Whatever was at `to` (a link,
/// or a file with other names elsewhere) is replaced, never written through, so the file it reached is unchanged (STU-0376).
pub fn write_copy(to: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = to
        .parent()
        .ok_or_else(|| "no folder to write in".to_string())?;
    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    let name = to
        .file_name()
        .ok_or_else(|| "no file name".to_string())?
        .to_string_lossy()
        .into_owned();
    let temp = parent.join(format!(".{name}.studio-{}", std::process::id()));
    fs::write(&temp, bytes).map_err(|e| e.to_string())?;
    // A link is only a name: it goes first, so the rename never meets it (Windows won't rename over one).
    if fs::symlink_metadata(to)
        .map(|m| m.file_type().is_symlink())
        .unwrap_or(false)
    {
        if let Err(e) = remove_link(to) {
            let _ = fs::remove_file(&temp);
            return Err(e.to_string());
        }
    }
    fs::rename(&temp, to).map_err(|e| {
        let _ = fs::remove_file(&temp);
        e.to_string()
    })
}

fn remove_link(link: &Path) -> std::io::Result<()> {
    fs::remove_file(link).or_else(|_| fs::remove_dir(link))
}

fn err<E: std::fmt::Display>(path: &str) -> impl Fn(E) -> String + '_ {
    move |e| format!("{path}: {e}")
}

pub fn list_dir(dir: &Path) -> Result<Vec<DirEntry>, String> {
    let mut entries = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let meta = entry.metadata().map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().into_owned();
        // `DirEntry::metadata` doesn't follow a link, so a link is listed as a file of its own, marked as a link.
        let link = meta.file_type().is_symlink();
        if meta.is_dir() {
            entries.push(DirEntry {
                name,
                kind: "dir",
                size: None,
                link,
            });
        } else {
            entries.push(DirEntry {
                name,
                kind: "file",
                size: Some(meta.len()),
                link,
            });
        }
    }
    Ok(entries)
}

pub fn move_path(from: &Path, to: &Path) -> Result<(), String> {
    if to.exists() {
        return Err("already exists".to_string());
    }
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::rename(from, to).map_err(|e| e.to_string())
}

/// A new course's folder name: lower-case letters and digits in hyphen-separated runs, as Tutors
/// names folders. Anything else (a separator, "..", a dot) is refused, so the folder lands in `parent`.
pub fn is_course_folder_name(name: &str) -> bool {
    !name.is_empty()
        && name.split('-').all(|run| {
            !run.is_empty()
                && run
                    .chars()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        })
}

/// Makes `parent/name` as a new, empty folder, failing when anything already has that name.
pub fn make_course_folder(parent: &Path, name: &str) -> Result<PathBuf, String> {
    if !is_course_folder_name(name) {
        return Err(format!("{name}: not a course folder name"));
    }
    let folder = parent.join(name);
    fs::create_dir(&folder).map_err(|e| match e.kind() {
        std::io::ErrorKind::AlreadyExists => format!("{} already exists", folder.display()),
        _ => format!("{}: {e}", folder.display()),
    })?;
    Ok(folder)
}

/// Copies `from` (a folder) into a new folder `name` inside `parent`, or the first free `name-2`,
/// `name-3`…; never into a folder that is already there, and never following a link out (ADR 0029).
pub fn copy_to_new_folder(from: &Path, parent: &Path, name: &str) -> Result<PathBuf, String> {
    if !is_course_folder_name(name) {
        return Err(format!("{name}: not a folder name Studio makes"));
    }
    if !from.is_dir() {
        return Err(format!("{}: nothing was built there", from.display()));
    }
    for n in 1..100 {
        let candidate = if n == 1 {
            name.to_string()
        } else {
            format!("{name}-{n}")
        };
        match make_course_folder(parent, &candidate) {
            Ok(folder) => {
                copy_tree(from, &folder)?;
                return Ok(folder);
            }
            Err(e) if e.ends_with("already exists") => continue,
            Err(e) => return Err(e),
        }
    }
    Err(format!(
        "{} already holds 99 copies of {name}",
        parent.display()
    ))
}

fn copy_tree(from: &Path, to: &Path) -> Result<(), String> {
    for entry in fs::read_dir(from).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let kind = entry.file_type().map_err(|e| e.to_string())?;
        let target = to.join(entry.file_name());
        if kind.is_dir() {
            fs::create_dir(&target).map_err(|e| format!("{}: {e}", target.display()))?;
            copy_tree(&entry.path(), &target)?;
        } else if kind.is_file() {
            fs::copy(entry.path(), &target).map_err(|e| format!("{}: {e}", target.display()))?;
        }
    }
    Ok(())
}

#[tauri::command]
pub fn save_copy(
    state: State<CourseState>,
    from: String,
    parent: String,
    name: String,
) -> Result<String, String> {
    let folder = copy_to_new_folder(&at(&state, &from)?, Path::new(&parent), &name)?;
    Ok(folder.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn create_course(
    app: AppHandle,
    state: State<CourseState>,
    parent: String,
    name: String,
) -> Result<(), String> {
    let folder = make_course_folder(Path::new(&parent), &name)?;
    open_course(app, state, folder.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn open_course(app: AppHandle, state: State<CourseState>, root: String) -> Result<(), String> {
    let root = PathBuf::from(root)
        .canonicalize()
        .map_err(|e| e.to_string())?;
    if !root.is_dir() {
        return Err(format!("{}: not a folder", root.display()));
    }
    let emitter = app.clone();
    let watched = root.clone();
    let watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        if event.map(|e| changes_course(&watched, &e)).unwrap_or(true) {
            let _ = emitter.emit("course-changed", ());
        }
    })
    .ok()
    .and_then(|mut w| w.watch(&root, RecursiveMode::Recursive).ok().map(|_| w));
    *state.0.lock().map_err(|e| e.to_string())? = Some(OpenCourse {
        root,
        _watcher: watcher,
    });
    Ok(())
}

#[tauri::command]
pub fn fs_list(state: State<CourseState>, dir: String) -> Result<Vec<DirEntry>, String> {
    list_dir(&at(&state, &dir)?).map_err(err(&dir))
}

#[tauri::command]
pub fn fs_read(state: State<CourseState>, path: String) -> Result<Vec<u8>, String> {
    fs::read(at(&state, &path)?).map_err(err(&path))
}

#[tauri::command]
pub fn fs_write(state: State<CourseState>, path: String, bytes: Vec<u8>) -> Result<(), String> {
    write_copy(&changing(&state, &path)?, &bytes).map_err(err(&path))
}

#[tauri::command]
pub fn fs_move(state: State<CourseState>, from: String, to: String) -> Result<(), String> {
    move_path(&changing(&state, &from)?, &changing(&state, &to)?).map_err(err(&to))
}

#[tauri::command]
pub fn fs_exists(state: State<CourseState>, path: String) -> Result<bool, String> {
    Ok(at(&state, &path)?.exists())
}

#[tauri::command]
pub fn fs_remove(state: State<CourseState>, path: String) -> Result<(), String> {
    let full = changing(&state, &path)?;
    if fs::symlink_metadata(&full)
        .map(|m| m.file_type().is_symlink())
        .unwrap_or(false)
    {
        return remove_link(&full).map_err(err(&path));
    }
    // A folder only once it is empty: emptying the bin deletes its files first (ADR 0074).
    if full.is_dir() {
        return fs::remove_dir(full).map_err(err(&path));
    }
    fs::remove_file(full).map_err(err(&path))
}

/// Whether a watch event is a change to the lecturer's course (STU-0539). Built output (json/, html/) and Studio's
/// own dot folders aren't: a build heard as a change would rebuild a live course forever (ADR 0042). Nor is a file
/// only opened or read: Linux reports those, and Studio reading the course after a change would be heard as
/// another change, so a live course would say "updating" for ever and never rebuild.
pub fn changes_course(root: &Path, event: &notify::Event) -> bool {
    !matches!(event.kind, EventKind::Access(_))
        && event.paths.iter().any(|p| lecturers_change(root, p))
}

/// Whether a changed path is the lecturer's: anything in the course but the generator's output and dot folders.
pub fn lecturers_change(root: &Path, path: &Path) -> bool {
    let relative = path.strip_prefix(root).map(Path::to_path_buf).or_else(|_| {
        let parent = path
            .parent()
            .and_then(|p| p.canonicalize().ok())
            .ok_or(())?;
        parent
            .join(path.file_name().unwrap_or_default())
            .strip_prefix(root)
            .map(Path::to_path_buf)
            .map_err(|_| ())
    });
    match relative {
        Ok(relative) => match relative.components().next() {
            Some(Component::Normal(first)) => {
                let first = first.to_string_lossy();
                !(first == "json" || first == "html" || first.starts_with('.'))
            }
            _ => true,
        },
        Err(_) => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_build_is_not_the_lecturers_change() {
        let root = Path::new("/home/lecturer/web-dev");
        assert!(lecturers_change(
            root,
            Path::new("/home/lecturer/web-dev/topic-01/topic.md")
        ));
        assert!(lecturers_change(
            root,
            Path::new("/home/lecturer/web-dev/course.md")
        ));
        assert!(!lecturers_change(
            root,
            Path::new("/home/lecturer/web-dev/json/tutors.json")
        ));
        assert!(!lecturers_change(
            root,
            Path::new("/home/lecturer/web-dev/json")
        ));
        assert!(!lecturers_change(
            root,
            Path::new("/home/lecturer/web-dev/html/index.html")
        ));
        assert!(!lecturers_change(
            root,
            Path::new("/home/lecturer/web-dev/.tutors-bin/topic-02/topic.md")
        ));
    }

    #[test]
    fn reading_a_file_is_not_a_change() {
        use notify::event::{AccessKind, AccessMode, CreateKind, DataChange, ModifyKind};
        let root = Path::new("/home/lecturer/web-dev");
        let page = PathBuf::from("/home/lecturer/web-dev/topic-01/topic.md");
        let event = |kind| notify::Event::new(kind).add_path(page.clone());
        assert!(!changes_course(
            root,
            &event(EventKind::Access(AccessKind::Open(AccessMode::Read)))
        ));
        assert!(!changes_course(
            root,
            &event(EventKind::Access(AccessKind::Close(AccessMode::Read)))
        ));
        assert!(changes_course(
            root,
            &event(EventKind::Modify(ModifyKind::Data(DataChange::Any)))
        ));
        assert!(changes_course(
            root,
            &event(EventKind::Create(CreateKind::File))
        ));
        let built = notify::Event::new(EventKind::Create(CreateKind::File))
            .add_path(PathBuf::from("/home/lecturer/web-dev/json/tutors.json"));
        assert!(!changes_course(root, &built));
    }

    #[test]
    fn resolve_keeps_paths_inside_the_course() {
        let root = Path::new("/courses/web");
        assert_eq!(
            resolve(root, "topic-01/talk-01/slides.pdf").unwrap(),
            root.join("topic-01").join("talk-01").join("slides.pdf")
        );
        assert_eq!(resolve(root, "").unwrap(), root.to_path_buf());
        assert_eq!(
            resolve(root, "./course.md").unwrap(),
            root.join("course.md")
        );
    }

    #[test]
    fn resolve_refuses_anything_that_escapes() {
        let root = Path::new("/courses/web");
        for bad in [
            "../other/course.md",
            "topic-01/../../x",
            "/etc/passwd",
            "topic-01\\..\\..\\x",
        ] {
            assert!(resolve(root, bad).is_err(), "{bad} should be refused");
        }
    }

    #[test]
    fn list_and_move_work_on_disk_and_move_never_overwrites() {
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir_all(dir.path().join("Week 3")).unwrap();
        fs::write(dir.path().join("Week 3/topic.md"), "# Week 3").unwrap();
        fs::write(dir.path().join("course.md"), "# C").unwrap();
        let mut names: Vec<_> = list_dir(dir.path())
            .unwrap()
            .into_iter()
            .map(|e| format!("{}:{}", e.name, e.kind))
            .collect();
        names.sort();
        assert_eq!(names, vec!["Week 3:dir", "course.md:file"]);
        move_path(&dir.path().join("Week 3"), &dir.path().join("topic-week-3")).unwrap();
        assert!(dir.path().join("topic-week-3/topic.md").exists());
        assert_eq!(
            move_path(
                &dir.path().join("topic-week-3"),
                &dir.path().join("course.md")
            ),
            Err("already exists".to_string())
        );
    }

    #[test]
    fn course_folder_names_are_plain_slugs() {
        for ok in ["web-dev", "a", "cs101", "intro-to-2027"] {
            assert!(is_course_folder_name(ok), "{ok}");
        }
        for bad in [
            "", "-a", "a-", "a--b", "Web", "a/b", "..", "a.b", "a b", "a\\b", "café",
        ] {
            assert!(!is_course_folder_name(bad), "{bad}");
        }
    }

    #[test]
    fn copy_to_new_folder_copies_into_a_fresh_folder_and_never_over_one() {
        let dir = tempfile::tempdir().unwrap();
        let built = dir.path().join("course/html");
        fs::create_dir_all(built.join("unit-1")).unwrap();
        fs::write(built.join("index.html"), "<h1>Web</h1>").unwrap();
        fs::write(built.join("unit-1/index.html"), "<h1>Unit</h1>").unwrap();
        let parent = dir.path().join("Desktop");
        fs::create_dir(&parent).unwrap();
        let first = copy_to_new_folder(&built, &parent, "web-website").unwrap();
        assert_eq!(first, parent.join("web-website"));
        assert_eq!(
            fs::read_to_string(first.join("unit-1/index.html")).unwrap(),
            "<h1>Unit</h1>"
        );
        fs::write(first.join("index.html"), "mine").unwrap();
        let second = copy_to_new_folder(&built, &parent, "web-website").unwrap();
        assert_eq!(second, parent.join("web-website-2"));
        assert_eq!(
            fs::read_to_string(first.join("index.html")).unwrap(),
            "mine"
        );
        assert!(copy_to_new_folder(&built, &parent, "../escape").is_err());
        assert!(
            copy_to_new_folder(&dir.path().join("course/json"), &parent, "web-website").is_err()
        );
    }

    #[test]
    fn make_course_folder_creates_once_and_never_reuses_a_folder() {
        let dir = tempfile::tempdir().unwrap();
        let parent = dir.path().to_path_buf();
        let made = make_course_folder(&parent, "web-dev").unwrap();
        assert!(made.is_dir());
        fs::write(made.join("course.md"), "# Mine").unwrap();
        let again = make_course_folder(&parent, "web-dev").unwrap_err();
        assert!(again.ends_with("already exists"), "{again}");
        assert_eq!(
            fs::read_to_string(made.join("course.md")).unwrap(),
            "# Mine"
        );
        assert!(make_course_folder(&parent, "../escape").is_err());
        assert!(!parent.join("../escape").exists());
    }

    #[cfg(unix)]
    fn link(target: &Path, at: &Path) {
        std::os::unix::fs::symlink(target, at).unwrap();
    }

    #[cfg(windows)]
    fn link(target: &Path, at: &Path) {
        // Making a link on Windows can need Developer Mode; a machine without it has nothing to test here.
        let made = if target.is_dir() {
            std::os::windows::fs::symlink_dir(target, at)
        } else {
            std::os::windows::fs::symlink_file(target, at)
        };
        if made.is_err() {
            eprintln!("skipped: this Windows account can't make links");
        }
    }

    #[test]
    fn a_change_through_a_linked_folder_is_refused_and_the_folder_it_reaches_is_untouched() {
        let dir = tempfile::tempdir().unwrap();
        let outside = dir.path().join("my-material");
        fs::create_dir_all(&outside).unwrap();
        fs::write(outside.join("slides.pdf"), "%PDF original").unwrap();
        let course = dir.path().join("course");
        fs::create_dir_all(&course).unwrap();
        link(&outside, &course.join("topic-01"));
        if fs::symlink_metadata(course.join("topic-01")).is_err() {
            return;
        }
        let refused = resolve_for_change(&course, "topic-01/slides.pdf").unwrap_err();
        assert!(refused.contains("topic-01 is a link"), "{refused}");
        assert!(resolve_for_change(&course, "topic-01/deeper/x.md").is_err());
        // The link itself can go to the bin: only the link moves.
        let link_itself = resolve_for_change(&course, "topic-01").unwrap();
        move_path(
            &link_itself,
            &resolve_for_change(&course, ".tutors-bin/topic-01").unwrap(),
        )
        .unwrap();
        assert_eq!(
            fs::read_to_string(outside.join("slides.pdf")).unwrap(),
            "%PDF original"
        );
        assert!(resolve_for_change(&course, "topic-02/slides.pdf").is_ok());
    }

    #[test]
    fn a_write_over_a_linked_file_replaces_the_link_and_leaves_the_original() {
        let dir = tempfile::tempdir().unwrap();
        let original = dir.path().join("Documents/slides.pdf");
        fs::create_dir_all(original.parent().unwrap()).unwrap();
        fs::write(&original, "%PDF original").unwrap();
        let course = dir.path().join("course/topic-01/talk-01");
        fs::create_dir_all(&course).unwrap();
        link(&original, &course.join("slides.pdf"));
        if fs::symlink_metadata(course.join("slides.pdf")).is_err() {
            return;
        }
        write_copy(&course.join("slides.pdf"), b"%PDF new").unwrap();
        assert_eq!(fs::read_to_string(&original).unwrap(), "%PDF original");
        assert_eq!(
            fs::read_to_string(course.join("slides.pdf")).unwrap(),
            "%PDF new"
        );
        assert!(!fs::symlink_metadata(course.join("slides.pdf"))
            .unwrap()
            .file_type()
            .is_symlink());
        let names: Vec<_> = list_dir(&course)
            .unwrap()
            .into_iter()
            .map(|e| e.name)
            .collect();
        assert_eq!(
            names,
            vec!["slides.pdf"],
            "no temporary file is left behind"
        );
    }

    #[test]
    fn a_write_over_a_file_with_another_name_elsewhere_leaves_that_name_unchanged() {
        let dir = tempfile::tempdir().unwrap();
        let original = dir.path().join("Documents/notes.md");
        fs::create_dir_all(original.parent().unwrap()).unwrap();
        fs::write(&original, "# Mine").unwrap();
        let in_course = dir.path().join("course/notes.md");
        fs::create_dir_all(in_course.parent().unwrap()).unwrap();
        fs::hard_link(&original, &in_course).unwrap();
        write_copy(&in_course, b"# Studio's").unwrap();
        assert_eq!(fs::read_to_string(&original).unwrap(), "# Mine");
        assert_eq!(fs::read_to_string(&in_course).unwrap(), "# Studio's");
    }
}
