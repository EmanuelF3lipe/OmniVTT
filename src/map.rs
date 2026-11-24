//! Mapa vivo (2.2): paredes, portas, janelas e portas secretas nas linhas da grade, e gatilhos
//! (armadilhas, alavancas, teleportes…) em células do mapa.
//!
//! Paredes: `Scene.walls = { id: {x1, y1, x2, y2, k, open, lock} }`, segmentos horizontais ou verticais
//! nos vértices da grade (0..=w, 0..=h). `k`: "wall" (bloqueia passagem e visão), "window" (bloqueia
//! passagem, deixa ver), "door" (bloqueia fechada) e "secret" (para o jogador é uma parede até ser aberta).
//! O servidor recusa o movimento de jogador que atravessa parede ou porta fechada (o Mestre passa).
//!
//! Gatilhos: `Scene.triggers = { id: {id, name, cells, mode, who, once, used, stop, vis, icon, on, acts} }`.
//! `mode` "enter" dispara quando um token entra nas células pelo caminho do movimento (calculado aqui);
//! "click" é uma alavanca/botão: o jogador clica com um token dele colado. `acts` vem de um catálogo fechado
//! (efeito do Diretor, mensagem, pedir rolagem, dano, porta, revelar tokens, teleporte, sequência do Diretor).
//! Jogadores só recebem os gatilhos visíveis, sem as ações (`strip_scene`); nunca os escondidos.

use crate::director::{clean_step, director_user};
use crate::dice;
use crate::world::{new_id, now_ms, Aud, Out, Role, Scene, User, World};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashSet, VecDeque};

pub const MAX_WALLS: usize = 1500;
pub const MAX_TRIGGERS: usize = 100;
pub const MAX_ACTS: usize = 12;
pub const MAX_CELLS: usize = 400;
const WALL_KINDS: [&str; 4] = ["wall", "door", "window", "secret"];

fn tr(v: &Value, n: usize) -> String {
    v.as_str().unwrap_or("").chars().take(n).collect()
}
fn b(v: &Value, def: bool) -> bool {
    v.as_bool().unwrap_or(def)
}

// ================================================================= paredes
pub fn clean_wall(v: &Value, w: usize, h: usize) -> Result<Value, String> {
    let g = |k: &str| v[k].as_f64().map(|x| x.round() as i64).ok_or("Parede sem coordenadas");
    let (mut x1, mut y1, mut x2, mut y2) = (g("x1")?, g("y1")?, g("x2")?, g("y2")?);
    if [x1, x2].iter().any(|&x| x < 0 || x > w as i64) || [y1, y2].iter().any(|&y| y < 0 || y > h as i64) {
        return Err("Parede fora do mapa".into());
    }
    if (x1 == x2) == (y1 == y2) {
        return Err("A parede precisa ser reta (horizontal ou vertical) e ter tamanho".into());
    }
    if x1 > x2 || y1 > y2 {
        std::mem::swap(&mut x1, &mut x2);
        std::mem::swap(&mut y1, &mut y2);
    }
    let k = v["k"].as_str().unwrap_or("wall");
    if !WALL_KINDS.contains(&k) {
        return Err("Tipo de parede inválido".into());
    }
    let door = k == "door" || k == "secret";
    Ok(json!({ "x1": x1, "y1": y1, "x2": x2, "y2": y2, "k": k, "open": door && b(&v["open"], false), "lock": door && b(&v["lock"], false) }))
}

/// Aresta da grade bloqueada para passagem: (x, y, 0) = entre (x,y) e (x+1,y); (x, y, 1) = entre (x,y) e (x,y+1).
pub struct Edges(HashSet<(i32, i32, u8)>);

pub fn move_edges(sc: &Scene) -> Edges {
    let mut set = HashSet::new();
    for wl in sc.walls.values() {
        let blocks = match wl["k"].as_str().unwrap_or("wall") {
            "door" | "secret" => !b(&wl["open"], false),
            _ => true, // parede e janela
        };
        if !blocks {
            continue;
        }
        let c = |k: &str| wl[k].as_i64().unwrap_or(0) as i32;
        let (x1, y1, x2, y2) = (c("x1"), c("y1"), c("x2"), c("y2"));
        if x1 == x2 {
            for y in y1..y2 {
                set.insert((x1 - 1, y, 0));
            }
        } else {
            for x in x1..x2 {
                set.insert((x, y1 - 1, 1));
            }
        }
    }
    Edges(set)
}

