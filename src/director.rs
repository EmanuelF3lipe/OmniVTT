//! Modo Diretor (2.1): sequências cinematográficas que o Mestre monta e dispara.
//!
//! `World.director = { seqs: { id: {id, name, steps} }, run: null | Run }`.
//! Cada passo tem `at` (ms desde o início) e `k` (tipo), de um catálogo fechado — nada de código do usuário.
//! - Passos de **estado** (música, clima, escuridão, cena, pausa) são aplicados pelo próprio servidor na hora
//!   certa, pelas mesmas ops que o Mestre usa (`apply`): ficam gravados e chegam a quem reconectar.
//! - Passos de **apresentação** (título, som, clarão, tremor, tela preta, mostrar) não mudam o estado: o servidor
//!   manda cada um um pouco antes (`LEAD`) com a hora absoluta (`dstep {run, i, at, step}`) e cada cliente toca no
//!   mesmo instante, respeitando as preferências dele. Quem reconecta no meio não recebe o que já passou.
//! O `director_tick` roda a cada ~50 ms (laço em `main.rs`). Parar = apagar o `run`.

use crate::world::{new_id, now_ms, Aud, Out, Role, User, World};
use serde_json::{json, Value};

pub const MAX_STEPS: usize = 40;
pub const MAX_SEQS: usize = 60;
pub const MAX_LEN_MS: u64 = 300_000;
/// Antecedência com que um passo de apresentação é enviado (absorve a latência da rede).
pub const LEAD_MS: u64 = 350;
/// Folga entre o "Executar" e o primeiro passo.
pub const START_DELAY_MS: u64 = 400;

const SHOW_KINDS: [&str; 6] = ["title", "sfx", "flash", "shake", "black", "show"];
const BUILTIN_SFX: [&str; 6] = ["thunder", "boom", "gong", "alarm", "whoosh", "heart"];
const WEATHER_KINDS: [&str; 9] = ["", "rain", "storm", "snow", "fog", "neon", "ash", "leaves", "sand"];

fn tr(v: &Value, n: usize) -> String {
    v.as_str().unwrap_or("").chars().take(n).collect()
}
fn num(v: &Value, lo: f64, hi: f64, def: f64) -> f64 {
    v.as_f64().unwrap_or(def).clamp(lo, hi)
}
fn ms(v: &Value, def: u64) -> u64 {
    v.as_f64().map(|x| x.max(0.0) as u64).unwrap_or(def).clamp(200, 15_000)
}
fn asset(v: &Value) -> Result<String, String> {
    let u = tr(v, 200);
    if u.is_empty() || u.starts_with("/assets/") { Ok(u) } else { Err("arquivo inválido".into()) }
}
fn is_color(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s[1..].chars().all(|c| c.is_ascii_hexdigit())
}

/// Valida e normaliza um passo (só as chaves conhecidas de cada tipo).
pub fn clean_step(st: &Value) -> Result<Value, String> {
    let at = st["at"].as_f64().ok_or("sem tempo")?;
    if !(0.0..=MAX_LEN_MS as f64).contains(&at) {
        return Err("tempo fora de 0 a 5 minutos".into());
    }
    let at = at as u64;
    let k = st["k"].as_str().unwrap_or("");
    let out = match k {
        "music" => {
            let op = st["op"].as_str().unwrap_or("play");
            if !["play", "stop", "vol"].contains(&op) {
                return Err("ação de música inválida".into());
            }
            let mut o = json!({ "op": op, "track": tr(&st["track"], 16) });
            if op == "vol" || st["vol"].is_number() {
                o["vol"] = json!(num(&st["vol"], 0.0, 1.0, 1.0));
            }
            o
        }
        "weather" => {
            let wk = st["wk"].as_str().unwrap_or("");
            if !WEATHER_KINDS.contains(&wk) {
                return Err("clima inválido".into());
            }
            json!({ "wk": wk, "i": num(&st["i"], 0.1, 1.0, 0.6) })
        }
        "dark" => json!({ "v": num(&st["v"], 0.0, 1.0, 0.65) }),
        "scene" => json!({ "id": tr(&st["id"], 40) }),
        "pause" => json!({ "on": st["on"].as_bool().unwrap_or(true) }),
        "title" => {
            let text = tr(&st["text"], 80);
            if text.trim().is_empty() {
                return Err("título vazio".into());
            }
            json!({ "text": text, "sub": tr(&st["sub"], 40), "ms": ms(&st["ms"], 3000) })
        }
        "sfx" => {
            let url = asset(&st["url"])?;
            let snd = st["snd"].as_str().unwrap_or("");
            if url.is_empty() && !BUILTIN_SFX.contains(&snd) {
                return Err("escolha um som".into());
            }
            json!({ "url": url, "snd": if url.is_empty() { snd } else { "" }, "name": tr(&st["name"], 60), "vol": num(&st["vol"], 0.0, 1.0, 0.8) })
        }
        "flash" => {
            let c = st["color"].as_str().unwrap_or("#ffffff");
            json!({ "color": if is_color(c) { c } else { "#ffffff" }, "ms": ms(&st["ms"], 600) })
        }
        "shake" => json!({ "i": num(&st["i"], 0.1, 1.0, 0.6), "ms": ms(&st["ms"], 700) }),
        "black" => json!({ "ms": ms(&st["ms"], 2000) }),
        "show" => {
            let img = asset(&st["img"])?;
            let (title, text) = (tr(&st["title"], 120), tr(&st["text"], 2000));
            if img.is_empty() && title.trim().is_empty() && text.trim().is_empty() {
                return Err("nada para mostrar".into());
            }
            json!({ "title": title, "img": img, "text": text })
        }
        _ => return Err(format!("tipo \"{}\" desconhecido", tr(&st["k"], 20))),
    };
    let mut o = out;
    o["at"] = json!(at);
    o["k"] = json!(k);
    Ok(o)
}

