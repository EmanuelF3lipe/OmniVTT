//! Importação de cenas `.omniscene` v1 do Cartógrafo (contrato em docs/contracts/omniscene-v1.md).
//! `authorize` confere se quem importa é o Mestre; `build` valida o arquivo e monta a `Scene` (sem a url da
//! imagem, que a rota completa ao gravar o asset). A rota fina fica em main.rs (`import_omniscene`).

use crate::map::{clean_wall, MAX_WALLS};
use crate::world::{new_id, Cell, Role, Scene, World, MAX_MAP};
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

/// Mesa com logins: conta + senha de um Mestre. Sem logins: o computador anfitrião ou a senha de Mestre
/// (`--gm-password`), como no resto do servidor.
pub fn authorize(w: &World, gm_password: Option<&str>, h: &Hdr, loopback: bool) -> Result<(), Fail> {
    if !w.accounts.is_empty() {
        let u = w.verify_login(&h.account, &h.password).ok_or_else(|| fail(401, "Login ou senha do Mestre incorretos."))?;
        if u.role != Role::Gm {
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
    let x = v.as_f64().unwrap_or(0.0);
    if !x.is_finite() || x < 0.0 {
        return Err(fail(400, &format!("{what} precisa ser um número maior ou igual a zero.")));
    }
    Ok((x * 100.0).round() / 100.0)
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
    let s = &body["scene"];
    let w = (s["w"].as_u64().unwrap_or(20) as usize).clamp(4, MAX_MAP);
    let h = (s["h"].as_u64().unwrap_or(20) as usize).clamp(4, MAX_MAP);
    let cell = s["img"]["cell"].as_f64().unwrap_or(0.0);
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
            let cw = clean_wall(wl, w, h).map_err(|e| fail(400, &format!("Parede \"{}\": {e}", id.chars().take(24).collect::<String>())))?;
            walls.insert(new_id(), cw);
        }
    }
    let mut warnings = Vec::new();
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
        img: json!({ "url": "", "cell": (cell * 100.0).round() / 100.0, "x": ix, "y": iy }),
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

    const PNG: &[u8] = b"\x89PNG\r\n\x1a\n0000IHDRfake";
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

    #[test]
    fn webp_e_jpeg_pelos_bytes() {
        let mut b = body();
        b["image"] = json!({ "mime": "image/webp", "width": 10, "height": 10, "dataBase64": b64(b"RIFF\x10\0\0\0WEBPVP8 ") });
        assert_eq!(build(&b).unwrap().ext, "webp");
        b["image"] = json!({ "mime": "image/jpeg", "width": 10, "height": 10, "dataBase64": b64(b"\xFF\xD8\xFF\xE0abc") });
        assert_eq!(build(&b).unwrap().ext, "jpg");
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
    fn autorizacao_do_mestre() {
        let w = with_logins();
        assert!(authorize(&w, None, &hdr("m1", "segredo", ""), false).is_ok());
        assert_eq!(authorize(&w, None, &hdr("m1", "errada", ""), true).unwrap_err().0, 401);
        assert_eq!(authorize(&w, None, &hdr("j1", "abc", ""), true).unwrap_err().0, 403);
        let livre = World::new();
        assert!(authorize(&livre, None, &hdr("", "", ""), true).is_ok(), "anfitrião");
        assert_eq!(authorize(&livre, None, &hdr("", "", ""), false).unwrap_err().0, 403);
        assert_eq!(authorize(&livre, Some("chave"), &hdr("", "", "outra"), false).unwrap_err().0, 403);
        assert!(authorize(&livre, Some("chave"), &hdr("", "", "chave"), false).is_ok(), "senha de Mestre");
        assert_eq!(authorize(&livre, None, &hdr("", "", ""), false).unwrap_err().0, 403, "sem --gm-password nada fora do anfitrião");
    }
}