impl Edges {
    fn orth_free(&self, x: i32, y: i32, dx: i32, dy: i32) -> bool {
        match (dx, dy) {
            (1, 0) => !self.0.contains(&(x, y, 0)),
            (-1, 0) => !self.0.contains(&(x - 1, y, 0)),
            (0, 1) => !self.0.contains(&(x, y, 1)),
            (0, -1) => !self.0.contains(&(x, y - 1, 1)),
            _ => true,
        }
    }
    /// Um passo (inclusive diagonal) de um token de lado `s` a partir de (x, y).
    pub fn step(&self, x: i32, y: i32, s: i32, dx: i32, dy: i32) -> bool {
        if dx != 0 && dy != 0 {
            return (self.step(x, y, s, dx, 0) && self.step(x + dx, y, s, 0, dy)) || (self.step(x, y, s, 0, dy) && self.step(x, y + dy, s, dx, 0));
        }
        (0..s).all(|i| (0..s).all(|j| self.orth_free(x + i, y + j, dx, dy)))
    }
}

/// Caminho "reto" (diagonal primeiro), como a régua do cliente.
fn straight(a: (i32, i32), bb: (i32, i32)) -> Vec<(i32, i32)> {
    let (mut x, mut y) = a;
    let mut p = vec![a];
    while (x, y) != bb {
        x += (bb.0 - x).signum();
        y += (bb.1 - y).signum();
        p.push((x, y));
    }
    p
}

/// Menor caminho em 8 direções que respeita as paredes.
fn bfs(e: &Edges, w: i32, h: i32, s: i32, a: (i32, i32), bb: (i32, i32)) -> Option<Vec<(i32, i32)>> {
    let idx = |p: (i32, i32)| (p.1 * w + p.0) as usize;
    let mut prev = vec![u32::MAX; (w * h) as usize];
    let mut q = VecDeque::new();
    prev[idx(a)] = idx(a) as u32;
    q.push_back(a);
    while let Some(p) = q.pop_front() {
        if p == bb {
            let mut path = vec![p];
            let mut c = p;
            while c != a {
                let pi = prev[idx(c)] as i32;
                c = (pi % w, pi / w);
                path.push(c);
            }
            path.reverse();
            return Some(path);
        }
        for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)] {
            let n = (p.0 + dx, p.1 + dy);
            if n.0 < 0 || n.1 < 0 || n.0 >= w || n.1 >= h || prev[idx(n)] != u32::MAX || !e.step(p.0, p.1, s, dx, dy) {
                continue;
            }
            prev[idx(n)] = idx(p) as u32;
            q.push_back(n);
        }
    }
    None
}

fn foot(t: (i32, i32), s: i32, w: usize) -> Vec<usize> {
    let mut v = Vec::new();
    for j in 0..s {
        for i in 0..s {
            let (x, y) = (t.0 + i, t.1 + j);
            if x >= 0 && y >= 0 && (x as usize) < w {
                v.push(y as usize * w + x as usize);
            }
        }
    }
    v
}

// ================================================================= gatilhos
fn clean_act(a: &Value, sc: &Scene) -> Result<Value, String> {
    let k = a["k"].as_str().unwrap_or("");
    let to = match a["to"].as_str().unwrap_or("owner") {
        t @ ("all" | "owner" | "gm") => t,
        _ => "owner",
    };
    Ok(match k {
        "fx" => {
            let mut st = a["step"].clone();
            if !st.is_object() {
                return Err("efeito vazio".into());
            }
            st["at"] = json!(0);
            let st = clean_step(&st)?;
            if !["title", "sfx", "flash", "shake", "black", "show"].contains(&st["k"].as_str().unwrap_or("")) {
                return Err("efeito inválido".into());
            }
            json!({ "k": k, "to": to, "step": st })
        }
        "msg" => {
            let text = tr(&a["text"], 300);
            if text.trim().is_empty() {
                return Err("mensagem vazia".into());
            }
            json!({ "k": k, "to": to, "text": text })
        }
        "roll" | "dmg" => {
            let f = tr(&a["f"], 40);
            dice::roll(&f, 0, "").map_err(|_| format!("dados inválidos: \"{f}\""))?;
            json!({ "k": k, "to": to, "f": f, "label": tr(&a["label"], 80) })
        }
        "door" => {
            let op = a["op"].as_str().unwrap_or("toggle");
            if !["open", "close", "toggle", "lock", "unlock"].contains(&op) {
                return Err("ação de porta inválida".into());
            }
            json!({ "k": k, "wall": tr(&a["wall"], 16), "op": op })
        }
        "reveal" => {
            let ids: Vec<Value> = a["tokens"].as_array().map(|l| l.iter().take(20).filter_map(|x| x.as_str()).map(|x| json!(x.chars().take(16).collect::<String>())).collect()).unwrap_or_default();
            if ids.is_empty() {
                return Err("escolha os tokens a revelar".into());
            }
            json!({ "k": k, "tokens": ids })
        }
        "tp" => {
            let (x, y) = (a["x"].as_i64().unwrap_or(-1), a["y"].as_i64().unwrap_or(-1));
            if x < 0 || y < 0 || x >= sc.w as i64 || y >= sc.h as i64 {
                return Err("destino fora do mapa".into());
            }
            json!({ "k": k, "x": x, "y": y })
        }
        "seq" => json!({ "k": k, "id": tr(&a["id"], 16) }),
        _ => return Err(format!("ação \"{}\" desconhecida", tr(&a["k"], 12))),
    })
}