/// Valida uma sequência inteira; os passos saem ordenados pelo tempo.
pub fn clean_seq(v: &Value) -> Result<Value, String> {
    let id = v["id"].as_str().filter(|s| (4..=16).contains(&s.len()) && s.chars().all(|c| c.is_ascii_alphanumeric())).map(String::from).unwrap_or_else(new_id);
    let name = tr(&v["name"], 60);
    let steps = v["steps"].as_array().ok_or("Sequência sem passos")?;
    if steps.len() > MAX_STEPS {
        return Err(format!("No máximo {MAX_STEPS} passos"));
    }
    let mut out = Vec::with_capacity(steps.len());
    for (i, st) in steps.iter().enumerate() {
        out.push(clean_step(st).map_err(|e| format!("Passo {}: {e}", i + 1))?);
    }
    out.sort_by_key(|s| s["at"].as_u64().unwrap_or(0));
    Ok(json!({ "id": id, "name": if name.trim().is_empty() { "Sequência".into() } else { name }, "steps": out }))
}

fn step_len(s: &Value) -> u64 {
    s["at"].as_u64().unwrap_or(0) + if SHOW_KINDS.contains(&s["k"].as_str().unwrap_or("")) { s["ms"].as_u64().unwrap_or(1500) } else { 0 }
}

/// O que os jogadores (e todos) sabem da execução: sem os passos futuros.
pub fn public_run(run: &Value) -> Value {
    if run.is_object() {
        json!({ "id": run["id"], "seq": run["seq"], "name": run["name"], "start": run["start"], "end": run["end"] })
    } else {
        Value::Null
    }
}

pub fn director_user() -> User {
    User { id: "diretor".into(), name: "Diretor".into(), color: "#ffd23a".into(), role: Role::Gm }
}

impl World {
    /// Garante o formato `{seqs: {}, run}` (mundos antigos não têm o campo).
    pub fn director_sanitize(&mut self) {
        if !self.director.is_object() {
            self.director = json!({});
        }
        if !self.director["seqs"].is_object() {
            self.director["seqs"] = json!({});
        }
        if !self.director["run"].is_object() {
            self.director["run"] = Value::Null;
        }
    }

