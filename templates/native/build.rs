//! Package a project's own PNG. Neither the component library nor the installed
//! application needs a resource compiler at runtime.
use image::{
    ExtendedColorType, ImageFormat,
    codecs::ico::{IcoEncoder, IcoFrame},
    imageops::FilterType,
};
use std::{env, fs, io, path::PathBuf, process::Command};

fn sdk_compiler() -> PathBuf {
    // Outside a Developer Command Prompt rc.exe may not be on PATH.
    let mut roots = Vec::new();
    if let Some(dir) = env::var_os("WindowsSdkDir") {
        roots.push(PathBuf::from(dir));
    }
    if let Some(dir) = env::var_os("ProgramFiles(x86)") {
        roots.push(PathBuf::from(dir).join("Windows Kits/10"));
    }
    for root in roots {
        let mut candidates: Vec<_> = fs::read_dir(root.join("bin"))
            .into_iter()
            .flatten()
            .flatten()
            .map(|v| v.path().join("x64/rc.exe"))
            .filter(|rc| rc.is_file())
            .collect();
        candidates.sort();
        if let Some(path) = candidates.pop() {
            return path;
        }
    }
    "rc.exe".into()
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let asset = if std::path::Path::new("public/app.png").exists() {
        "public/app.png"
    } else {
        // The template source in the Serein repository shares the default PNG.
        assert!(
            !std::path::Path::new("serein.lock").exists(),
            "Missing public/app.png"
        );
        "../common/public/app.png"
    };
    println!("cargo:rerun-if-changed={asset}");
    let icon = image::open(asset)?;
    assert!(
        icon.width() == icon.height() && (32..=2048).contains(&icon.width()),
        "Expected a square PNG (32–2048 px)"
    );
    icon.resize_exact(256, 256, FilterType::Lanczos3)
        .save_with_format(out.join("window.png"), ImageFormat::Png)?;
    if env::var("CARGO_CFG_TARGET_OS")? != "windows" {
        return Ok(());
    }
    let mut frames = Vec::new();
    for size in [16, 24, 32, 48, 64, 128, 256] {
        let rgba = icon
            .resize_exact(size, size, FilterType::Lanczos3)
            .into_rgba8();
        frames.push(IcoFrame::as_png(
            &rgba,
            size,
            size,
            ExtendedColorType::Rgba8,
        )?);
    }
    IcoEncoder::new(fs::File::create(out.join("app.ico"))?).encode_images(&frames)?;
    fs::write(out.join("app.rc"), b"1 ICON \"app.ico\"\r\n")?;
    let (mut cmd, resource) = if env::var("CARGO_CFG_TARGET_ENV")? == "msvc" {
        let mut rc = Command::new(sdk_compiler());
        rc.args(["/nologo", "/fo", "app.res", "app.rc"]);
        (rc, "app.res")
    } else {
        let mut rc = Command::new("windres");
        // Our fixed, single-line RC has no includes. Rust's GNU toolchain
        // can ship the linker without the full GCC preprocessor.
        rc.args([
            "--preprocessor=more.com",
            "app.rc",
            "-O",
            "coff",
            "-o",
            "app.o",
        ]);
        (rc, "app.o")
    };
    match cmd.current_dir(&out).status() {
        Ok(status) if status.success() => {
            println!("cargo:rustc-link-arg-bins={}", out.join(resource).display());
        }
        Err(e) if e.kind() == io::ErrorKind::NotFound => {
            println!(
                "cargo:warning=Window icon only. Install Windows SDK rc.exe (MSVC) or windres (GNU) to embed the EXE icon, then rebuild."
            );
        }
        Err(e) => return Err(e.into()),
        Ok(status) => return Err(format!("Windows resource compilation failed ({status})").into()),
    }
    Ok(())
}