pub fn clean_trigger(v: &Value, sc: &Scene) -> Result<Value, String> {
    let id = v["id"].as_str().filter(|s| (4..=16).contains(&s.len()) && s.chars().all(|c| c.is_ascii_alphanumeric())).map(String::from).unwrap_or_else(new_id);
    let n = sc.w * sc.h;
    let mut cells: Vec<u64> = v["cells"].as_array().map(|l| l.iter().filter_map(|c| c.as_u64()).filter(|&c| (c as usize) < n).collect()).unwrap_or_default();
    cells.sort_unstable();
    cells.dedup();
    if cells.is_empty() {
        return Err("Marque pelo menos uma célula no mapa".into());
    }
    if cells.len() > MAX_CELLS {
        return Err(format!("No máximo {MAX_CELLS} células por gatilho"));
    }
    let acts = v["acts"].as_array().cloned().unwrap_or_default();
    if acts.len() > MAX_ACTS {
        return Err(format!("No máximo {MAX_ACTS} ações por gatilho"));
    }
    let mut out = Vec::new();
    for (i, a) in acts.iter().enumerate() {
        out.push(clean_act(a, sc).map_err(|e| format!("Ação {}: {e}", i + 1))?);
    }
    let name = tr(&v["name"], 40);
    let mode = if v["mode"] == "click" { "click" } else { "enter" };
    Ok(json!({
        "id": id, "name": if name.trim().is_empty() { "Gatilho".into() } else { name }, "cells": cells, "mode": mode,
        "who": if v["who"] == "any" { "any" } else { "pc" }, "once": b(&v["once"], true), "used": b(&v["used"], false),
        "stop": b(&v["stop"], false), "vis": b(&v["vis"], mode == "click"), "icon": tr(&v["icon"], 4), "on": b(&v["on"], true), "acts": out,
    }))
}

fn active(tg: &Value) -> bool {
    b(&tg["on"], true) && !(b(&tg["once"], true) && b(&tg["used"], false))
}

/// O que o jogador sabe das paredes: porta secreta fechada é parede; aberta vira porta.
pub fn player_walls(walls: &BTreeMap<String, Value>) -> Value {
    let mut o = serde_json::Map::new();
    for (id, wl) in walls {
        let mut w2 = wl.clone();
        if wl["k"] == "secret" {
            if b(&wl["open"], false) {
                w2["k"] = json!("door");
            } else {
                w2 = json!({ "x1": wl["x1"], "y1": wl["y1"], "x2": wl["x2"], "y2": wl["y2"], "k": "wall", "open": false, "lock": false });
            }
        }
        o.insert(id.clone(), w2);
    }
    Value::Object(o)
}
/// Gatilhos que o jogador vê: só os visíveis, sem as ações.
pub fn player_triggers(tr: &BTreeMap<String, Value>) -> Value {
    let mut o = serde_json::Map::new();
    for (id, t) in tr {
        if b(&t["vis"], false) && b(&t["on"], true) {
            o.insert(id.clone(), json!({ "id": id, "name": t["name"], "cells": t["cells"], "mode": t["mode"], "icon": t["icon"], "used": t["used"], "once": t["once"] }));
        }
    }
    Value::Object(o)
}
/// Aplica o filtro de jogador a uma cena já serializada.
pub fn strip_scene(v: &mut Value, sc: &Scene) {
    if !sc.walls.is_empty() {
        v["walls"] = player_walls(&sc.walls);
    }
    if !sc.triggers.is_empty() {
        v["triggers"] = player_triggers(&sc.triggers);
    }
}

fn auds(to: &str, owner: &Option<String>) -> Vec<Aud> {
    match (to, owner) {
        ("all", _) => vec![Aud::All],
        // "quem ativou": só o jogador (o Mestre já recebe o aviso trigger.fired)
        ("owner", Some(o)) => vec![Aud::User(o.clone())],
        _ => vec![Aud::Gm],
    }
}

pub struct MovePlan {
    pub x: i32,
    pub y: i32,
    pub fired: Vec<String>,
}

impl World {
    /// Dono jogador (não Mestre) do token, se houver.
    fn player_owner(&self, tk: &crate::world::Token) -> Option<String> {
        let o = self.actors.get(tk.actor.as_ref()?)?.owner.clone()?;
        (self.users.get(&o).map(|u| u.role == Role::Player).unwrap_or(false)).then_some(o)
    }