    pub fn director_op(&mut self, u: &User, m: &Value) -> Result<Vec<Out>, String> {
        if u.role != Role::Gm {
            return Err("Apenas o Mestre pode usar o Modo Diretor".into());
        }
        self.director_sanitize();
        match m["t"].as_str().unwrap_or("") {
            "director.save" => {
                let seq = clean_seq(&m["seq"])?;
                let id = seq["id"].as_str().unwrap_or("").to_string();
                let seqs = self.director["seqs"].as_object_mut().ok_or("Diretor inválido")?;
                if !seqs.contains_key(&id) && seqs.len() >= MAX_SEQS {
                    return Err(format!("No máximo {MAX_SEQS} sequências"));
                }
                seqs.insert(id.clone(), seq);
                Ok(vec![Out(Aud::Gm, json!({ "t": "director", "seqs": self.director["seqs"], "saved": id }))])
            }
            "director.delete" => {
                let id = m["id"].as_str().unwrap_or("");
                self.director["seqs"].as_object_mut().ok_or("Diretor inválido")?.remove(id).ok_or("Sequência não encontrada")?;
                Ok(vec![Out(Aud::Gm, json!({ "t": "director", "seqs": self.director["seqs"] }))])
            }
            "director.run" => {
                let id = m["id"].as_str().unwrap_or("");
                let seq = self.director["seqs"].get(id).cloned().ok_or("Sequência não encontrada")?;
                let steps = seq["steps"].as_array().cloned().unwrap_or_default();
                if steps.is_empty() {
                    return Err("A sequência não tem passos".into());
                }
                let start = now_ms() + START_DELAY_MS;
                let end = start + steps.iter().map(step_len).max().unwrap_or(0) + 300;
                let run = json!({ "id": new_id(), "seq": id, "name": seq["name"], "start": start, "end": end, "steps": steps, "sent": 0u64 });
                self.director["run"] = run;
                Ok(vec![Out(Aud::All, json!({ "t": "director", "run": public_run(&self.director["run"]) }))])
            }
            "director.stop" => {
                let was = self.director["run"].is_object();
                self.director["run"] = Value::Null;
                Ok(if was { vec![Out(Aud::All, json!({ "t": "director", "run": Value::Null, "stopped": true }))] } else { vec![] })
            }
            _ => Err("Operação desconhecida".into()),
        }
    }

    /// Avança a execução em andamento: devolve o que mandar aos clientes (vazio se nada mudou).
    pub fn director_tick(&mut self, now: u64) -> Vec<Out> {
        let run = &self.director["run"];
        if !run.is_object() {
            return vec![];
        }
        let (rid, start, end, mut sent) = (run["id"].clone(), run["start"].as_u64().unwrap_or(0), run["end"].as_u64().unwrap_or(0), run["sent"].as_u64().unwrap_or(0));
        let steps = run["steps"].as_array().cloned().unwrap_or_default();
        let mut outs = Vec::new();
        for (i, st) in steps.iter().enumerate().take(64) {
            if sent & (1 << i) != 0 {
                continue;
            }
            let k = st["k"].as_str().unwrap_or("");
            let when = start + st["at"].as_u64().unwrap_or(0);
            let show = SHOW_KINDS.contains(&k);
            if (show && when > now + LEAD_MS) || (!show && when > now) {
                continue;
            }
            sent |= 1 << i;
            if show {
                outs.push(Out(Aud::All, json!({ "t": "dstep", "run": rid, "i": i, "at": when, "step": st })));
            } else {
                match self.director_state_step(st, now) {
                    Ok(o) => outs.extend(o),
                    // erro num passo não derruba a sequência: avisa o Mestre e segue
                    Err(e) => outs.push(Out(Aud::Gm, json!({ "t": "error", "msg": format!("🎬 Diretor, passo {}: {e}", i + 1) }))),
                }
            }
        }
        self.director["run"]["sent"] = json!(sent);
        let all_sent = steps.len() >= 64 || (0..steps.len()).all(|i| sent & (1 << i) != 0);
        if all_sent && now >= end {
            self.director["run"] = Value::Null;
            outs.push(Out(Aud::All, json!({ "t": "director", "run": Value::Null })));
        }
        outs
    }

