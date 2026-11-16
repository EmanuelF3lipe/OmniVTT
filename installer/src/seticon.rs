//! Grava um arquivo .ico como ícone de um executável do Windows (recursos RT_ICON + RT_GROUP_ICON).
//! Uso: seticon <arquivo.exe> <arquivo.ico>

use std::ffi::c_void;

#[link(name = "kernel32", kind = "raw-dylib")]
extern "system" {
    fn BeginUpdateResourceW(file: *const u16, delete_existing: i32) -> *mut c_void;
    fn UpdateResourceW(h: *mut c_void, kind: *const u16, name: *const u16, lang: u16, data: *const c_void, len: u32) -> i32;
    fn EndUpdateResourceW(h: *mut c_void, discard: i32) -> i32;
}

const RT_ICON: usize = 3;
const RT_GROUP_ICON: usize = 14;
const LANG: u16 = 0x0409;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.len() != 3 {
        eprintln!("Uso: seticon <arquivo.exe> <arquivo.ico>");
        std::process::exit(2);
    }
    let ico = std::fs::read(&args[2]).expect("não consegui ler o .ico");
    let count = u16::from_le_bytes([ico[4], ico[5]]) as usize;
    let wide: Vec<u16> = args[1].encode_utf16().chain(std::iter::once(0)).collect();

    unsafe {
        let h = BeginUpdateResourceW(wide.as_ptr(), 0);
        if h.is_null() {
            eprintln!("Não consegui abrir {} para gravar o ícone", args[1]);
            std::process::exit(1);
        }
        // Cabeçalho do grupo: igual ao do .ico, mas cada entrada aponta para o id do recurso em vez do deslocamento.
        let mut group = Vec::with_capacity(6 + 14 * count);
        group.extend_from_slice(&ico[0..6]);
        let mut ok = true;
        for i in 0..count {
            let e = &ico[6 + 16 * i..6 + 16 * (i + 1)];
            let size = u32::from_le_bytes([e[8], e[9], e[10], e[11]]) as usize;
            let off = u32::from_le_bytes([e[12], e[13], e[14], e[15]]) as usize;
            let data = &ico[off..off + size];
            ok &= UpdateResourceW(h, RT_ICON as *const u16, (i + 1) as *const u16, LANG, data.as_ptr() as *const c_void, size as u32) != 0;
            group.extend_from_slice(&e[0..12]);
            group.extend_from_slice(&((i + 1) as u16).to_le_bytes());
        }
        ok &= UpdateResourceW(h, RT_GROUP_ICON as *const u16, 1 as *const u16, LANG, group.as_ptr() as *const c_void, group.len() as u32) != 0;
        if EndUpdateResourceW(h, if ok { 0 } else { 1 }) == 0 || !ok {
            eprintln!("Falha ao gravar o ícone em {}", args[1]);
            std::process::exit(1);
        }
    }
    println!("ícone gravado em {} ({count} tamanhos)", args[1]);
}