    /// Caminho do movimento: recusa o jogador que atravessa parede, acha os gatilhos pisados e onde o token para.
    pub fn plan_move(&self, sid: &str, tid: &str, nx: i32, ny: i32, gm: bool) -> Result<MovePlan, String> {
        let sc = self.scenes.get(sid).ok_or("Cena não encontrada")?;
        let tk = sc.tokens.get(tid).ok_or("Token não encontrado")?;
        let (a, bb) = ((tk.x, tk.y), (nx, ny));
        if a == bb || (sc.walls.is_empty() && sc.triggers.is_empty()) {
            return Ok(MovePlan { x: nx, y: ny, fired: vec![] });
        }
        let s = (tk.size.round() as i32).max(1);
        let e = move_edges(sc);
        let aboard = tk.conds.iter().any(|c| c == "VEI"); // a bordo de um veículo: anda com ele
        let line = straight(a, bb);
        let free = line.windows(2).all(|p| e.step(p[0].0, p[0].1, s, p[1].0 - p[0].0, p[1].1 - p[0].1));
        let path = if gm || aboard || free {
            line
        } else {
            bfs(&e, sc.w as i32, sc.h as i32, s, a, bb).ok_or("🧱 Uma parede ou porta fechada bloqueia o caminho")?
        };
        let pc = self.player_owner(tk).is_some();
        let mut fired = Vec::new();
        let mut stop = None;
        for i in 1..path.len() {
            let (cur, prev) = (foot(path[i], s, sc.w), foot(path[i - 1], s, sc.w));
            for (id, tg) in &sc.triggers {
                if tg["mode"] != "enter" || !active(tg) || (tg["who"] != "any" && !pc) || fired.contains(id) {
                    continue;
                }
                let cells: HashSet<u64> = tg["cells"].as_array().map(|l| l.iter().filter_map(|c| c.as_u64()).collect()).unwrap_or_default();
                let inside = |f: &[usize]| f.iter().any(|c| cells.contains(&(*c as u64)));
                if inside(&cur) && !inside(&prev) {
                    fired.push(id.clone());
                    if b(&tg["stop"], false) {
                        stop = Some(i);
                    }
                }
            }
            if stop.is_some() {
                break;
            }
        }
        let (x, y) = path[stop.unwrap_or(path.len() - 1)];
        Ok(MovePlan { x, y, fired })
    }

    fn walls_out(&self, sid: &str) -> Vec<Out> {
        let Some(sc) = self.scenes.get(sid) else { return vec![] };
        vec![
            Out(Aud::Gm, json!({ "t": "walls", "scene": sid, "walls": sc.walls })),
            Out(Aud::Players, json!({ "t": "walls", "scene": sid, "walls": player_walls(&sc.walls) })),
        ]
    }
    fn triggers_out(&self, sid: &str) -> Vec<Out> {
        let Some(sc) = self.scenes.get(sid) else { return vec![] };
        vec![
            Out(Aud::Gm, json!({ "t": "triggers", "scene": sid, "triggers": sc.triggers })),
            Out(Aud::Players, json!({ "t": "triggers", "scene": sid, "triggers": player_triggers(&sc.triggers) })),
        ]
    }

    /// Dispara gatilhos (já decididos) para um token. Erro numa ação vai só para o Mestre; as outras seguem.
    pub fn fire_triggers(&mut self, sid: &str, ids: &[String], tok: Option<&str>) -> Vec<Out> {
        let mut outs = Vec::new();
        let mut changed = false;
        for id in ids {
            let Some(tg) = self.scenes.get_mut(sid).and_then(|sc| sc.triggers.get_mut(id)) else { continue };
            if b(&tg["once"], true) {
                tg["used"] = json!(true);
                changed = true;
            }
            let tg = tg.clone();
            let tk = tok.and_then(|t| self.scenes.get(sid)?.tokens.get(t).cloned());
            let tname = tk.as_ref().map(|t| self.actors.get(t.actor.as_deref().unwrap_or("")).map(|a| a.name.clone()).unwrap_or_else(|| t.name.clone())).unwrap_or_default();
            outs.push(Out(Aud::Gm, json!({ "t": "trigger.fired", "scene": sid, "id": id, "name": tg["name"], "token": tname })));
            for (i, a) in tg["acts"].as_array().cloned().unwrap_or_default().iter().enumerate() {
                match self.trigger_act(sid, &tg, a, tk.as_ref(), &tname) {
                    Ok(o) => outs.extend(o),
                    Err(e) => outs.push(Out(Aud::Gm, json!({ "t": "error", "msg": format!("⚠ {}, ação {}: {e}", tg["name"].as_str().unwrap_or(""), i + 1) }))),
                }
            }
        }
        if changed {
            outs.extend(self.triggers_out(sid));
        }
        outs
    }