    /// Converte um passo de estado na op equivalente do Mestre e aplica.
    fn director_state_step(&mut self, st: &Value, now: u64) -> Result<Vec<Out>, String> {
        let gm = director_user();
        let sid = self.active_scene.clone();
        let op = match st["k"].as_str().unwrap_or("") {
            "music" => {
                let mut mu = if self.music.is_object() { self.music.clone() } else { json!({}) };
                let list: Vec<String> = mu["list"].as_array().map(|l| l.iter().filter_map(|x| x["id"].as_str().map(String::from)).collect()).unwrap_or_default();
                let playing = mu["playing"].as_bool().unwrap_or(false);
                let pos = mu["off"].as_f64().unwrap_or(0.0) + if playing { now.saturating_sub(mu["at"].as_u64().unwrap_or(now)) as f64 / 1000.0 } else { 0.0 };
                let mut stamp = playing;
                match st["op"].as_str().unwrap_or("play") {
                    "play" => {
                        let want = st["track"].as_str().filter(|t| list.iter().any(|x| x == t)).map(String::from);
                        let cur = mu["cur"].as_str().filter(|t| list.iter().any(|x| x == t)).map(String::from);
                        let track = want.or(cur.clone()).or_else(|| list.first().cloned()).ok_or("a trilha sonora não tem faixas")?;
                        mu["off"] = json!(if Some(&track) == cur.as_ref() && playing { pos } else if Some(&track) == cur.as_ref() { mu["off"].as_f64().unwrap_or(0.0) } else { 0.0 });
                        mu["cur"] = json!(track);
                        mu["playing"] = json!(true);
                        stamp = true;
                    }
                    "stop" => {
                        mu["playing"] = json!(false);
                        mu["off"] = json!(0);
                        stamp = false;
                    }
                    _ => mu["off"] = json!(pos),
                }
                if let Some(v) = st["vol"].as_f64() {
                    mu["vol"] = json!(v);
                }
                json!({ "t": "music.set", "music": mu, "stamp": stamp })
            }
            "weather" => {
                let wk = st["wk"].as_str().unwrap_or("");
                json!({ "t": "scene.update", "id": sid, "patch": { "weather": if wk.is_empty() { Value::Null } else { json!({ "k": wk, "i": st["i"] }) } } })
            }
            "dark" => {
                let mut vs = self.scenes.get(&sid).map(|s| s.vision.clone()).filter(|v| v.is_object()).unwrap_or_else(|| json!({ "wall": 2, "range": 40 }));
                vs["on"] = json!(true);
                vs["dark"] = st["v"].clone();
                json!({ "t": "scene.update", "id": sid, "patch": { "vision": vs } })
            }
            "scene" => json!({ "t": "scene.activate", "id": st["id"] }),
            "pause" => json!({ "t": "pause.set", "paused": st["on"] }),
            k => return Err(format!("passo \"{k}\" não é de estado")),
        };
        self.apply(&gm, &op)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn gm() -> User {
        User { id: "gm1".into(), name: "Mestre".into(), color: "#fff".into(), role: Role::Gm }
    }
    fn player() -> User {
        User { id: "p1".into(), name: "Ana".into(), color: "#fff".into(), role: Role::Player }
    }
    fn seq() -> Value {
        json!({ "id": "boss01", "name": "Entrada do chefe", "steps": [
            { "at": 1500, "k": "title", "text": "O Rei Cinzento", "sub": "CHEFE", "ms": 2000 },
            { "at": 0, "k": "weather", "wk": "storm", "i": 0.8 },
            { "at": 500, "k": "sfx", "snd": "thunder" },
            { "at": 600, "k": "dark", "v": 0.8 },
        ]})
    }
    fn kinds(outs: &[Out]) -> Vec<String> {
        outs.iter().map(|Out(_, v)| v["t"].as_str().unwrap_or("").to_string()).collect()
    }

    #[test]
    fn valida_catalogo_fechado() {
        assert!(clean_seq(&json!({ "steps": [{ "at": 0, "k": "eval", "code": "x" }] })).is_err());
        assert!(clean_seq(&json!({ "steps": [{ "at": 400_000, "k": "dark", "v": 1 }] })).is_err());
        assert!(clean_seq(&json!({ "steps": [{ "at": 0, "k": "sfx", "url": "http://mal.com/x.mp3" }] })).is_err());
        assert!(clean_seq(&json!({ "steps": [{ "at": 0, "k": "sfx", "snd": "nada" }] })).is_err());
        let many: Vec<Value> = (0..41).map(|i| json!({ "at": i, "k": "pause", "on": true })).collect();
        assert!(clean_seq(&json!({ "steps": many })).is_err());
        // normaliza: tira chaves estranhas, limita valores, ordena pelo tempo
        let s = clean_seq(&json!({ "steps": [{ "at": 900, "k": "dark", "v": 7, "x": 1 }, { "at": 10, "k": "shake" }] })).unwrap();
        assert_eq!(s["steps"][0]["k"], "shake");
        assert_eq!(s["steps"][1]["v"], 1.0);
        assert!(s["steps"][1].get("x").is_none());
    }

    #[test]
    fn jogador_nao_usa_o_diretor() {
        let mut w = World::new();
        for t in ["director.save", "director.run", "director.stop", "director.delete"] {
            assert!(w.apply(&player(), &json!({ "t": t, "seq": seq(), "id": "boss01" })).is_err(), "{t}");
        }
    }

    #[test]
    fn executa_na_ordem_e_termina() {
        let mut w = World::new();
        w.apply(&gm(), &json!({ "t": "director.save", "seq": seq() })).unwrap();
        let outs = w.apply(&gm(), &json!({ "t": "director.run", "id": "boss01" })).unwrap();
        assert_eq!(kinds(&outs), ["director"]);
        assert!(outs[0].1["run"].get("steps").is_none(), "os passos futuros não vão para todos");
        let start = w.director["run"]["start"].as_u64().unwrap();
        let sid = w.active_scene.clone();
        // antes da hora: nada
        assert!(w.director_tick(start - 1000).is_empty());
        // no início o clima é aplicado; o trovão (500 ms) ainda não sai
        assert_eq!(kinds(&w.director_tick(start)), ["scene.update"]);
        assert_eq!(w.scenes[&sid].weather["k"], "storm");
        // 200 ms depois o trovão sai com antecedência (LEAD), marcado para a hora certa
        let o = w.director_tick(start + 200);
        assert_eq!(kinds(&o), ["dstep"]);
        assert_eq!(o[0].1["at"].as_u64().unwrap(), start + 500);
        // o mesmo instante de novo não repete nada
        assert!(w.director_tick(start + 200).is_empty());
        let o = w.director_tick(start + 600);
        assert_eq!(kinds(&o), ["scene.update"]);
        assert_eq!(w.scenes[&sid].vision["dark"], 0.8);
        assert_eq!(w.scenes[&sid].vision["on"], true);
        let o = w.director_tick(start + 1500);
        assert_eq!(kinds(&o), ["dstep"]);
        assert!(w.director["run"].is_object());
        let o = w.director_tick(start + 10_000);
        assert_eq!(kinds(&o), ["director"]);
        assert!(w.director["run"].is_null());
    }

    #[test]
    fn parar_interrompe() {
        let mut w = World::new();
        w.apply(&gm(), &json!({ "t": "director.save", "seq": seq() })).unwrap();
        w.apply(&gm(), &json!({ "t": "director.run", "id": "boss01" })).unwrap();
        let start = w.director["run"]["start"].as_u64().unwrap();
        let o = w.apply(&gm(), &json!({ "t": "director.stop" })).unwrap();
        assert_eq!(o[0].1["stopped"], true);
        assert!(w.director_tick(start + 5000).is_empty());
    }

    #[test]
    fn passo_com_erro_nao_derruba() {
        let mut w = World::new();
        let s = json!({ "id": "musc01", "steps": [{ "at": 0, "k": "music", "op": "play" }, { "at": 0, "k": "pause", "on": true }] });
        w.apply(&gm(), &json!({ "t": "director.save", "seq": s })).unwrap();
        w.apply(&gm(), &json!({ "t": "director.run", "id": "musc01" })).unwrap();
        let start = w.director["run"]["start"].as_u64().unwrap();
        let o = w.director_tick(start);
        assert!(matches!(o[0].0, Aud::Gm) && o[0].1["msg"].as_str().unwrap().contains("passo 1"));
        assert!(w.paused, "o passo seguinte roda mesmo com o anterior falhando");
    }

    #[test]
    fn jogador_nao_ve_as_sequencias() {
        let mut w = World::new();
        w.apply(&gm(), &json!({ "t": "director.save", "seq": seq() })).unwrap();
        w.apply(&gm(), &json!({ "t": "director.run", "id": "boss01" })).unwrap();
        let snap = w.snapshot_for(&player());
        assert!(snap["director"].get("seqs").is_none());
        assert!(snap["director"]["run"].get("steps").is_none());
        assert_eq!(snap["director"]["run"]["name"], "Entrada do chefe");
        let snap = w.snapshot_for(&gm());
        assert!(snap["director"]["seqs"]["boss01"].is_object());
    }

    #[test]
    fn mundo_antigo_carrega() {
        let mut v = serde_json::to_value(World::new()).unwrap();
        v.as_object_mut().unwrap().remove("director");
        let mut w: World = serde_json::from_value(v).unwrap();
        w.sanitize();
        assert!(w.director["seqs"].is_object());
        assert!(w.director["run"].is_null());
    }
}
