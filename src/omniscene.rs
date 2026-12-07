//! Importação de cenas `.omniscene` v1 do Cartógrafo (contrato em docs/contracts/omniscene-v1.md).
//! `authorize` confere se quem importa é o Mestre; `build` valida o arquivo e monta a `Scene` (sem a url da
//! imagem, que a rota completa ao gravar o asset). A rota fina fica em main.rs (`import_omniscene`).

use crate::map::{clean_wall, MAX_WALLS};
use crate::world::{hash_pw, new_id, Account, Cell, Role, Scene, MAX_MAP};
use base64::Engine;
use serde_json::{json, Value};
use std::collections::BTreeMap;

/// Cabeçalhos de autorização da requisição (`X-Omni-Account`, `X-Omni-Password`, `X-Omni-Gm-Password`).
pub struct Hdr {
    pub account: String,
    pub password: String,
    pub gm_password: String,
}

pub struct Built {
    pub scene: Scene,
    pub bytes: Vec<u8>,
    pub ext: &'static str,
    pub warnings: Vec<String>,
}

type Fail = (u16, String);
fn fail(code: u16, msg: &str) -> Fail {
    (code, msg.to_string())
}

/// Texto de um cabeçalho. Com `enc` (cabeçalho `X-Omni-Enc: uri`), desfaz o percent-encoding — o navegador só
/// manda ASCII em cabeçalhos, então senhas com acento chegam codificadas. Sem `enc`, aceita os bytes como UTF-8.
pub fn header_text(raw: &[u8], enc: bool) -> String {
    if !enc {
        return String::from_utf8_lossy(raw).into_owned();
    }
    let hex = |c: u8| (c as char).to_digit(16).map(|d| d as u8);
    let mut out = Vec::with_capacity(raw.len());
    let mut i = 0;
    while i < raw.len() {
        if raw[i] == b'%' && i + 2 < raw.len() {
            if let (Some(a), Some(b)) = (hex(raw[i + 1]), hex(raw[i + 2])) {
                out.push(a * 16 + b);
                i += 3;
                continue;
            }
        }
        out.push(raw[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Mesa com logins: conta + senha de um Mestre. Sem logins: o computador anfitrião ou a senha de Mestre
/// (`--gm-password`), como no resto do servidor. Recebe uma cópia das contas: o hash da senha (20 mil rodadas)
/// roda fora da trava do mundo.
pub fn authorize(accounts: &[Account], gm_password: Option<&str>, h: &Hdr, loopback: bool) -> Result<(), Fail> {
    if !accounts.is_empty() {
        let a = accounts.iter().find(|a| a.id == h.account).filter(|a| hash_pw(&a.salt, &h.password) == a.hash);
        let a = a.ok_or_else(|| fail(401, "Login ou senha do Mestre incorretos."))?;
        if a.role != Role::Gm {
            return Err(fail(403, "Apenas o Mestre pode importar cenas."));
        }
        return Ok(());
    }
    if loopback || gm_password.map(|p| !p.is_empty() && p == h.gm_password).unwrap_or(false) {
        Ok(())
    } else {
        Err(fail(403, "Apenas o computador anfitrião (ou a senha de Mestre) pode importar cenas."))
    }
}

fn finite_nonneg(v: &Value, what: &str) -> Result<f64, Fail> {
    let x = if v.is_null() { 0.0 } else { v.as_f64().ok_or_else(|| fail(400, &format!("{what} precisa ser um número maior ou igual a zero.")))? };
    if !x.is_finite() || x < 0.0 {
        return Err(fail(400, &format!("{what} precisa ser um número maior ou igual a zero.")));
    }
    Ok((x * 100.0).round() / 100.0)
}

/// Largura e altura reais, lidas do cabeçalho da imagem (PNG IHDR, WebP VP8/VP8L/VP8X, JPEG SOFn).
pub fn image_size(b: &[u8], ext: &str) -> Option<(u32, u32)> {
    let be16 = |i: usize| b.get(i..i + 2).map(|x| u16::from_be_bytes([x[0], x[1]]) as u32);
    let le16 = |i: usize| b.get(i..i + 2).map(|x| u16::from_le_bytes([x[0], x[1]]) as u32);
    let le24 = |i: usize| b.get(i..i + 3).map(|x| x[0] as u32 | (x[1] as u32) << 8 | (x[2] as u32) << 16);
    match ext {
        "png" => {
            if b.get(12..16)? != b"IHDR" {
                return None;
            }
            let w = u32::from_be_bytes(b.get(16..20)?.try_into().ok()?);
            let h = u32::from_be_bytes(b.get(20..24)?.try_into().ok()?);
            Some((w, h))
        }
        "webp" => match b.get(12..16)? {
            b"VP8X" => Some((le24(24)? + 1, le24(27)? + 1)),
            b"VP8L" => {
                if *b.get(20)? != 0x2f {
                    return None;
                }
                let v = u32::from_le_bytes(b.get(21..25)?.try_into().ok()?);
                Some(((v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1))
            }
            b"VP8 " => {
                if b.get(23..26)? != [0x9d, 0x01, 0x2a] {
                    return None;
                }
                Some((le16(26)? & 0x3fff, le16(28)? & 0x3fff))
            }
            _ => None,
        },
        _ => {
            // JPEG: percorre os marcadores até um SOFn (C0..CF, menos C4 DHT, C8 JPG e CC DAC)
            let mut i = 2;
            loop {
                if *b.get(i)? != 0xFF {
                    return None;
                }
                let m = *b.get(i + 1)?;
                if m == 0xFF {
                    i += 1;
                    continue;
                }
                if (0xC0..=0xCF).contains(&m) && ![0xC4, 0xC8, 0xCC].contains(&m) {
                    return Some((be16(i + 7)?, be16(i + 5)?));
                }
                if m == 0xD8 || m == 0x01 || (0xD0..=0xD7).contains(&m) {
                    i += 2;
                    continue;
                }
                if m == 0xD9 || m == 0xDA {
                    return None;
                }
                i += 2 + be16(i + 2)? as usize;
            }
        }
    }
}

/// Valida o `.omniscene` e monta a cena (paredes com ids novos, pelas regras de `clean_wall`).
pub fn build(body: &Value) -> Result<Built, Fail> {
    if body["format"] != "omniscene" || body["version"] != 1 {
        return Err(fail(400, "Arquivo .omniscene inválido ou versão não suportada."));
    }
    let im = &body["image"];
    let ext = match im["mime"].as_str().unwrap_or("") {
        "image/webp" => "webp",
        "image/png" => "png",
        "image/jpeg" => "jpg",
        _ => return Err(fail(415, "Use imagem WebP, PNG ou JPEG.")),
    };
    let (iw, ih) = (im["width"].as_u64().unwrap_or(0), im["height"].as_u64().unwrap_or(0));
    if !(1..=8192).contains(&iw) || !(1..=8192).contains(&ih) {
        return Err(fail(400, "Tamanho da imagem inválido (de 1 a 8192 px)."));
    }
    let b64 = im["dataBase64"].as_str().ok_or_else(|| fail(400, "Imagem base64 ausente."))?;
    let bytes = base64::engine::general_purpose::STANDARD.decode(b64.trim()).map_err(|_| fail(400, "Base64 da imagem inválido."))?;
    let magic = match ext {
        "png" => bytes.starts_with(b"\x89PNG\r\n\x1a\n"),
        "jpg" => bytes.starts_with(b"\xFF\xD8\xFF"),
        _ => bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP",
    };
    if !magic {
        return Err(fail(400, "Os bytes da imagem não correspondem ao tipo informado."));
    }
    // o tamanho declarado não basta: o que conta é o que está nos bytes
    match image_size(&bytes, ext) {
        Some((rw, rh)) if (1..=8192).contains(&rw) && (1..=8192).contains(&rh) => {}
        Some(_) => return Err(fail(400, "Tamanho da imagem inválido (de 1 a 8192 px).")),
        None => return Err(fail(400, "Não foi possível ler o tamanho da imagem (arquivo corrompido?).")),
    }
    let s = &body["scene"];
    let mut warnings = Vec::new();
    let (rw, rh) = (s["w"].as_u64().unwrap_or(20) as usize, s["h"].as_u64().unwrap_or(20) as usize);
    let (w, h) = (rw.clamp(4, MAX_MAP), rh.clamp(4, MAX_MAP));
    if (w, h) != (rw, rh) {
        warnings.push(format!("Tamanho ajustado de {rw}×{rh} para {w}×{h} quadrados (de 4 a {MAX_MAP})."));
    }
    let cell = (s["img"]["cell"].as_f64().unwrap_or(0.0) * 100.0).round() / 100.0;
    if !cell.is_finite() || cell <= 0.0 {
        return Err(fail(400, "A grade (img.cell) precisa ser maior que zero."));
    }
    let (ix, iy) = (finite_nonneg(&s["img"]["x"], "img.x")?, finite_nonneg(&s["img"]["y"], "img.y")?);
    let mut walls = BTreeMap::new();
    if let Some(obj) = s["walls"].as_object() {
        if obj.len() > MAX_WALLS {
            return Err(fail(400, &format!("Limite de {MAX_WALLS} paredes excedido.")));
        }
        for (id, wl) in obj {
            let cw = clean_wall(wl, w, h).map_err(|e| {
                let extra = if (w, h) != (rw, rh) { format!(" (o mapa foi limitado a {w}×{h})") } else { String::new() };
                fail(400, &format!("Parede \"{}\": {e}{extra}", id.chars().take(24).collect::<String>()))
            })?;
            walls.insert(new_id(), cw);
        }
    }
    let mut small_obj = |k: &str| -> Value {
        let v = &s[k];
        if v.is_object() && v.to_string().len() <= 1000 {
            v.clone()
        } else {
            if !v.is_null() {
                warnings.push(format!("{k} ignorado (formato inválido)"));
            }
            Value::Null
        }
    };
    let (vision, weather) = (small_obj("vision"), small_obj("weather"));
    let name: String = s["name"].as_str().unwrap_or("").trim().chars().take(80).collect();
    let scene = Scene {
        id: new_id(),
        name: if name.is_empty() { "Nova cena".into() } else { name },
        w,
        h,
        cells: vec![Cell(0, 0, 0); w * h],
        tokens: BTreeMap::new(),
        bg: String::new(),
        templates: BTreeMap::new(),
        view: if s["view"] == "iso" { "iso".into() } else { "2d".into() },
        img: json!({ "url": "", "cell": cell, "x": ix, "y": iy }),
        fog: String::new(),
        vision,
        weather,
        walls,
        triggers: BTreeMap::new(),
        walls_vis: s["walls_vis"].as_bool().unwrap_or(false),
    };
    Ok(Built { scene, bytes, ext, warnings })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::world::{hash_pw, Account, Role, World};
    use base64::Engine;
    use serde_json::json;

    // cabeçalho PNG de verdade (assinatura + IHDR 2100×1400): o tamanho real é lido dos bytes
    const PNG: &[u8] = b"\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR\0\0\x08\x34\0\0\x05\x78\x08\x02\0\0\0";
    fn png_of(w: u32, h: u32) -> Vec<u8> {
        let mut v = PNG.to_vec();
        v[16..20].copy_from_slice(&w.to_be_bytes());
        v[20..24].copy_from_slice(&h.to_be_bytes());
        v
    }
    fn b64(b: &[u8]) -> String {
        base64::engine::general_purpose::STANDARD.encode(b)
    }
    fn body() -> Value {
        json!({
            "format": "omniscene", "version": 1, "source": "cartografo",
            "image": { "mime": "image/png", "width": 2100, "height": 1400, "dataBase64": b64(PNG) },
            "scene": {
                "name": "Taverna do Javali", "w": 30, "h": 20, "view": "2d",
                "img": { "cell": 70, "x": 0, "y": 0 }, "walls_vis": false,
                "vision": { "on": true, "dark": 0.45, "wall": 1, "range": 12 },
                "weather": { "k": "rain", "i": 0.3 },
                "walls": {
                    "w1": { "x1": 4, "y1": 3, "x2": 12, "y2": 3, "k": "wall" },
                    "w2": { "x1": 12, "y1": 3, "x2": 13, "y2": 3, "k": "door", "door": "door", "ds": "closed" },
                    "w3": { "x1": 13, "y1": 3, "x2": 18, "y2": 3, "k": "secret", "door": "secret", "ds": "closed" },
                    "w4": { "x1": 4, "y1": 3, "x2": 4, "y2": 8, "k": "window" },
                    "w5": { "x1": 20, "y1": 0, "x2": 20, "y2": 5, "k": "invisible" }
                }
            }
        })
    }
    fn code(r: Result<Built, (u16, String)>) -> u16 {
        r.err().map(|e| e.0).unwrap_or(200)
    }

    #[test]
    fn importacao_valida_monta_a_cena() {
        let b = build(&body()).unwrap();
        assert_eq!(b.ext, "png");
        assert_eq!(b.bytes, PNG);
        let sc = &b.scene;
        assert_eq!((sc.name.as_str(), sc.w, sc.h, sc.view.as_str()), ("Taverna do Javali", 30, 20, "2d"));
        assert_eq!(sc.cells.len(), 600);
        assert_eq!((sc.img["cell"].as_f64(), sc.img["x"].as_f64(), sc.img["y"].as_f64()), (Some(70.0), Some(0.0), Some(0.0)));
        assert_eq!(sc.walls.len(), 5);
        assert!(sc.walls.keys().all(|k| !k.starts_with('w')), "ids de parede novos");
        assert_eq!(sc.vision["dark"], 0.45);
        assert_eq!(sc.weather["k"], "rain");
        assert!(!sc.walls_vis);
    }

    #[test]
    fn jogador_nao_ve_porta_secreta_nem_parede_invisivel() {
        let mut w = World::new();
        let (gm, pl) = w.insert_imported_scene(build(&body()).unwrap().scene);
        let kinds = |v: &Value| -> Vec<String> { v["walls"].as_object().unwrap().values().map(|x| format!("{}/{}", x["k"].as_str().unwrap(), x["door"].as_str().unwrap())).collect() };
        let g = kinds(&gm);
        assert!(g.contains(&"secret/secret".to_string()) && g.contains(&"invisible/none".to_string()));
        let p = kinds(&pl);
        assert_eq!(p.len(), 4, "a invisível some para o jogador");
        assert!(!p.iter().any(|k| k.contains("secret")), "porta secreta vira parede comum");
        assert!(w.scenes.contains_key(gm["id"].as_str().unwrap()));
    }

    #[test]
    fn rejeita_arquivos_invalidos() {
        let mut b = body();
        b["format"] = json!("outra");
        assert_eq!(code(build(&b)), 400);
        let mut b = body();
        b["version"] = json!(2);
        assert_eq!(code(build(&b)), 400);
        let mut b = body();
        b["image"]["dataBase64"] = json!("!!não é base64!!");
        assert_eq!(code(build(&b)), 400);
        let mut b = body();
        b["image"]["mime"] = json!("image/webp"); // bytes são de PNG
        assert_eq!(code(build(&b)), 400);
        let mut b = body();
        b["image"]["mime"] = json!("image/gif");
        assert_eq!(code(build(&b)), 415);
        let mut b = body();
        b["image"]["width"] = json!(9000);
        assert_eq!(code(build(&b)), 400);
        let mut b = body();
        b["scene"]["walls"]["w1"]["x2"] = json!(31); // fora de 0..=w
        assert_eq!(code(build(&b)), 400);
        let mut b = body();
        b["scene"]["walls"]["w1"]["x2"] = json!(4.05); // menor que 0,1 quadrado
        assert_eq!(code(build(&b)), 400);
        let mut b = body();
        b["scene"]["walls"] = json!((0..1501).map(|i| (format!("p{i}"), json!({ "x1": 0, "y1": 0, "x2": 1, "y2": 0 }))).collect::<serde_json::Map<String, Value>>());
        assert_eq!(code(build(&b)), 400);
        let mut b = body();
        b["scene"]["img"]["cell"] = json!(0);
        assert_eq!(code(build(&b)), 400);
    }

    // WebP com pedaço VP8X (tela 2100×1400) e JPEG com APP0 + SOF0 (1400 de altura, 2100 de largura)
    const WEBP: &[u8] = b"RIFF\x20\0\0\0WEBPVP8X\x0a\0\0\0\0\0\0\0\x33\x08\0\x77\x05\0";
    const JPEG: &[u8] = b"\xFF\xD8\xFF\xE0\0\x04ab\xFF\xC0\0\x11\x08\x05\x78\x08\x34\x03";

    #[test]
    fn webp_e_jpeg_pelos_bytes() {
        let mut b = body();
        b["image"] = json!({ "mime": "image/webp", "width": 10, "height": 10, "dataBase64": b64(WEBP) });
        assert_eq!(build(&b).unwrap().ext, "webp");
        b["image"] = json!({ "mime": "image/jpeg", "width": 10, "height": 10, "dataBase64": b64(JPEG) });
        assert_eq!(build(&b).unwrap().ext, "jpg");
    }

    #[test]
    fn tamanho_real_lido_dos_bytes() {
        assert_eq!(image_size(PNG, "png"), Some((2100, 1400)));
        assert_eq!(image_size(WEBP, "webp"), Some((2100, 1400)));
        assert_eq!(image_size(JPEG, "jpg"), Some((2100, 1400)));
        // VP8L: assinatura 0x2f + 14 bits de largura-1 e 14 de altura-1
        let bits: u32 = 99 | (49 << 14);
        let mut l = b"RIFF\0\0\0\0WEBPVP8L\0\0\0\0\x2f".to_vec();
        l.extend_from_slice(&bits.to_le_bytes());
        assert_eq!(image_size(&l, "webp"), Some((100, 50)));
        // VP8 (com perdas): marca 9d 01 2a e 14 bits de cada lado
        let mut k = b"RIFF\0\0\0\0WEBPVP8 \0\0\0\0\0\0\0\x9d\x01\x2a".to_vec();
        k.extend_from_slice(&640u16.to_le_bytes());
        k.extend_from_slice(&480u16.to_le_bytes());
        assert_eq!(image_size(&k, "webp"), Some((640, 480)));
        assert_eq!(image_size(b"\x89PNG\r\n\x1a\ncurto", "png"), None);
        // arquivo declara 100×100, mas o PNG tem 30000×30000: recusa
        let mut b = body();
        b["image"] = json!({ "mime": "image/png", "width": 100, "height": 100, "dataBase64": b64(&png_of(30000, 30000)) });
        assert_eq!(code(build(&b)), 400);
        // cabeçalho ilegível também
        b["image"]["dataBase64"] = json!(b64(b"\x89PNG\r\n\x1a\nxx"));
        assert_eq!(code(build(&b)), 400);
    }

    #[test]
    fn grade_e_tamanho_validados() {
        let mut b = body();
        b["scene"]["img"]["cell"] = json!(0.004); // arredonda para 0 = "esticar": recusa
        assert_eq!(code(build(&b)), 400);
        let mut b = body();
        b["scene"]["img"]["x"] = json!("10");
        assert_eq!(code(build(&b)), 400);
        let mut b = body();
        b["scene"]["img"]["y"] = Value::Null; // ausente = 0
        assert_eq!(build(&b).unwrap().scene.img["y"].as_f64(), Some(0.0));
        let mut b = body();
        b["scene"]["w"] = json!(150);
        let r = build(&b).unwrap();
        assert_eq!(r.scene.w, 100);
        assert!(r.warnings.iter().any(|w| w.contains("100")), "avisa do ajuste: {:?}", r.warnings);
    }

    #[test]
    fn cabecalho_com_acentos() {
        assert_eq!(header_text(b"a%C3%A7%C3%A3o", true), "ação");
        assert_eq!(header_text(b"50%25+x", true), "50%+x");
        assert_eq!(header_text(b"%zz%4", true), "%zz%4");
        assert_eq!(header_text("ação".as_bytes(), false), "ação");
        assert_eq!(header_text(b"simples", false), "simples");
    }

    fn with_logins() -> World {
        let mut w = World::new();
        for (id, role, pw) in [("m1", Role::Gm, "segredo"), ("j1", Role::Player, "abc")] {
            w.accounts.push(Account { id: id.into(), name: id.into(), role, color: String::new(), salt: "s".into(), hash: hash_pw("s", pw) });
        }
        w
    }
    fn hdr(a: &str, p: &str, g: &str) -> Hdr {
        Hdr { account: a.into(), password: p.into(), gm_password: g.into() }
    }

    #[test]
    fn senha_com_acento_autoriza() {
        let mut w = World::new();
        w.accounts.push(Account { id: "m".into(), name: "m".into(), role: Role::Gm, color: String::new(), salt: "s".into(), hash: hash_pw("s", "ação") });
        let h = Hdr { account: "m".into(), password: header_text(b"a%C3%A7%C3%A3o", true), gm_password: String::new() };
        assert!(authorize(&w.accounts, None, &h, false).is_ok());
    }

    #[test]
    fn autorizacao_do_mestre() {
        let w = with_logins();
        let w = &w.accounts;
        assert!(authorize(w, None, &hdr("m1", "segredo", ""), false).is_ok());
        assert_eq!(authorize(w, None, &hdr("m1", "errada", ""), true).unwrap_err().0, 401);
        assert_eq!(authorize(w, None, &hdr("j1", "abc", ""), true).unwrap_err().0, 403);
        let livre = World::new();
        assert!(authorize(&livre.accounts, None, &hdr("", "", ""), true).is_ok(), "anfitrião");
        assert_eq!(authorize(&livre.accounts, None, &hdr("", "", ""), false).unwrap_err().0, 403);
        assert_eq!(authorize(&livre.accounts, Some("chave"), &hdr("", "", "outra"), false).unwrap_err().0, 403);
        assert!(authorize(&livre.accounts, Some("chave"), &hdr("", "", "chave"), false).is_ok(), "senha de Mestre");
        assert_eq!(authorize(&livre.accounts, None, &hdr("", "", ""), false).unwrap_err().0, 403, "sem --gm-password nada fora do anfitrião");
    }
}