    fn trigger_act(&mut self, sid: &str, tg: &Value, a: &Value, tk: Option<&crate::world::Token>, tname: &str) -> Result<Vec<Out>, String> {
        let owner = tk.and_then(|t| self.player_owner(t));
        let to = a["to"].as_str().unwrap_or("owner");
        let tgname = tg["name"].as_str().unwrap_or("Gatilho").to_string();
        let mut outs = Vec::new();
        match a["k"].as_str().unwrap_or("") {
            "fx" => {
                let v = json!({ "t": "dstep", "run": format!("trg{}", new_id()), "i": 0, "at": now_ms() + 250, "step": a["step"] });
                for au in auds(to, &owner) {
                    outs.push(Out(au, v.clone()));
                }
            }
            "msg" => {
                for au in auds(to, &owner) {
                    outs.push(Out(au, json!({ "t": "whisper", "text": a["text"] })));
                }
            }
            "roll" => {
                let v = json!({ "t": "trap.roll", "scene": sid, "trap": tgname, "label": a["label"], "f": a["f"], "token": tname, "tok": tk.map(|t| t.id.clone()) });
                for au in auds(if to == "gm" { "gm" } else { "owner" }, &owner) {
                    outs.push(Out(au, v.clone()));
                }
            }
            "dmg" => {
                let r = dice::roll(a["f"].as_str().unwrap_or(""), 0, "")?;
                let label = a["label"].as_str().unwrap_or("");
                let msg = json!({
                    "id": new_id(), "ts": now_ms(), "user": "trap", "name": format!("⚠ {tgname}"), "color": "#ff6a3a",
                    "kind": "roll", "label": format!("{}{}", if label.is_empty() { "Dano".to_string() } else { label.to_string() }, if tname.is_empty() { String::new() } else { format!(" → {tname}") }),
                    "actor": "", "roll": r, "meta": Value::Null, "img": "", "priv": to == "gm",
                });
                self.push_chat(msg.clone());
                outs.push(Out(if to == "gm" { Aud::Gm } else { Aud::All }, json!({ "t": "chat", "msg": msg })));
            }
            "door" => {
                let sc = self.scenes.get_mut(sid).ok_or("Cena não encontrada")?;
                let wl = sc.walls.get_mut(a["wall"].as_str().unwrap_or("")).ok_or("a porta foi apagada")?;
                if wl["k"] != "door" && wl["k"] != "secret" {
                    return Err("o alvo não é uma porta".into());
                }
                match a["op"].as_str().unwrap_or("toggle") {
                    "open" => wl["open"] = json!(true),
                    "close" => wl["open"] = json!(false),
                    "lock" => wl["lock"] = json!(true),
                    "unlock" => wl["lock"] = json!(false),
                    _ => wl["open"] = json!(!b(&wl["open"], false)),
                }
                outs.extend(self.walls_out(sid));
            }
            "reveal" => {
                let sc = self.scenes.get_mut(sid).ok_or("Cena não encontrada")?;
                for id in a["tokens"].as_array().cloned().unwrap_or_default() {
                    let Some(t) = sc.tokens.get_mut(id.as_str().unwrap_or("")) else { continue };
                    if t.hidden {
                        t.hidden = false;
                        outs.push(Out(Aud::Gm, json!({ "t": "token.update", "scene": sid, "id": t.id, "patch": { "hidden": false } })));
                        outs.push(Out(Aud::Players, json!({ "t": "token.create", "scene": sid, "token": t })));
                    }
                }
            }
            "tp" => {
                let id = tk.map(|t| t.id.clone()).ok_or("teleporte sem token")?;
                let sc = self.scenes.get_mut(sid).ok_or("Cena não encontrada")?;
                let t = sc.tokens.get_mut(&id).ok_or("token sumiu")?;
                t.x = (a["x"].as_i64().unwrap_or(0) as i32).clamp(0, sc.w as i32 - 1);
                t.y = (a["y"].as_i64().unwrap_or(0) as i32).clamp(0, sc.h as i32 - 1);
                let v = json!({ "t": "token.update", "scene": sid, "id": id, "patch": { "x": t.x, "y": t.y } });
                outs.push(Out(if t.hidden { Aud::Gm } else { Aud::All }, v));
            }
            "seq" => outs.extend(self.director_op(&director_user(), &json!({ "t": "director.run", "id": a["id"] }))?),
            k => return Err(format!("ação \"{k}\" desconhecida")),
        }
        Ok(outs)
    }

