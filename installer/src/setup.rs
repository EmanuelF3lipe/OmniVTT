//! Instalador do Omni VTT (por usuário, sem pedir administrador).
//!
//! Copia o programa para %LOCALAPPDATA%\Programs\OmniVTT, cria atalhos na Área de Trabalho e no
//! Menu Iniciar e registra o desinstalador em "Aplicativos instalados". O mesmo executável,
//! chamado com --uninstall, remove tudo.
//!
//! Opções para teste: --silent  --dir PASTA  --shortcuts-dir PASTA  --no-registry
#![windows_subsystem = "windows"]

use std::ffi::c_void;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;

const APP: &[u8] = include_bytes!("../../target/release/OmniVTT.exe");
const ICO: &[u8] = include_bytes!("../../branding/omni.ico");
const NAME: &str = "Omni VTT";
const REG_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\OmniVTT";
const NO_WINDOW: u32 = 0x0800_0000;

#[link(name = "user32", kind = "raw-dylib")]
extern "system" {
    fn MessageBoxW(hwnd: *mut c_void, text: *const u16, caption: *const u16, kind: u32) -> i32;
}
const MB_OK: u32 = 0x0;
const MB_YESNO: u32 = 0x4;
const MB_ERROR: u32 = 0x10;
const MB_QUESTION: u32 = 0x20;
const MB_INFO: u32 = 0x40;
const MB_DEFBUTTON2: u32 = 0x100;
const ID_YES: i32 = 6;

struct Opt {
    silent: bool,
    dir: PathBuf,
    shortcuts: Option<PathBuf>,
    registry: bool,
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn msg(o: &Opt, text: &str, kind: u32) -> bool {
    if o.silent {
        println!("{text}");
        return true; // em modo silencioso, toda pergunta vale "sim"
    }
    unsafe { MessageBoxW(std::ptr::null_mut(), wide(text).as_ptr(), wide(NAME).as_ptr(), kind) == ID_YES }
}

fn ps(script: &str) -> bool {
    Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script])
        .creation_flags(NO_WINDOW)
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

fn reg(args: &[&str]) {
    let _ = Command::new("reg").args(args).creation_flags(NO_WINDOW).status();
}

/// Texto seguro para aspas simples do PowerShell.
fn q(p: &Path) -> String {
    p.display().to_string().replace('\'', "''")
}

/// Pastas onde ficam os atalhos: (Área de Trabalho, Menu Iniciar) — ou a pasta de teste.
fn shortcut_script(o: &Opt, body: &str) -> String {
    match &o.shortcuts {
        Some(d) => format!("$desk='{0}'; $menu='{0}'; {body}", q(d)),
        None => format!("$desk=[Environment]::GetFolderPath('Desktop'); $menu=[Environment]::GetFolderPath('Programs'); {body}"),
    }
}

fn copy_dir(src: &Path, dst: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dst)?;
    for e in std::fs::read_dir(src)? {
        let e = e?;
        let to = dst.join(e.file_name());
        if e.file_type()?.is_dir() {
            copy_dir(&e.path(), &to)?;
        } else {
            std::fs::copy(e.path(), to)?;
        }
    }
    Ok(())
}

fn install(o: &Opt) -> Result<(), String> {
    if !msg(o, &format!("Instalar o {NAME} neste computador?\n\nPasta: {}\n\nSerão criados atalhos na Área de Trabalho e no Menu Iniciar. Não é preciso ser administrador.", o.dir.display()), MB_YESNO | MB_QUESTION) {
        return Ok(());
    }
    let exe = o.dir.join("OmniVTT.exe");
    let ico = o.dir.join("omni.ico");
    let unin = o.dir.join("Desinstalar.exe");
    std::fs::create_dir_all(&o.dir).map_err(|e| format!("Não consegui criar a pasta de instalação:\n{e}"))?;
    std::fs::write(&exe, APP).map_err(|e| format!("Não consegui gravar o programa (o {NAME} está aberto? Feche-o e tente de novo).\n\n{e}"))?;
    std::fs::write(&ico, ICO).map_err(|e| e.to_string())?;
    if let Ok(me) = std::env::current_exe() {
        if me != unin {
            let _ = std::fs::copy(&me, &unin);
        }
        // Mesas salvas ao lado do instalador (uso antigo, sem instalar): oferece levá-las junto.
        let old = me.parent().map(|d| d.join("data")).unwrap_or_default();
        let new = o.dir.join("data");
        if old.join("tables.json").exists() && !new.exists()
            && msg(o, &format!("Encontrei mesas salvas em:\n{}\n\nCopiar para a instalação, para continuar de onde parou?", old.display()), MB_YESNO | MB_QUESTION)
        {
            copy_dir(&old, &new).map_err(|e| format!("Não consegui copiar as mesas salvas:\n{e}"))?;
        }
    }

    let link = format!(
        "$w=New-Object -ComObject WScript.Shell; foreach($d in @($desk,$menu)){{ $s=$w.CreateShortcut((Join-Path $d '{NAME}.lnk')); $s.TargetPath='{}'; $s.WorkingDirectory='{}'; $s.IconLocation='{}'; $s.Description='{NAME} - mesa virtual'; $s.Save() }}",
        q(&exe), q(&o.dir), q(&ico)
    );
    if !ps(&shortcut_script(o, &link)) {
        msg(o, "O programa foi instalado, mas não consegui criar os atalhos.", MB_OK | MB_INFO);
    }
    if o.registry {
        let un = format!("\"{}\" --uninstall", unin.display());
        let size = ((APP.len() + ICO.len()) / 1024).to_string();
        for (k, t, v) in [
            ("DisplayName", "REG_SZ", NAME),
            ("DisplayVersion", "REG_SZ", env!("CARGO_PKG_VERSION")),
            ("Publisher", "REG_SZ", NAME),
            ("DisplayIcon", "REG_SZ", &ico.display().to_string()),
            ("InstallLocation", "REG_SZ", &o.dir.display().to_string()),
            ("UninstallString", "REG_SZ", &un),
            ("EstimatedSize", "REG_DWORD", &size),
            ("NoModify", "REG_DWORD", "1"),
            ("NoRepair", "REG_DWORD", "1"),
        ] {
            reg(&["add", REG_KEY, "/v", k, "/t", t, "/d", v, "/f"]);
        }
    }
    if msg(o, &format!("{NAME} instalado.\n\nAbrir agora?"), MB_YESNO | MB_INFO) && !o.silent {
        let _ = Command::new(&exe).current_dir(&o.dir).spawn();
    }
    Ok(())
}

fn uninstall(o: &Opt) -> Result<(), String> {
    if !msg(o, &format!("Remover o {NAME} deste computador?"), MB_YESNO | MB_QUESTION) {
        return Ok(());
    }
    let data = o.dir.join("data");
    // Padrão: manter as mesas. Em modo silencioso também se mantêm.
    let wipe = data.exists()
        && !o.silent
        && unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                wide(&format!("Apagar também as mesas salvas (cenas, fichas, logins)?\n\n{}\n\nEscolha \"Não\" para mantê-las.", data.display())).as_ptr(),
                wide(NAME).as_ptr(),
                MB_YESNO | MB_QUESTION | MB_DEFBUTTON2,
            ) == ID_YES
        };
    std::fs::remove_file(o.dir.join("OmniVTT.exe")).map_err(|e| format!("Não consegui remover o programa (o {NAME} está aberto? Feche-o e tente de novo).\n\n{e}"))?;
    let _ = std::fs::remove_file(o.dir.join("omni.ico"));
    if wipe {
        let _ = std::fs::remove_dir_all(&data);
    }
    ps(&shortcut_script(o, &format!("foreach($d in @($desk,$menu)){{ Remove-Item (Join-Path $d '{NAME}.lnk') -ErrorAction SilentlyContinue }}")));
    if o.registry {
        reg(&["delete", REG_KEY, "/f"]);
    }
    msg(o, &format!("{NAME} removido.{}", if data.exists() { format!("\n\nAs mesas salvas foram mantidas em:\n{}", data.display()) } else { String::new() }), MB_OK | MB_INFO);
    // Este executável não pode apagar a si mesmo enquanto roda: deixa um comando para depois de sair.
    // (rmdir sem /s só remove a pasta se ela estiver vazia — as mesas mantidas ficam.)
    let me = std::env::current_exe().unwrap_or_default();
    let _ = Command::new("cmd")
        .raw_arg(format!("/C ping 127.0.0.1 -n 3 >nul & del /q \"{}\" & rmdir \"{}\"", me.display(), o.dir.display()))
        .creation_flags(NO_WINDOW)
        .spawn();
    Ok(())
}

fn main() {
    let mut o = Opt {
        silent: false,
        dir: PathBuf::from(std::env::var("LOCALAPPDATA").unwrap_or_else(|_| ".".into())).join("Programs").join("OmniVTT"),
        shortcuts: None,
        registry: true,
    };
    let mut remove = false;
    let mut args = std::env::args().skip(1);
    while let Some(a) = args.next() {
        match a.as_str() {
            "--uninstall" => remove = true,
            "--silent" => o.silent = true,
            "--no-registry" => o.registry = false,
            "--dir" => o.dir = args.next().map(PathBuf::from).unwrap_or(o.dir),
            "--shortcuts-dir" => o.shortcuts = args.next().map(PathBuf::from),
            _ => {}
        }
    }
    // O desinstalador roda de dentro da pasta instalada: é ela que deve ser removida.
    if remove {
        if let Some(d) = std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf)) {
            if d.join("OmniVTT.exe").exists() || d.join("omni.ico").exists() {
                o.dir = d;
            }
        }
    }
    let r = if remove { uninstall(&o) } else { install(&o) };
    if let Err(e) = r {
        if o.silent {
            eprintln!("{e}");
            std::process::exit(1);
        }
        unsafe { MessageBoxW(std::ptr::null_mut(), wide(&e).as_ptr(), wide(NAME).as_ptr(), MB_OK | MB_ERROR) };
    }
}