    pub fn map_op(&mut self, u: &User, m: &Value) -> Result<Vec<Out>, String> {
        let gm = u.role == Role::Gm;
        let t = m["t"].as_str().unwrap_or("");
        let sid = m["scene"].as_str().unwrap_or("").to_string();
        let need_gm = || if gm { Ok(()) } else { Err("Apenas o Mestre pode fazer isso".to_string()) };
        match t {
            "wall.add" => {
                need_gm()?;
                let sc = self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?;
                let list = m["walls"].as_array().ok_or("Paredes inválidas")?;
                if list.len() > 200 || sc.walls.len() + list.len() > MAX_WALLS {
                    return Err(format!("No máximo {MAX_WALLS} paredes por cena"));
                }
                let mut add = Vec::new();
                for wl in list {
                    add.push(clean_wall(wl, sc.w, sc.h)?);
                }
                for wl in add {
                    sc.walls.insert(new_id(), wl);
                }
                Ok(self.walls_out(&sid))
            }
            "wall.update" => {
                need_gm()?;
                let sc = self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?;
                let (w, h) = (sc.w, sc.h);
                let wl = sc.walls.get_mut(m["id"].as_str().unwrap_or("")).ok_or("Parede não encontrada")?;
                let mut nv = wl.clone();
                for k in ["k", "open", "lock"] {
                    if let Some(v) = m["patch"].get(k) {
                        nv[k] = v.clone();
                    }
                }
                *wl = clean_wall(&nv, w, h)?;
                Ok(self.walls_out(&sid))
            }
            "wall.delete" => {
                need_gm()?;
                let sc = self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?;
                if m["all"].as_bool().unwrap_or(false) {
                    sc.walls.clear();
                } else {
                    for id in m["ids"].as_array().cloned().unwrap_or_default() {
                        sc.walls.remove(id.as_str().unwrap_or(""));
                    }
                }
                Ok(self.walls_out(&sid))
            }
            "wall.door" => {
                // abrir/fechar uma porta: qualquer um (se não estiver trancada); porta secreta fechada o jogador nem vê
                let open = m["open"].as_bool().unwrap_or(true);
                let sc = self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?;
                let wl = sc.walls.get_mut(m["id"].as_str().unwrap_or("")).ok_or("Porta não encontrada")?;
                let k = wl["k"].as_str().unwrap_or("");
                if !(k == "door" || (k == "secret" && (gm || b(&wl["open"], false)))) {
                    return Err("Isso não é uma porta".into());
                }
                if !gm && b(&wl["lock"], false) {
                    return Err("🔒 A porta está trancada".into());
                }
                wl["open"] = json!(open);
                Ok(self.walls_out(&sid))
            }
            "trigger.save" => {
                need_gm()?;
                let sc = self.scenes.get(&sid).ok_or("Cena não encontrada")?;
                let tg = clean_trigger(&m["trig"], sc)?;
                let id = tg["id"].as_str().unwrap_or("").to_string();
                if !sc.triggers.contains_key(&id) && sc.triggers.len() >= MAX_TRIGGERS {
                    return Err(format!("No máximo {MAX_TRIGGERS} gatilhos por cena"));
                }
                self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?.triggers.insert(id, tg);
                Ok(self.triggers_out(&sid))
            }
            "trigger.delete" => {
                need_gm()?;
                let sc = self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?;
                sc.triggers.remove(m["id"].as_str().unwrap_or("")).ok_or("Gatilho não encontrado")?;
                Ok(self.triggers_out(&sid))
            }
            "trigger.use" => {
                // alavanca/botão (modo "clique") com um token colado; o Mestre dispara qualquer um (teste)
                let id = m["id"].as_str().unwrap_or("").to_string();
                let tok = m["token"].as_str().filter(|s| !s.is_empty()).map(String::from);
                let sc = self.scenes.get(&sid).ok_or("Cena não encontrada")?;
                let tg = sc.triggers.get(&id).ok_or("Gatilho não encontrado")?;
                if !gm {
                    if !b(&tg["vis"], false) || tg["mode"] != "click" || !active(tg) {
                        return Err("Nada acontece".into());
                    }
                    let tk = sc.tokens.get(tok.as_deref().unwrap_or("")).ok_or("Selecione o seu token")?;
                    if !self.player_owner(tk).map(|o| o == u.id).unwrap_or(false) {
                        return Err("Selecione o seu token".into());
                    }
                    let s = (tk.size.round() as i32).max(1);
                    let near = tg["cells"].as_array().map(|l| {
                        l.iter().filter_map(|c| c.as_u64()).any(|c| {
                            let (cx, cy) = ((c as usize % sc.w) as i32, (c as usize / sc.w) as i32);
                            cx >= tk.x - 1 && cx <= tk.x + s && cy >= tk.y - 1 && cy <= tk.y + s
                        })
                    });
                    if near != Some(true) {
                        return Err("Chegue mais perto para usar".into());
                    }
                }
                Ok(self.fire_triggers(&sid, &[id], tok.as_deref()))
            }
            _ => Err("Operação desconhecida".into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::world::{Actor, Token};

    fn gm() -> User {
        User { id: "gm1".into(), name: "Mestre".into(), color: "#fff".into(), role: Role::Gm }
    }
    fn ana() -> User {
        User { id: "p1".into(), name: "Ana".into(), color: "#fff".into(), role: Role::Player }
    }
    /// Mundo com a Ana (jogadora) dona de um token em (2, 2).
    fn world() -> (World, String) {
        let mut w = World::new();
        w.users.insert("p1".into(), ana());
        w.users.insert("gm1".into(), gm());
        w.actors.insert("a1".into(), Actor { id: "a1".into(), kind: "edge".into(), name: "V".into(), owner: Some("p1".into()), img: None, data: json!({}) });
        let sid = w.active_scene.clone();
        let tk: Token = serde_json::from_value(json!({ "id": "t1", "actor": "a1", "name": "V", "x": 2, "y": 2 })).unwrap();
        let sc = w.scenes.get_mut(&sid).unwrap();
        for c in sc.cells.iter_mut() {
            c.0 = 0;
        }
        sc.tokens.insert("t1".into(), tk);
        (w, sid)
    }
    fn mv(w: &mut World, u: &User, sid: &str, x: i32, y: i32) -> Result<Vec<Out>, String> {
        w.apply(u, &json!({ "t": "token.update", "scene": sid, "id": "t1", "patch": { "x": x, "y": y } }))
    }
    fn pos(w: &World, sid: &str) -> (i32, i32) {
        let t = &w.scenes[sid].tokens["t1"];
        (t.x, t.y)
    }
    fn wall(w: &mut World, sid: &str, k: &str) -> String {
        // parede vertical em x = 4, de cima a baixo do mapa (separa x ≤ 3 de x ≥ 4)
        let h = w.scenes[sid].h;
        w.apply(&gm(), &json!({ "t": "wall.add", "scene": sid, "walls": [{ "x1": 4, "y1": 0, "x2": 4, "y2": h, "k": k }] })).unwrap();
        w.scenes[sid].walls.keys().next().unwrap().clone()
    }

    #[test]
    fn parede_bloqueia_o_jogador_e_nao_o_mestre() {
        let (mut w, sid) = world();
        wall(&mut w, &sid, "wall");
        assert!(mv(&mut w, &ana(), &sid, 6, 2).unwrap_err().contains("parede"));
        assert_eq!(pos(&w, &sid), (2, 2));
        mv(&mut w, &gm(), &sid, 6, 2).unwrap();
        assert_eq!(pos(&w, &sid), (6, 2));
    }

    #[test]
    fn contorna_a_parede_quando_da() {
        let (mut w, sid) = world();
        // parede curta: dá para dar a volta por baixo (y ≥ 5)
        w.apply(&gm(), &json!({ "t": "wall.add", "scene": &sid, "walls": [{ "x1": 4, "y1": 0, "x2": 4, "y2": 5 }] })).unwrap();
        mv(&mut w, &ana(), &sid, 6, 2).unwrap();
        assert_eq!(pos(&w, &sid), (6, 2));
    }

    #[test]
    fn janela_bloqueia_passagem_e_porta_aberta_deixa() {
        let (mut w, sid) = world();
        let id = wall(&mut w, &sid, "window");
        assert!(mv(&mut w, &ana(), &sid, 6, 2).is_err());
        w.apply(&gm(), &json!({ "t": "wall.update", "scene": &sid, "id": id, "patch": { "k": "door" } })).unwrap();
        assert!(mv(&mut w, &ana(), &sid, 6, 2).is_err(), "porta fechada bloqueia");
        w.apply(&ana(), &json!({ "t": "wall.door", "scene": &sid, "id": id, "open": true })).unwrap();
        mv(&mut w, &ana(), &sid, 6, 2).unwrap();
        assert_eq!(pos(&w, &sid), (6, 2));
    }

    #[test]
    fn porta_trancada_e_secreta() {
        let (mut w, sid) = world();
        let id = wall(&mut w, &sid, "door");
        w.apply(&gm(), &json!({ "t": "wall.update", "scene": &sid, "id": &id, "patch": { "lock": true } })).unwrap();
        assert!(w.apply(&ana(), &json!({ "t": "wall.door", "scene": &sid, "id": &id, "open": true })).unwrap_err().contains("trancada"));
        w.apply(&gm(), &json!({ "t": "wall.update", "scene": &sid, "id": &id, "patch": { "k": "secret", "lock": false } })).unwrap();
        // para o jogador a porta secreta fechada é uma parede comum
        let snap = w.snapshot_for(&ana());
        assert_eq!(snap["scenes"][&sid]["walls"][&id]["k"], "wall");
        assert_eq!(w.snapshot_for(&gm())["scenes"][&sid]["walls"][&id]["k"], "secret");
        assert!(w.apply(&ana(), &json!({ "t": "wall.door", "scene": &sid, "id": &id, "open": true })).is_err());
    }

    #[test]
    fn armadilha_no_caminho_dispara_e_para_o_token() {
        let (mut w, sid) = world();
        let n = w.scenes[&sid].w;
        let trap = json!({ "name": "Fosso", "cells": [2 * n + 5], "stop": true, "once": true, "acts": [
            { "k": "dmg", "f": "2d6", "label": "Queda", "to": "all" },
            { "k": "fx", "to": "all", "step": { "k": "shake", "i": 0.8, "ms": 600 } },
            { "k": "msg", "to": "owner", "text": "O chão cede!" },
        ]});
        w.apply(&gm(), &json!({ "t": "trigger.save", "scene": &sid, "trig": trap })).unwrap();
        let outs = mv(&mut w, &ana(), &sid, 8, 2).unwrap();
        assert_eq!(pos(&w, &sid), (5, 2), "parou em cima do fosso");
        let ts: Vec<&str> = outs.iter().map(|Out(_, v)| v["t"].as_str().unwrap_or("")).collect();
        for t in ["token.update", "trigger.fired", "chat", "dstep", "whisper", "triggers"] {
            assert!(ts.contains(&t), "faltou {t}: {ts:?}");
        }
        assert!(outs.iter().any(|Out(a, v)| v["t"] == "whisper" && matches!(a, Aud::User(u) if u == "p1")));
        // uma vez só: passar de novo não dispara
        mv(&mut w, &ana(), &sid, 2, 2).unwrap();
        mv(&mut w, &ana(), &sid, 8, 2).unwrap();
        assert_eq!(pos(&w, &sid), (8, 2));
    }

    #[test]
    fn jogador_nao_ve_gatilho_escondido_nem_as_acoes() {
        let (mut w, sid) = world();
        w.apply(&gm(), &json!({ "t": "trigger.save", "scene": &sid, "trig": { "id": "trap01", "name": "Dardos", "cells": [1], "acts": [{ "k": "msg", "text": "x" }] } })).unwrap();
        w.apply(&gm(), &json!({ "t": "trigger.save", "scene": &sid, "trig": { "id": "lev001", "name": "Alavanca", "mode": "click", "cells": [2], "acts": [] } })).unwrap();
        let s = &w.snapshot_for(&ana())["scenes"][&sid]["triggers"];
        assert!(s.get("trap01").is_none());
        assert!(s["lev001"].is_object() && s["lev001"].get("acts").is_none());
    }

    #[test]
    fn alavanca_abre_a_porta() {
        let (mut w, sid) = world();
        let door = wall(&mut w, &sid, "door");
        let n = w.scenes[&sid].w as u64;
        let lev = json!({ "id": "lev001", "name": "Alavanca", "mode": "click", "once": false, "cells": [2 * n + 3], "acts": [{ "k": "door", "wall": &door, "op": "toggle" }] });
        w.apply(&gm(), &json!({ "t": "trigger.save", "scene": &sid, "trig": lev })).unwrap();
        w.apply(&ana(), &json!({ "t": "trigger.use", "scene": &sid, "id": "lev001", "token": "t1" })).unwrap();
        assert_eq!(w.scenes[&sid].walls[&door]["open"], true);
        mv(&mut w, &ana(), &sid, 6, 2).unwrap();
        // longe da alavanca não alcança
        assert!(w.apply(&ana(), &json!({ "t": "trigger.use", "scene": &sid, "id": "lev001", "token": "t1" })).unwrap_err().contains("perto"));
    }

    #[test]
    fn valida_gatilho() {
        let (w, sid) = world();
        let sc = &w.scenes[&sid];
        assert!(clean_trigger(&json!({ "cells": [] }), sc).is_err());
        assert!(clean_trigger(&json!({ "cells": [1], "acts": [{ "k": "script", "code": "x" }] }), sc).is_err());
        assert!(clean_trigger(&json!({ "cells": [1], "acts": [{ "k": "dmg", "f": "abc" }] }), sc).is_err());
        assert!(clean_trigger(&json!({ "cells": [1], "acts": [{ "k": "tp", "x": 999, "y": 0 }] }), sc).is_err());
        assert!(clean_wall(&json!({ "x1": 0, "y1": 0, "x2": 3, "y2": 3 }), 10, 10).is_err(), "diagonal");
    }
}
