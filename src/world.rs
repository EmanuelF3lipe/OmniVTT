//! Estado do mundo (atores, cenas, tokens, combate, chat) e aplicação das operações
//! enviadas pelos clientes, com checagem de permissão (Mestre x Jogador).

use crate::dice;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::time::{SystemTime, UNIX_EPOCH};

pub const MAX_MAP: usize = 100;
pub const MAX_HEIGHT: u8 = 20;

pub fn new_id() -> String {
    format!("{:012x}", rand::random::<u64>() & 0xffff_ffff_ffff)
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn trunc(s: &str, n: usize) -> String {
    s.chars().take(n).collect()
}

#[derive(Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    Gm,
    Player,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub name: String,
    pub color: String,
    pub role: Role,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Actor {
    pub id: String,
    pub kind: String,
    pub name: String,
    #[serde(default)]
    pub owner: Option<String>,
    #[serde(default)]
    pub img: Option<String>,
    #[serde(default)]
    pub data: Value,
}

fn one() -> f32 {
    1.0
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Token {
    pub id: String,
    #[serde(default)]
    pub actor: Option<String>,
    #[serde(default)]
    pub name: String,
    pub x: i32,
    pub y: i32,
    #[serde(default = "one")]
    pub size: f32,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub img: Option<String>,
    #[serde(default)]
    pub hidden: bool,
    #[serde(default)]
    pub elev: i32,
    #[serde(default)]
    pub conds: Vec<String>,
    /// Ações já usadas neste turno (movimento, rápidas, completa, reação…).
    #[serde(default)]
    pub acts: Vec<String>,
    /// Cyberpunk: ponto de acesso de uma arquitetura NET (id da arquitetura).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub net: Option<String>,
    /// Luz que o token carrega (raio em quadrados) e a cor dela.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub light: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lightc: Option<String>,
}

/// Célula do mapa: (altura, terreno, decoração).
#[derive(Clone, Copy, Default, Serialize, Deserialize)]
pub struct Cell(pub u8, pub u8, pub u8);

#[derive(Clone, Serialize, Deserialize)]
pub struct Scene {
    pub id: String,
    pub name: String,
    pub w: usize,
    pub h: usize,
    pub cells: Vec<Cell>,
    #[serde(default)]
    pub tokens: BTreeMap<String, Token>,
    #[serde(default)]
    pub bg: String,
    /// Áreas de efeito (Blast, Burst, Cone, Line) colocadas no mapa.
    #[serde(default)]
    pub templates: BTreeMap<String, Value>,
    /// Visão da cena: "iso" (isométrica) ou "2d" (vista de cima).
    #[serde(default)]
    pub view: String,
    /// Imagem de mapa projetada no chão: { url, cell, x, y } ou null.
    #[serde(default)]
    pub img: Value,
    /// Névoa de guerra: uma letra por célula ('1' = coberta). Vazia = sem névoa.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub fog: String,
    /// Visão dinâmica: { on, dark (0..1), wall (diferença de altura que bloqueia), range }.
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub vision: Value,
    /// Clima animado: { k: "rain" | "snow" | "fog" | "neon" | "ash" | "storm" | "leaves" | "sand", i: 0..1 }.
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub weather: Value,
    /// Paredes, portas e janelas nas linhas da grade (`map.rs`).
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub walls: BTreeMap<String, Value>,
    /// Gatilhos: armadilhas, alavancas, teleportes (`map.rs`). Jogadores só recebem os visíveis, sem as ações.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub triggers: BTreeMap<String, Value>,
    /// Jogadores veem as paredes desenhadas (cenas montadas só com blocos). Padrão: escondidas, como no Foundry.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub walls_vis: bool,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct World {
    #[serde(default)]
    pub users: BTreeMap<String, User>,
    #[serde(default)]
    pub actors: BTreeMap<String, Actor>,
    pub scenes: BTreeMap<String, Scene>,
    pub active_scene: String,
    #[serde(default = "default_combat")]
    pub combat: Value,
    #[serde(default)]
    pub chat: Vec<Value>,
    /// Relógios de progresso narrativos.
    #[serde(default = "empty_list")]
    pub clocks: Value,
    /// Logins da mesa. Vazio = entrada livre (só o PC anfitrião entra como Mestre).
    #[serde(default)]
    pub accounts: Vec<Account>,
    /// Diário: notas de cada participante. Privadas (só o autor vê) ou compartilhadas com a mesa.
    #[serde(default)]
    pub journal: BTreeMap<String, Value>,
    /// Módulos ligados/desligados: { id: bool }.
    #[serde(default = "empty_obj")]
    pub modules: Value,
    /// Sistema de jogo da mesa: "lancer", "shadowops", "cyberpunk", "dnd" ou "dragonage".
    #[serde(default = "default_system")]
    pub system: String,
    /// Estado de operação (Shadow Ops): Alerta, Rastreio, Distância, recursos da célula.
    #[serde(default = "empty_obj")]
    pub ops: Value,
    /// Organização da aba de fichas de cada usuário: { userId: { f: [pastas], at: { ator: pasta } } }.
    #[serde(default)]
    pub folders: BTreeMap<String, Value>,
    /// Trilha sonora: { list: [{id, name, url}], cur, playing, loop, at (ms do servidor), off (s), vol }.
    #[serde(default = "empty_obj")]
    pub music: Value,
    /// Jogo pausado pelo Mestre: jogadores não movem tokens.
    #[serde(default)]
    pub paused: bool,
    /// Modo Diretor (`director.rs`): { seqs: { id: sequência }, run: execução em andamento ou null }.
    #[serde(default = "empty_obj")]
    pub director: Value,
}

pub const SYSTEMS: [&str; 5] = ["lancer", "shadowops", "cyberpunk", "dnd", "dragonage"];

fn default_system() -> String {
    "lancer".into()
}

fn empty_obj() -> Value {
    json!({})
}

fn empty_list() -> Value {
    json!([])
}

fn default_combat() -> Value {
    json!({ "active": false, "round": 0, "list": [] })
}

/// Login configurado pelo Mestre. A senha nunca é guardada: só o resumo (hash) com sal.
#[derive(Clone, Serialize, Deserialize)]
pub struct Account {
    pub id: String,
    pub name: String,
    pub role: Role,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub salt: String,
    #[serde(default)]
    pub hash: String,
}

impl Account {
    pub fn user_id(&self) -> String {
        format!("acc{}", self.id)
    }
    pub fn user(&self) -> User {
        User { id: self.user_id(), name: self.name.clone(), color: if self.color.is_empty() { "#4aa3ff".into() } else { self.color.clone() }, role: self.role }
    }
}

pub fn hash_pw(salt: &str, pw: &str) -> String {
    use sha2::{Digest, Sha256};
    let mut h = Sha256::digest(format!("{salt}:{pw}").as_bytes()).to_vec();
    for _ in 0..20_000 {
        let mut inp = h.clone();
        inp.extend_from_slice(salt.as_bytes());
        h = Sha256::digest(&inp).to_vec();
    }
    h.iter().map(|b| format!("{b:02x}")).collect()
}

/// Para quem uma mensagem deve ser entregue.
#[derive(Debug)]
pub enum Aud {
    All,
    Gm,
    Players,
    /// Só um usuário específico (sussurros do Mestre).
    User(String),
}

#[derive(Debug)]
pub struct Out(pub Aud, pub Value);

fn all(v: Value) -> Vec<Out> {
    vec![Out(Aud::All, v)]
}

fn set_path(cur: &mut Value, parts: &[&str], val: Value) -> Result<(), String> {
    let (p, rest) = parts.split_first().ok_or("Caminho vazio")?;
    if let Value::Array(arr) = cur {
        let idx: usize = p.parse().map_err(|_| "Índice inválido".to_string())?;
        let slot = arr.get_mut(idx).ok_or("Índice fora da lista")?;
        if rest.is_empty() {
            *slot = val;
            return Ok(());
        }
        return set_path(slot, rest, val);
    }
    if cur.is_null() {
        *cur = json!({});
    }
    let obj = cur.as_object_mut().ok_or("Caminho inválido")?;
    if rest.is_empty() {
        obj.insert(p.to_string(), val);
        return Ok(());
    }
    set_path(obj.entry(p.to_string()).or_insert(Value::Null), rest, val)
}

fn scene_value(s: &Scene, gm: bool) -> Value {
    let mut v = serde_json::to_value(s).unwrap_or(Value::Null);
    if !gm {
        crate::map::strip_scene(&mut v, s);
        if let Some(t) = v["tokens"].as_object_mut() {
            t.retain(|_, tk| !tk["hidden"].as_bool().unwrap_or(false));
        }
    }
    v
}

/// Cena inicial do Cyberpunk RED: um cruzamento na Combat Zone (asfalto, calçadas, prédios, cobertura).
fn cpr_scene() -> Scene {
    // terrenos: 0 concreto, 1 metal, 5 rocha, 9 asfalto · objetos: 3 caixote, 4 barreira, 5 destroços, 6 objetivo
    let (w, h) = (24usize, 24usize);
    let mut cells = vec![Cell(0, 9, 0); w * h];
    {
        let mut set = |x: usize, y: usize, c: Cell| cells[y * w + x] = c;
        // calçadas ao longo das duas ruas
        for i in 0..w {
            for (a, b) in [(8, 9), (14, 15)] {
                set(i, a, Cell(0, 0, 0));
                set(i, b, Cell(0, 0, 0));
                set(a, i, Cell(0, 0, 0));
                set(b, i, Cell(0, 0, 0));
            }
        }
        // quarteirões com prédios de alturas diferentes
        let blocks = [(0, 0, 8, 8, 3u8, 1u8), (16, 0, 8, 8, 5, 5), (0, 16, 8, 8, 2, 1), (16, 16, 8, 8, 4, 5)];
        for (bx, by, bw, bh, hgt, t) in blocks {
            for y in by..by + bh {
                for x in bx..bx + bw {
                    if x < w && y < h {
                        set(x, y, Cell(hgt, t, 0));
                    }
                }
            }
        }
        // becos e cobertura na rua
        for (x, y) in [(2, 7), (3, 7), (21, 7), (20, 16), (3, 16)] {
            set(x, y, Cell(0, 0, 0));
        }
        for (x, y, d) in [(11, 4, 3), (12, 4, 3), (11, 19, 4), (12, 19, 4), (5, 11, 5), (19, 12, 5), (10, 11, 3), (13, 12, 4), (6, 12, 3), (18, 11, 3)] {
            set(x, y, Cell(0, 9, d));
        }
        set(12, 12, Cell(0, 9, 6));
    }
    Scene {
        id: new_id(),
        name: "Combat Zone".into(),
        w,
        h,
        cells,
        tokens: BTreeMap::new(),
        bg: "#07060b".into(),
        templates: BTreeMap::new(),
        view: "2d".into(),
        img: Value::Null,
        fog: String::new(),
                        vision: Value::Null,
                        weather: Value::Null, walls: BTreeMap::new(), triggers: BTreeMap::new(), walls_vis: false,
    }
}

/// Cena inicial do D&D: encruzilhada na floresta, com riacho, ponte e as ruínas de uma torre.
fn dnd_scene() -> Scene {
    // terrenos: 2 terra, 3 grama, 5 rocha, 6 água · objetos: 1 árvore, 2 pedra, 3 caixote, 7 terreno difícil, 9 torre, 11 arbusto
    let (w, h) = (26usize, 22usize);
    let mut cells = vec![Cell(0, 3, 0); w * h];
    {
        let mut set = |x: usize, y: usize, c: Cell| {
            if x < w && y < h {
                cells[y * w + x] = c;
            }
        };
        for x in 0..w {
            set(x, 10, Cell(0, 2, 0));
            set(x, 11, Cell(0, 2, 0));
        }
        for y in 0..h {
            set(12, y, Cell(0, 2, 0));
        }
        for y in 0..h {
            let x = 19 + (y % 5) / 2;
            set(x, y, Cell(0, 6, 0));
            set(x + 1, y, Cell(0, 6, 0));
        }
        for x in 19..23 {
            set(x, 10, Cell(1, 2, 0));
            set(x, 11, Cell(1, 2, 0));
        }
        for (x, y) in [(2, 2), (4, 3), (7, 1), (1, 6), (5, 7), (9, 4), (3, 14), (6, 16), (1, 19), (8, 19), (10, 14), (15, 3), (16, 6), (24, 2), (24, 15), (16, 17), (14, 20), (25, 8)] {
            set(x, y, Cell(0, 3, 1));
        }
        for (x, y) in [(4, 5), (8, 13), (15, 15), (23, 5), (17, 2)] {
            set(x, y, Cell(0, 3, 11));
        }
        for (x, y) in [(3, 4), (14, 13), (24, 19)] {
            set(x, y, Cell(0, 5, 2));
        }
        for y in 14..19 {
            for x in 15..19 {
                set(x, y, Cell(0, 5, 0));
            }
        }
        for (x, y) in [(15, 14), (18, 14), (15, 18), (18, 18), (16, 14)] {
            set(x, y, Cell(2, 5, 0));
        }
        set(17, 16, Cell(0, 5, 9));
        for (x, y) in [(13, 9), (11, 12)] {
            set(x, y, Cell(0, 2, 3));
        }
        for (x, y) in [(6, 10), (7, 11), (7, 10)] {
            set(x, y, Cell(0, 2, 7));
        }
    }
    Scene {
        id: new_id(),
        name: "Encruzilhada".into(),
        w,
        h,
        cells,
        tokens: BTreeMap::new(),
        bg: "#14100b".into(),
        templates: BTreeMap::new(),
        view: "2d".into(),
        img: Value::Null,
        fog: String::new(),
                        vision: Value::Null,
                        weather: Value::Null, walls: BTreeMap::new(), triggers: BTreeMap::new(), walls_vis: false,
    }
}

/// Cena inicial do Dragon Age: ruínas de uma fortaleza tevinter nos Ermos Korcari — pântano, pedra velha e mata.
fn da_scene() -> Scene {
    // terrenos: 2 terra, 3 grama, 5 rocha, 6 água · objetos: 1 árvore, 2 pedra, 3 caixote, 7 terreno difícil, 9 torre, 11 arbusto
    let (w, h) = (28usize, 22usize);
    let mut cells = vec![Cell(0, 3, 0); w * h];
    {
        let mut set = |x: usize, y: usize, c: Cell| {
            if x < w && y < h {
                cells[y * w + x] = c;
            }
        };
        // trilha de terra que atravessa o mapa
        for x in 0..w {
            let y = 12 + (x % 7) / 3;
            set(x, y, Cell(0, 2, 0));
            set(x, y + 1, Cell(0, 2, 0));
        }
        // pântano a sudoeste (água rasa e terreno difícil)
        for y in 15..22 {
            for x in 0..9 {
                if (x + y) % 3 != 0 {
                    set(x, y, Cell(0, 6, 0));
                } else {
                    set(x, y, Cell(0, 3, 7));
                }
            }
        }
        // ruínas: muralha de pedra quebrada, pátio e a torre caída
        for x in 15..25 {
            if x != 19 && x != 20 {
                set(x, 2, Cell(2, 5, 0));
                set(x, 9, Cell(2, 5, 0));
            }
        }
        for y in 2..10 {
            if y != 5 {
                set(15, y, Cell(2, 5, 0));
                set(24, y, Cell(2, 5, 0));
            }
        }
        for y in 3..9 {
            for x in 16..24 {
                set(x, y, Cell(0, 5, 0));
            }
        }
        set(22, 4, Cell(0, 5, 9));
        for (x, y) in [(17, 4), (18, 7), (21, 6)] {
            set(x, y, Cell(0, 5, 2));
        }
        for (x, y) in [(16, 8), (23, 7)] {
            set(x, y, Cell(0, 5, 3));
        }
        // mata
        for (x, y) in [(1, 1), (3, 3), (6, 1), (2, 7), (5, 6), (9, 3), (11, 7), (12, 1), (26, 1), (27, 6), (26, 11), (25, 18), (21, 20), (14, 18), (11, 20), (17, 16), (10, 16)] {
            set(x, y, Cell(0, 3, 1));
        }
        for (x, y) in [(4, 9), (8, 9), (13, 5), (19, 17), (23, 15), (27, 15)] {
            set(x, y, Cell(0, 3, 11));
        }
        for (x, y) in [(7, 4), (13, 16), (24, 12)] {
            set(x, y, Cell(0, 3, 2));
        }
    }
    Scene {
        id: new_id(),
        name: "Ruínas nos Ermos".into(),
        w,
        h,
        cells,
        tokens: BTreeMap::new(),
        bg: "#0d0a08".into(),
        templates: BTreeMap::new(),
        view: "2d".into(),
        img: Value::Null,
        fog: String::new(),
                        vision: Value::Null,
                        weather: Value::Null, walls: BTreeMap::new(), triggers: BTreeMap::new(), walls_vis: false,
    }
}

fn demo_scene() -> Scene {
    let (w, h) = (24usize, 24usize);
    let mut cells = vec![Cell(0, 3, 0); w * h];
    {
        let mut set = |x: usize, y: usize, c: Cell| cells[y * w + x] = c;
        for i in 0..w {
            set(i, 11, Cell(0, 9, 0));
            set(i, 12, Cell(0, 9, 0));
        }
        for y in 2..9 {
            for x in 3..11 {
                set(x, y, Cell(1, 5, 0));
            }
        }
        for y in 3..8 {
            for x in 4..10 {
                set(x, y, Cell(2, 5, 0));
            }
        }
        for y in 4..7 {
            for x in 5..8 {
                set(x, y, Cell(3, 5, 0));
            }
        }
        for y in 15..19 {
            for x in 14..18 {
                set(x, y, Cell(4, 0, 0));
            }
        }
        set(15, 16, Cell(6, 1, 9));
        for y in 15..18 {
            for x in 19..22 {
                set(x, y, Cell(2, 1, 0));
            }
        }
        for y in 16..22 {
            for x in 3..9 {
                set(x, y, Cell(0, 6, 0));
            }
        }
        for (x, y) in [(1, 1), (2, 13), (12, 2), (13, 5), (20, 3), (21, 7), (11, 18), (19, 21), (1, 20), (22, 22)] {
            set(x, y, Cell(0, 3, 1));
        }
        for (x, y) in [(14, 8), (15, 8), (9, 14), (17, 13)] {
            set(x, y, Cell(0, 3, 3));
        }
        for x in 11..14 {
            set(x, 10, Cell(0, 3, 4));
        }
        set(12, 12, Cell(0, 9, 6));
        set(18, 9, Cell(0, 3, 2));
        set(6, 13, Cell(0, 3, 5));
    }
    Scene {
        id: new_id(),
        name: "Zona de Pouso".into(),
        w,
        h,
        cells,
        tokens: BTreeMap::new(),
        bg: "#101826".into(),
        templates: BTreeMap::new(),
        view: "iso".into(),
        img: Value::Null,
        fog: String::new(),
                        vision: Value::Null,
                        weather: Value::Null, walls: BTreeMap::new(), triggers: BTreeMap::new(), walls_vis: false,
    }
}

impl World {
    pub fn new() -> Self {
        Self::new_with("lancer")
    }

    /// Mundo novo para um sistema. Shadow Ops começa com a cena de exemplo em 2D.
    pub fn new_with(system: &str) -> Self {
        let system = if SYSTEMS.contains(&system) { system } else { "lancer" };
        let mut s = demo_scene();
        if system == "shadowops" {
            s.view = "2d".into();
            s.name = "Doca 12".into();
        }
        if system == "cyberpunk" {
            s = cpr_scene();
        }
        if system == "dnd" {
            s = dnd_scene();
        }
        if system == "dragonage" {
            s = da_scene();
        }
        let id = s.id.clone();
        let mut scenes = BTreeMap::new();
        scenes.insert(id.clone(), s);
        World {
            users: BTreeMap::new(),
            actors: BTreeMap::new(),
            scenes,
            active_scene: id,
            combat: default_combat(),
            chat: Vec::new(),
            clocks: json!([]),
            modules: json!({}),
            accounts: Vec::new(),
            journal: BTreeMap::new(),
            system: system.into(),
            ops: json!({}),
            folders: BTreeMap::new(),
            music: json!({}),
            paused: false,
            director: json!({ "seqs": {}, "run": null }),
        }
    }

    /// Garante consistência depois de carregar do disco.
    pub fn sanitize(&mut self) {
        self.scenes.retain(|_, s| s.w > 0 && s.h > 0 && s.cells.len() == s.w * s.h);
        if self.scenes.is_empty() {
            let s = demo_scene();
            self.scenes.insert(s.id.clone(), s);
        }
        if !self.scenes.contains_key(&self.active_scene) {
            self.active_scene = self.scenes.keys().next().cloned().unwrap_or_default();
        }
        if !self.modules.is_object() {
            self.modules = json!({});
        }
        if !SYSTEMS.contains(&self.system.as_str()) {
            self.system = default_system();
        }
        if !self.music.is_object() {
            self.music = json!({});
        }
        for sc in self.scenes.values_mut() {
            if !sc.fog.is_empty() && sc.fog.len() != sc.w * sc.h {
                sc.fog.clear();
            }
            crate::map::migrate_walls(sc);
        }
        if !self.ops.is_object() {
            self.ops = json!({});
        }
        self.director_sanitize();
        if self.director["run"]["end"].as_u64().map(|e| e < now_ms()).unwrap_or(false) {
            self.director["run"] = Value::Null; // execução que acabou com o servidor fechado
        }
        if !self.clocks.is_array() {
            self.clocks = json!([]);
        }
        if !self.combat.is_object() || !self.combat["list"].is_array() {
            self.combat = default_combat();
        }
    }

    /// Lista de logins sem nada secreto (para a tela de entrada e para os clientes).
    pub fn public_accounts(&self) -> Value {
        Value::Array(self.accounts.iter().map(|a| json!({ "id": a.id, "name": a.name, "role": a.role, "color": a.color })).collect())
    }

    /// Confere login e senha; devolve o usuário correspondente.
    pub fn verify_login(&self, account: &str, password: &str) -> Option<User> {
        let a = self.accounts.iter().find(|a| a.id == account)?;
        if hash_pw(&a.salt, password) == a.hash { Some(a.user()) } else { None }
    }

    /// Fotografia do mundo para um usuário: além do filtro de Mestre/jogador, só leva as notas do
    /// diário que são dele ou que foram compartilhadas.
    pub fn snapshot_for(&self, u: &User) -> Value {
        let mut v = self.snapshot(u.role == Role::Gm);
        if let Some(j) = v["journal"].as_object_mut() {
            j.retain(|_, n| n["shared"].as_bool().unwrap_or(false) || n["owner"] == u.id.as_str());
        }
        if u.role != Role::Gm {
            if let Some(c) = v["chat"].as_array_mut() {
                c.retain(|m| !m["priv"].as_bool().unwrap_or(false) || m["user"] == u.id.as_str());
            }
        }
        if u.role != Role::Gm {
            // Modo Diretor: o jogador só sabe que há uma sequência rodando, nunca os passos
            v["director"] = json!({ "run": crate::director::public_run(&self.director["run"]) });
        }
        if let Some(f) = v["folders"].as_object_mut() {
            f.retain(|k, _| k == &u.id);
        }
        v
    }

    pub fn snapshot(&self, gm: bool) -> Value {
        let mut v = serde_json::to_value(self).unwrap_or(Value::Null);
        v["accounts"] = self.public_accounts(); // nunca envia hash nem sal
        v["now"] = json!(now_ms()); // relógio do servidor (sincroniza a trilha sonora)
        if !gm {
            if let Some(scenes) = v["scenes"].as_object_mut() {
                for (id, s) in scenes.iter_mut() {
                    if let Some(sc) = self.scenes.get(id) {
                        crate::map::strip_scene(s, sc);
                    }
                    if let Some(t) = s["tokens"].as_object_mut() {
                        t.retain(|_, tk| !tk["hidden"].as_bool().unwrap_or(false));
                    }
                }
            }
        }
        v
    }

    /// Cena vinda do Cartógrafo (.omniscene): insere e devolve a versão do Mestre e a dos jogadores
    /// (sem portas secretas nem paredes invisíveis) para o broadcast separado.
    pub fn insert_imported_scene(&mut self, sc: Scene) -> (Value, Value) {
        let (gm, pl) = (scene_value(&sc, true), scene_value(&sc, false));
        self.scenes.insert(sc.id.clone(), sc);
        (gm, pl)
    }

    pub(crate) fn push_chat(&mut self, msg: Value) {
        self.chat.push(msg);
        if self.chat.len() > 250 {
            let cut = self.chat.len() - 250;
            self.chat.drain(0..cut);
        }
    }

    fn owns(&self, u: &User, actor: Option<&String>) -> bool {
        actor
            .and_then(|id| self.actors.get(id))
            .map(|a| a.owner.as_deref() == Some(u.id.as_str()))
            .unwrap_or(false)
    }
    /// Ator do token de uma entrada do combate.
    fn combat_actor(&self, c: &Value) -> Option<String> {
        self.scenes
            .get(c["scene"].as_str().unwrap_or(""))
            .and_then(|sc| sc.tokens.get(c["token"].as_str().unwrap_or("")))
            .and_then(|t| t.actor.clone())
    }
    /// O token da entrada está marcado como morto (ou já saiu da cena)?
    fn combat_dead(&self, c: &Value) -> bool {
        self.scenes
            .get(c["scene"].as_str().unwrap_or(""))
            .and_then(|sc| sc.tokens.get(c["token"].as_str().unwrap_or("")))
            .map(|t| t.conds.iter().any(|x| x == "dead"))
            .unwrap_or(true)
    }

    pub fn apply(&mut self, u: &User, m: &Value) -> Result<Vec<Out>, String> {
        let gm = u.role == Role::Gm;
        let need_gm = || if gm { Ok(()) } else { Err("Apenas o Mestre pode fazer isso".to_string()) };
        let s = |k: &str| m[k].as_str().unwrap_or("").to_string();

        match m["t"].as_str().unwrap_or("") {
            // ---------------------------------------------------------- atores
            "actor.create" => {
                let kind = s("kind");
                // pilot/mech/npc: LANCER · agent/fig: Shadow Ops (agente e figurante)
                if !["pilot", "mech", "npc", "agent", "fig", "edge", "cnpc", "cveh", "dchar", "dmon", "achar", "aadv"].contains(&kind.as_str()) {
                    return Err("Tipo de ator inválido".into());
                }
                if kind == "npc" || kind == "fig" || kind == "cnpc" || kind == "dmon" || kind == "aadv" {
                    need_gm()?;
                }
                let name = trunc(&s("name"), 80);
                let a = Actor {
                    id: new_id(),
                    kind,
                    name: if name.is_empty() { "Sem nome".into() } else { name },
                    owner: if gm { m["owner"].as_str().map(String::from) } else { Some(u.id.clone()) },
                    img: m["img"].as_str().filter(|x| !x.is_empty()).map(String::from),
                    data: if m["data"].is_object() { m["data"].clone() } else { json!({}) },
                };
                let v = json!({ "t": "actor.create", "actor": a, "by": u.id });
                self.actors.insert(a.id.clone(), a);
                Ok(all(v))
            }
            "actor.set" => {
                let id = s("id");
                let path = s("path");
                let a = self.actors.get_mut(&id).ok_or("Ator não encontrado")?;
                if !gm && a.owner.as_deref() != Some(u.id.as_str()) {
                    return Err("Você não controla este ator".into());
                }
                let parts: Vec<&str> = path.split('.').collect();
                match parts[0] {
                    "name" | "img" | "data" => {}
                    "owner" => need_gm()?,
                    _ => return Err("Campo não editável".into()),
                }
                let mut v = serde_json::to_value(&*a).map_err(|e| e.to_string())?;
                set_path(&mut v, &parts, m["value"].clone())?;
                *a = serde_json::from_value(v).map_err(|_| "Valor inválido para o campo".to_string())?;
                Ok(all(json!({ "t": "actor.set", "id": id, "path": path, "value": m["value"] })))
            }
            "actor.delete" => {
                let id = s("id");
                let a = self.actors.get(&id).ok_or("Ator não encontrado")?;
                if !gm && a.owner.as_deref() != Some(u.id.as_str()) {
                    return Err("Você não controla este ator".into());
                }
                self.actors.remove(&id);
                Ok(all(json!({ "t": "actor.delete", "id": id })))
            }

            // ----------------------------------------------------------- cenas
            "scene.create" => {
                need_gm()?;
                let scene = if m["scene"].is_object() {
                    let mut sc: Scene = serde_json::from_value(m["scene"].clone())
                        .map_err(|_| "Arquivo de mapa inválido".to_string())?;
                    if sc.w < 2 || sc.h < 2 || sc.w > MAX_MAP || sc.h > MAX_MAP || sc.cells.len() != sc.w * sc.h {
                        return Err("Arquivo de mapa inválido".into());
                    }
                    sc.id = new_id();
                    sc.tokens.clear();
                    sc.templates.clear();
                    sc.name = trunc(&sc.name, 80);
                    sc
                } else {
                    let w = (m["w"].as_u64().unwrap_or(20) as usize).clamp(4, MAX_MAP);
                    let h = (m["h"].as_u64().unwrap_or(20) as usize).clamp(4, MAX_MAP);
                    let name = trunc(&s("name"), 80);
                    Scene {
                        id: new_id(),
                        name: if name.is_empty() { "Nova cena".into() } else { name },
                        w,
                        h,
                        cells: vec![Cell(0, 0, 0); w * h],
                        tokens: BTreeMap::new(),
                        bg: String::new(), // vazio = céu estrelado (marca 3.0)
                        templates: BTreeMap::new(),
                        view: if s("view") == "2d" { "2d".into() } else { "iso".into() },
                        img: if m["img"].is_object() && m["img"]["url"].as_str().map(|u| u.starts_with("/assets/")).unwrap_or(false) { m["img"].clone() } else { Value::Null },
                        fog: String::new(),
                        vision: Value::Null,
                        weather: Value::Null, walls: BTreeMap::new(), triggers: BTreeMap::new(), walls_vis: false,
                    }
                };
                let v = json!({ "t": "scene.create", "scene": scene, "by": u.id });
                self.scenes.insert(scene.id.clone(), scene);
                Ok(all(v))
            }
            "scene.update" => {
                need_gm()?;
                let id = s("id");
                let sc = self.scenes.get_mut(&id).ok_or("Cena não encontrada")?;
                let mut patch = json!({});
                if let Some(v) = m["patch"]["view"].as_str() {
                    sc.view = if v == "2d" { "2d".into() } else { "iso".into() };
                    patch["view"] = json!(sc.view);
                }
                if let Some(n) = m["patch"]["name"].as_str() {
                    sc.name = trunc(n, 80);
                    patch["name"] = json!(sc.name);
                }
                if m["patch"].get("img").is_some() {
                    let i = &m["patch"]["img"];
                    sc.img = if i.is_object() && i["url"].as_str().map(|u| u.starts_with("/assets/")).unwrap_or(false) { i.clone() } else { Value::Null };
                    patch["img"] = sc.img.clone();
                }
                if let Some(b) = m["patch"]["walls_vis"].as_bool() {
                    sc.walls_vis = b;
                    patch["walls_vis"] = json!(b);
                }
                if let Some(b) = m["patch"]["bg"].as_str() {
                    sc.bg = trunc(b, 16);
                    patch["bg"] = json!(sc.bg);
                }
                for key in ["vision", "weather"] {
                    if let Some(v) = m["patch"].get(key) {
                        let ok = v.is_null() || (v.is_object() && v.to_string().len() <= 1000);
                        if !ok {
                            return Err("Configuração inválida".into());
                        }
                        if key == "vision" { sc.vision = v.clone(); } else { sc.weather = v.clone(); }
                        patch[key] = v.clone();
                    }
                }
                if let Some(f) = m["patch"]["fog"].as_str() {
                    if !f.is_empty() && (f.len() != sc.w * sc.h || f.bytes().any(|c| c != b'0' && c != b'1')) {
                        return Err("Névoa inválida".into());
                    }
                    sc.fog = if f.bytes().all(|c| c == b'0') { String::new() } else { f.to_string() };
                    patch["fog"] = json!(sc.fog);
                }
                Ok(all(json!({ "t": "scene.update", "id": id, "patch": patch })))
            }
            "scene.delete" => {
                need_gm()?;
                let id = s("id");
                if self.scenes.len() <= 1 {
                    return Err("Não é possível apagar a única cena".into());
                }
                self.scenes.remove(&id).ok_or("Cena não encontrada")?;
                let mut outs = all(json!({ "t": "scene.delete", "id": id }));
                if self.active_scene == id {
                    self.active_scene = self.scenes.keys().next().cloned().unwrap_or_default();
                    outs.push(Out(Aud::All, json!({ "t": "scene.activate", "id": self.active_scene })));
                }
                Ok(outs)
            }
            "scene.activate" => {
                need_gm()?;
                let id = s("id");
                if !self.scenes.contains_key(&id) {
                    return Err("Cena não encontrada".into());
                }
                self.active_scene = id.clone();
                Ok(all(json!({ "t": "scene.activate", "id": id })))
            }
            "scene.cells" => {
                need_gm()?;
                let id = s("id");
                let sc = self.scenes.get_mut(&id).ok_or("Cena não encontrada")?;
                let mut done = Vec::new();
                for e in m["edits"].as_array().ok_or("Edição inválida")? {
                    let idx = e[0].as_u64().unwrap_or(u64::MAX) as usize;
                    if idx >= sc.cells.len() {
                        continue;
                    }
                    let c = Cell(
                        (e[1].as_u64().unwrap_or(0) as u8).min(MAX_HEIGHT),
                        e[2].as_u64().unwrap_or(0).min(255) as u8,
                        e[3].as_u64().unwrap_or(0).min(255) as u8,
                    );
                    sc.cells[idx] = c;
                    done.push(json!([idx, c.0, c.1, c.2]));
                }
                Ok(all(json!({ "t": "scene.cells", "id": id, "edits": done })))
            }
            "scene.resize" => {
                need_gm()?;
                let id = s("id");
                let sc = self.scenes.get_mut(&id).ok_or("Cena não encontrada")?;
                let w = (m["w"].as_u64().unwrap_or(sc.w as u64) as usize).clamp(4, MAX_MAP);
                let h = (m["h"].as_u64().unwrap_or(sc.h as u64) as usize).clamp(4, MAX_MAP);
                let mut cells = vec![Cell(0, 0, 0); w * h];
                for y in 0..h.min(sc.h) {
                    for x in 0..w.min(sc.w) {
                        cells[y * w + x] = sc.cells[y * sc.w + x];
                    }
                }
                if !sc.fog.is_empty() {
                    let old = sc.fog.as_bytes();
                    let mut nf = vec![b'0'; w * h];
                    for y in 0..h.min(sc.h) {
                        for x in 0..w.min(sc.w) {
                            nf[y * w + x] = old[y * sc.w + x];
                        }
                    }
                    sc.fog = String::from_utf8(nf).unwrap_or_default();
                }
                // gatilhos guardam células por índice (y·w + x): remapeia pela posição; o que sair do mapa some
                let ow = sc.w;
                sc.triggers.retain(|_, tg| {
                    let cells: Vec<Value> = tg["cells"].as_array().map(|l| l.iter().filter_map(|c| c.as_u64()).filter_map(|c| { let (x, y) = (c as usize % ow, c as usize / ow); (x < w && y < h).then(|| json!(y * w + x)) }).collect()).unwrap_or_default();
                    tg["cells"] = json!(cells);
                    !cells.is_empty()
                });
                sc.cells = cells;
                sc.w = w;
                sc.h = h;
                crate::map::migrate_walls(sc); // paredes fora do novo tamanho somem
                for t in sc.tokens.values_mut() {
                    t.x = t.x.clamp(0, w as i32 - 1);
                    t.y = t.y.clamp(0, h as i32 - 1);
                }
                Ok(vec![
                    Out(Aud::Gm, json!({ "t": "scene.create", "scene": scene_value(sc, true) })),
                    Out(Aud::Players, json!({ "t": "scene.create", "scene": scene_value(sc, false) })),
                ])
            }

            // ---------------------------------------------------------- tokens
            "token.create" => {
                let sid = s("scene");
                let mut tk: Token = serde_json::from_value({
                    let mut v = m["token"].clone();
                    if v.is_object() {
                        v["id"] = json!(new_id());
                    }
                    v
                })
                .map_err(|_| "Token inválido".to_string())?;
                if !gm {
                    if !self.owns(u, tk.actor.as_ref()) {
                        return Err("Você só pode colocar seus próprios atores no mapa".into());
                    }
                    tk.hidden = false;
                }
                let sc = self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?;
                tk.x = tk.x.clamp(0, sc.w as i32 - 1);
                tk.y = tk.y.clamp(0, sc.h as i32 - 1);
                tk.size = tk.size.clamp(0.5, 6.0);
                tk.name = trunc(&tk.name, 80);
                let v = json!({ "t": "token.create", "scene": sid, "token": tk });
                let aud = if tk.hidden { Aud::Gm } else { Aud::All };
                sc.tokens.insert(tk.id.clone(), tk);
                Ok(vec![Out(aud, v)])
            }
            "token.update" => {
                let sid = s("scene");
                let id = s("id");
                let patch = m["patch"].as_object().ok_or("Atualização inválida")?;
                let actor = self
                    .scenes
                    .get(&sid)
                    .and_then(|sc| sc.tokens.get(&id))
                    .ok_or("Token não encontrado")?
                    .actor
                    .clone();
                if !gm {
                    if !self.owns(u, actor.as_ref()) {
                        return Err("Você não controla este token".into());
                    }
                    if patch.keys().any(|k| !["x", "y", "elev", "conds", "acts", "light", "lightc"].contains(&k.as_str())) {
                        return Err("Apenas o Mestre pode alterar isso".into());
                    }
                    if self.paused && (patch.contains_key("x") || patch.contains_key("y")) {
                        return Err("⏸ O Mestre pausou o jogo".into());
                    }
                }
                // Mapa vivo: paredes bloqueiam o jogador e o caminho pode pisar em gatilhos (map.rs)
                let plan = if patch.contains_key("x") || patch.contains_key("y") {
                    let tk = &self.scenes.get(&sid).ok_or("Cena não encontrada")?.tokens[&id];
                    let (w, h) = { let sc = &self.scenes[&sid]; (sc.w as i32, sc.h as i32) };
                    let nx = patch.get("x").and_then(|v| v.as_f64()).map(|v| v as i32).unwrap_or(tk.x).clamp(0, w - 1);
                    let ny = patch.get("y").and_then(|v| v.as_f64()).map(|v| v as i32).unwrap_or(tk.y).clamp(0, h - 1);
                    Some(self.plan_move(&sid, &id, nx, ny, gm && m["force"].as_bool().unwrap_or(false))?)
                } else {
                    None
                };
                let sc = self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?;
                let tk = sc.tokens.get_mut(&id).ok_or("Token não encontrado")?;
                let was_hidden = tk.hidden;
                let mut v = serde_json::to_value(&*tk).map_err(|e| e.to_string())?;
                for (k, val) in patch {
                    if k != "id" {
                        v[k.as_str()] = val.clone();
                    }
                }
                let mut nt: Token = serde_json::from_value(v).map_err(|_| "Atualização inválida".to_string())?;
                nt.x = nt.x.clamp(0, sc.w as i32 - 1);
                nt.y = nt.y.clamp(0, sc.h as i32 - 1);
                nt.size = nt.size.clamp(0.5, 6.0);
                nt.elev = nt.elev.clamp(0, 30);
                if let Some(p) = &plan {
                    nt.x = p.x;
                    nt.y = p.y;
                }
                *tk = nt.clone();
                // Reenvia o patch já saneado.
                let full = serde_json::to_value(&nt).map_err(|e| e.to_string())?;
                let mut clean = json!({});
                for k in patch.keys() {
                    if k != "id" {
                        clean[k.as_str()] = full[k.as_str()].clone();
                    }
                }
                let mut upd = json!({ "t": "token.update", "scene": sid, "id": id, "patch": clean });
                // Alt do Mestre = movimento forçado: os clientes não disparam os efeitos de "se mover"
                if plan.is_some() && gm && m["force"].as_bool().unwrap_or(false) {
                    upd["force"] = json!(true);
                }
                let mut outs = match (was_hidden, nt.hidden) {
                    (false, false) => all(upd),
                    (true, true) => vec![Out(Aud::Gm, upd)],
                    (false, true) => vec![
                        Out(Aud::Gm, upd),
                        Out(Aud::Players, json!({ "t": "token.delete", "scene": sid, "id": id })),
                    ],
                    (true, false) => vec![
                        Out(Aud::Gm, upd),
                        Out(Aud::Players, json!({ "t": "token.create", "scene": sid, "token": nt })),
                    ],
                };
                if let Some(p) = plan.filter(|p| !p.fired.is_empty()) {
                    outs.extend(self.fire_triggers(&sid, &p.fired, Some(&id)));
                }
                Ok(outs)
            }
            "token.delete" => {
                let sid = s("scene");
                let id = s("id");
                let actor = self
                    .scenes
                    .get(&sid)
                    .and_then(|sc| sc.tokens.get(&id))
                    .ok_or("Token não encontrado")?
                    .actor
                    .clone();
                if !gm && !self.owns(u, actor.as_ref()) {
                    return Err("Você não controla este token".into());
                }
                if let Some(sc) = self.scenes.get_mut(&sid) {
                    sc.tokens.remove(&id);
                }
                Ok(all(json!({ "t": "token.delete", "scene": sid, "id": id })))
            }

            // ------------------------------------------------- chat e rolagens
            "chat" => {
                let text = trunc(&s("text"), 2000);
                if text.trim().is_empty() {
                    return Ok(vec![]);
                }
                let msg = json!({
                    "id": new_id(), "ts": now_ms(), "user": u.id, "name": u.name, "color": u.color,
                    "kind": "text", "text": text, "actor": trunc(&s("actor"), 80), "img": trunc(&s("img"), 200),
                    // metadados pequenos (ex.: D&D registra o dano já aplicado de um cartão)
                    "meta": if m["meta"].is_object() && m["meta"].to_string().len() <= 4096 { m["meta"].clone() } else { Value::Null },
                });
                self.push_chat(msg.clone());
                Ok(all(json!({ "t": "chat", "msg": msg })))
            }
            "chat.clear" => {
                need_gm()?;
                self.chat.clear();
                Ok(all(json!({ "t": "chat.clear" })))
            }
            "roll" => {
                let r = dice::roll(&s("expr"), m["acc"].as_i64().unwrap_or(0), m["mode"].as_str().unwrap_or(""))?;
                let msg = json!({
                    "id": new_id(), "ts": now_ms(), "user": u.id, "name": u.name, "color": u.color,
                    "kind": "roll", "label": trunc(&s("label"), 120), "actor": trunc(&s("actor"), 80),
                    "roll": r, "meta": m["meta"], "img": trunc(&s("img"), 200),
                    "priv": m["priv"].as_bool().unwrap_or(false),
                });
                self.push_chat(msg.clone());
                // rolagem secreta: só quem rolou e o Mestre veem
                if msg["priv"].as_bool().unwrap_or(false) {
                    let mut outs = vec![Out(Aud::Gm, json!({ "t": "chat", "msg": msg }))];
                    if !gm {
                        outs.push(Out(Aud::User(u.id.clone()), json!({ "t": "chat", "msg": msg })));
                    }
                    return Ok(outs);
                }
                Ok(all(json!({ "t": "chat", "msg": msg })))
            }
            "target" => Ok(all(json!({ "t": "target", "user": u.id, "scene": s("scene"), "token": m["token"].as_str() }))),
            "ping" => Ok(all(json!({
                "t": "ping", "scene": s("scene"), "x": m["x"], "y": m["y"], "color": u.color, "name": u.name,
                // Mestre com Shift: a câmera de todos vai até o sinal
                "pull": gm && m["pull"].as_bool().unwrap_or(false),
            }))),

            // ------------------------------------------------- áreas de efeito
            "template.create" => {
                let sid = s("scene");
                let sc = self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?;
                if !m["tpl"].is_object() {
                    return Err("Área inválida".into());
                }
                if sc.templates.len() >= 400 {
                    return Err("Muitas áreas e desenhos no mapa — limpe alguns".into());
                }
                let mut tpl = m["tpl"].clone();
                let id = new_id();
                tpl["id"] = json!(id);
                tpl["user"] = json!(u.id);
                tpl["color"] = json!(u.color);
                sc.templates.insert(id, tpl.clone());
                Ok(all(json!({ "t": "template.create", "scene": sid, "tpl": tpl })))
            }
            // Mover, girar ou redimensionar uma área já colocada (dono da área ou Mestre).
            "template.update" => {
                let sid = s("scene");
                let id = s("id");
                let sc = self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?;
                let t = sc.templates.get_mut(&id).ok_or("Área não encontrada")?;
                if !gm && t["user"] != u.id.as_str() {
                    return Err("Esta área não é sua".into());
                }
                let patch = m["patch"].as_object().ok_or("Alteração inválida")?;
                for (k, v) in patch {
                    if ["id", "user", "color"].contains(&k.as_str()) {
                        continue;
                    }
                    t[k.as_str()] = v.clone();
                }
                let tpl = t.clone();
                Ok(all(json!({ "t": "template.update", "scene": sid, "tpl": tpl })))
            }
            "template.delete" => {
                let sid = s("scene");
                let sc = self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?;
                let ids: Vec<String> = match m["id"].as_str() {
                    Some(id) => vec![id.to_string()],
                    // sem id: limpa as do usuário (ou todas, se pedido pelo Mestre)
                    None => sc
                        .templates
                        .iter()
                        .filter(|(_, t)| (gm && m["all"].as_bool().unwrap_or(false)) || t["user"] == u.id.as_str())
                        .map(|(k, _)| k.clone())
                        .collect(),
                };
                let mut gone = Vec::new();
                for id in ids {
                    let own = sc.templates.get(&id).map(|t| t["user"] == u.id.as_str()).unwrap_or(false);
                    if (gm || own) && sc.templates.remove(&id).is_some() {
                        gone.push(id);
                    }
                }
                Ok(all(json!({ "t": "template.delete", "scene": sid, "ids": gone })))
            }

            // ---------------------------------------- relógios e comunicador
            // Estado de operação do Shadow Ops (Alerta, Rastreio, Distância, célula). Só o Mestre altera.
            // Cyberpunk RED: partes pequenas do estado (Tarô de Night City, clima) sem regravar tudo.
            // Pastas da aba de fichas: cada um organiza a própria visão.
            "folders.set" => {
                if !m["value"].is_object() || m["value"].to_string().len() > 64 * 1024 {
                    return Err("Pastas inválidas".into());
                }
                self.folders.insert(u.id.clone(), m["value"].clone());
                Ok(vec![Out(Aud::User(u.id.clone()), json!({ "t": "folders", "value": m["value"] }))])
            }
            "ops.patch" => {
                need_gm()?;
                let key = s("key");
                if !["tarot", "weather", "diag"].contains(&key.as_str()) || m["value"].to_string().len() > 16 * 1024 {
                    return Err("Estado inválido".into());
                }
                if !self.ops.is_object() {
                    self.ops = json!({});
                }
                self.ops[key.as_str()] = m["value"].clone();
                Ok(all(json!({ "t": "ops", "ops": self.ops })))
            }
            "ops.set" => {
                need_gm()?;
                if !m["ops"].is_object() || m["ops"].to_string().len() > 64 * 1024 {
                    return Err("Estado de operação inválido".into());
                }
                self.ops = m["ops"].clone();
                Ok(all(json!({ "t": "ops", "ops": self.ops })))
            }
            // Cyberpunk RED: estado da Rede (arquiteturas NET, Black ICE, posição dos netrunners).
            // Qualquer um na mesa altera, porque o netrunner age nela no próprio turno.
            "net.set" => {
                if !m["net"].is_object() || m["net"].to_string().len() > 256 * 1024 {
                    return Err("Estado da Rede inválido".into());
                }
                if !self.ops.is_object() {
                    self.ops = json!({});
                }
                self.ops["net"] = m["net"].clone();
                Ok(all(json!({ "t": "ops", "ops": self.ops })))
            }
            // ------------------------------------------------ 2.0: mesa
            "music.set" => {
                need_gm()?;
                let mut mu = m["music"].clone();
                if !mu.is_object() || mu["list"].as_array().map(|l| l.len()).unwrap_or(0) > 200 {
                    return Err("Trilha inválida".into());
                }
                if let Some(l) = mu["list"].as_array_mut() {
                    l.retain(|x| x["url"].as_str().map(|u| u.starts_with("/assets/")).unwrap_or(false));
                }
                // ao dar play (ou trocar de faixa / posição), o servidor carimba a hora
                if m["stamp"].as_bool().unwrap_or(false) {
                    mu["at"] = json!(now_ms());
                }
                self.music = mu;
                Ok(all(json!({ "t": "music", "music": self.music, "now": now_ms() })))
            }
            t if t.starts_with("director.") => self.director_op(u, m),
            t if t.starts_with("wall.") || t.starts_with("trigger.") => self.map_op(u, m),
            "pause.set" => {
                need_gm()?;
                self.paused = m["paused"].as_bool().unwrap_or(false);
                Ok(all(json!({ "t": "paused", "paused": self.paused })))
            }
            "show" => {
                // Mostrar aos jogadores: imagem (handout) e/ou texto numa janela para todos.
                need_gm()?;
                let img = s("img");
                if !img.is_empty() && !img.starts_with("/assets/") {
                    return Err("Imagem inválida".into());
                }
                Ok(all(json!({ "t": "show", "title": trunc(&s("title"), 120), "img": img, "text": trunc(&s("text"), 4000), "by": u.name })))
            }
            "clocks.set" => {
                need_gm()?;
                if !m["clocks"].is_array() || m["clocks"].as_array().map(|a| a.len()).unwrap_or(0) > 24 {
                    return Err("Relógios inválidos".into());
                }
                self.clocks = m["clocks"].clone();
                Ok(all(json!({ "t": "clocks", "clocks": self.clocks })))
            }
            "comm" => {
                let text = trunc(&s("text"), 600);
                if text.trim().is_empty() {
                    return Ok(vec![]);
                }
                let who = trunc(&s("actor"), 80);
                let msg = json!({
                    "id": new_id(), "ts": now_ms(), "user": u.id, "name": u.name, "color": u.color,
                    "kind": "text", "text": format!("📡 {text}"), "actor": who, "img": trunc(&s("img"), 200),
                });
                self.push_chat(msg.clone());
                Ok(vec![
                    Out(Aud::All, json!({ "t": "comm", "actor": who, "img": trunc(&s("img"), 200), "text": text, "color": u.color })),
                    Out(Aud::All, json!({ "t": "chat", "msg": msg })),
                ])
            }
            "lockon" => {
                // Ação Lock On: qualquer participante pode marcar (ou consumir) o Lock On de um alvo.
                let sid = s("scene");
                let to = s("to");
                let on = m["on"].as_bool().unwrap_or(true);
                let sc = self.scenes.get_mut(&sid).ok_or("Cena não encontrada")?;
                let tk = sc.tokens.get_mut(&to).ok_or("Alvo não encontrado")?;
                tk.conds.retain(|c| c != "LCK");
                if on {
                    tk.conds.push("LCK".into());
                }
                let aud = || if tk.hidden { Aud::Gm } else { Aud::All };
                let mut outs = vec![Out(aud(), json!({ "t": "token.update", "scene": sid, "id": to, "patch": { "conds": tk.conds } }))];
                if on {
                    outs.push(Out(aud(), json!({ "t": "fx", "kind": "lockon", "scene": sid, "from": m["from"], "to": to })));
                }
                Ok(outs)
            }
            "say" => {
                // Fala de um personagem (boss / NPC importante) para a mesa toda.
                need_gm()?;
                let aid = s("actor");
                let name = self.actors.get(&aid).map(|a| a.name.clone()).ok_or("Ator não encontrado")?;
                let text = trunc(&s("text"), 400);
                if text.trim().is_empty() {
                    return Ok(vec![]);
                }
                let msg = json!({
                    "id": new_id(), "ts": now_ms(), "user": u.id, "name": u.name, "color": u.color,
                    "kind": "text", "text": format!("🎙 “{text}”"), "actor": name, "img": self.actors.get(&aid).and_then(|a| a.img.clone()).unwrap_or_default(),
                });
                self.push_chat(msg.clone());
                Ok(vec![
                    Out(Aud::All, json!({ "t": "say", "actor": aid, "text": text })),
                    Out(Aud::All, json!({ "t": "chat", "msg": msg })),
                ])
            }
            "whisper" => {
                need_gm()?;
                let text = trunc(&s("text"), 400);
                let to = s("to");
                if text.trim().is_empty() || !self.users.contains_key(&to) {
                    return Err("Sussurro inválido".into());
                }
                Ok(vec![Out(Aud::User(to), json!({ "t": "whisper", "text": text }))])
            }
            "fx" => Ok(all(json!({
                "t": "fx", "scene": s("scene"), "from": m["from"], "to": m["to"], "kind": trunc(&s("kind"), 20),
                "hit": m["hit"].as_bool().unwrap_or(true), "crit": m["crit"].as_bool().unwrap_or(false), "text": trunc(&s("text"), 40),
            }))),

            // --------------------------------------------------------- combate
            "combat.set" => {
                need_gm()?;
                if !m["combat"].is_object() || !m["combat"]["list"].is_array() {
                    return Err("Combate inválido".into());
                }
                self.combat = m["combat"].clone();
                Ok(all(json!({ "t": "combat", "combat": self.combat })))
            }
            "combat.acted" => {
                let id = s("id");
                let acted = m["acted"].as_bool().unwrap_or(false);
                let entry = self.combat["list"]
                    .as_array()
                    .and_then(|l| l.iter().find(|c| c["id"] == id.as_str()))
                    .cloned()
                    .ok_or("Combatente não encontrado")?;
                if !gm {
                    let actor = self
                        .scenes
                        .get(entry["scene"].as_str().unwrap_or(""))
                        .and_then(|sc| sc.tokens.get(entry["token"].as_str().unwrap_or("")))
                        .and_then(|t| t.actor.clone());
                    if !self.owns(u, actor.as_ref()) {
                        return Err("Você não controla este combatente".into());
                    }
                }
                if let Some(list) = self.combat["list"].as_array_mut() {
                    for c in list.iter_mut() {
                        if c["id"] == id.as_str() {
                            c["acted"] = json!(acted);
                        }
                    }
                }
                Ok(all(json!({ "t": "combat", "combat": self.combat })))
            }
            "combat.init" => {
                // Iniciativa de um combatente, gravada por quem rolou (o Mestre ou o dono do token).
                // Uma entrada por vez: duas rolagens ao mesmo tempo não se sobrescrevem mais.
                let id = s("id");
                let entry = self.combat["list"]
                    .as_array()
                    .and_then(|l| l.iter().find(|c| c["id"] == id.as_str()))
                    .cloned()
                    .ok_or("Combatente não encontrado")?;
                if !gm && !self.owns(u, self.combat_actor(&entry).as_ref()) {
                    return Err("Você não controla este combatente".into());
                }
                let init = if m["init"].is_number() { m["init"].clone() } else { Value::Null };
                if let Some(list) = self.combat["list"].as_array_mut() {
                    for c in list.iter_mut() {
                        if c["id"] == id.as_str() {
                            c["init"] = init.clone();
                            if m["dex"].is_number() {
                                c["dex"] = m["dex"].clone();
                            }
                        }
                    }
                }
                Ok(all(json!({ "t": "combat", "combat": self.combat })))
            }
            "combat.turn" => {
                // Passa a vez na ordem de iniciativa (maior primeiro; empate pela DES). O Mestre avança,
                // volta ou escolhe quem age; o jogador só encerra o turno do próprio combatente.
                let list: Vec<Value> = self.combat["list"].as_array().cloned().unwrap_or_default();
                if list.is_empty() {
                    return Err("Não há ninguém no combate".into());
                }
                let num = |v: &Value, d: f64| v.as_f64().unwrap_or(d);
                let mut ord: Vec<&Value> = list.iter().collect();
                ord.sort_by(|a, b| {
                    num(&b["init"], -99.0)
                        .partial_cmp(&num(&a["init"], -99.0))
                        .unwrap_or(std::cmp::Ordering::Equal)
                        .then_with(|| num(&b["dex"], 0.0).partial_cmp(&num(&a["dex"], 0.0)).unwrap_or(std::cmp::Ordering::Equal))
                        .then_with(|| a["id"].as_str().unwrap_or("").cmp(b["id"].as_str().unwrap_or("")))
                });
                let cur_now = self.combat["cur"].as_str().unwrap_or("").to_string();
                let idx = ord.iter().position(|c| c["id"] == cur_now.as_str());
                if !gm {
                    let mine = idx.map(|i| self.owns(u, self.combat_actor(ord[i]).as_ref())).unwrap_or(false);
                    if !mine || m["from"].as_str() != Some(cur_now.as_str()) {
                        return Err("Não é a sua vez".into());
                    }
                }
                let round_now = self.combat["round"].as_i64().unwrap_or(1).max(1);
                let n = ord.len() as i64;
                let backward = gm && !m["cur"].is_string() && m["dir"].as_i64() == Some(-1);
                let (next, round) = if gm && m["cur"].is_string() {
                    let c = s("cur");
                    if !ord.iter().any(|x| x["id"] == c.as_str()) {
                        return Err("Combatente não encontrado".into());
                    }
                    (c, m["round"].as_i64().unwrap_or(round_now).max(1))
                } else {
                    let dir: i64 = if gm && m["dir"].as_i64() == Some(-1) { -1 } else { 1 };
                    let mut i = idx.map(|x| x as i64).unwrap_or(-1);
                    let mut round = round_now;
                    let mut found = String::new();
                    for _ in 0..n {
                        i += dir;
                        if i >= n {
                            i = 0;
                            round += 1;
                        } else if i < 0 {
                            i = n - 1;
                            round = (round - 1).max(1);
                        }
                        let c = ord[i as usize];
                        // quem está morto não age
                        if !self.combat_dead(c) {
                            found = c["id"].as_str().unwrap_or("").to_string();
                            break;
                        }
                    }
                    if found.is_empty() {
                        found = ord[0]["id"].as_str().unwrap_or("").to_string();
                    }
                    (found, round)
                };
                let new_round = round > round_now;
                if let Some(l) = self.combat["list"].as_array_mut() {
                    for c in l.iter_mut() {
                        if new_round {
                            c["acted"] = json!(false);
                        } else if !backward && !cur_now.is_empty() && c["id"] == cur_now.as_str() && next != cur_now {
                            // quem passou a vez já agiu nesta rodada (voltar o turno não marca)
                            c["acted"] = json!(true);
                        }
                        if c["id"] == next.as_str() {
                            c["acted"] = json!(false);
                        }
                    }
                }
                self.combat["cur"] = json!(next);
                self.combat["round"] = json!(round);
                self.combat["active"] = json!(true);
                Ok(all(json!({ "t": "combat", "combat": self.combat })))
            }

            // -------------------------------------------------------- usuários
            // ---------------------------------------------------------- diário
            "journal.set" => {
                let id = s("id");
                let title = trunc(s("title").trim(), 80);
                let text = trunc(&s("text"), 20_000);
                let shared = m["shared"].as_bool().unwrap_or(false);
                let img = s("img");
                let img = if img.starts_with("/assets/") { trunc(&img, 200) } else { String::new() };
                let (nid, was_shared) = match self.journal.get(&id) {
                    Some(n) => {
                        if n["owner"] != u.id.as_str() {
                            return Err("Só o autor pode editar esta nota".into());
                        }
                        (id.clone(), n["shared"].as_bool().unwrap_or(false))
                    }
                    None => {
                        if self.journal.values().filter(|n| n["owner"] == u.id.as_str()).count() >= 200 {
                            return Err("Você já tem muitas notas — apague algumas".into());
                        }
                        (new_id(), false)
                    }
                };
                let note = json!({
                    "id": nid, "owner": u.id, "author": u.name, "color": u.color,
                    "title": if title.is_empty() { "Sem título".to_string() } else { title },
                    "text": text, "shared": shared, "ts": now_ms(), "img": img,
                });
                self.journal.insert(nid.clone(), note.clone());
                let set = json!({ "t": "journal.set", "note": note });
                Ok(if shared {
                    all(set)
                } else if was_shared {
                    // deixou de ser compartilhada: some para os outros, continua para o autor
                    vec![Out(Aud::All, json!({ "t": "journal.delete", "id": nid })), Out(Aud::User(u.id.clone()), set)]
                } else {
                    vec![Out(Aud::User(u.id.clone()), set)]
                })
            }
            "journal.delete" => {
                let id = s("id");
                let n = self.journal.get(&id).ok_or("Nota não encontrada")?;
                let own = n["owner"] == u.id.as_str();
                if !own && !(gm && n["shared"].as_bool().unwrap_or(false)) {
                    return Err("Só o autor pode apagar esta nota".into());
                }
                self.journal.remove(&id);
                Ok(all(json!({ "t": "journal.delete", "id": id })))
            }

            "account.set" => {
                need_gm()?;
                let name = trunc(s("name").trim(), 32);
                let pw = s("password");
                let role = if s("role") == "gm" { Role::Gm } else { Role::Player };
                let color = trunc(&s("color"), 16);
                if name.is_empty() {
                    return Err("Dê um nome ao login".into());
                }
                let id = s("id");
                let acc = if let Some(a) = self.accounts.iter_mut().find(|a| a.id == id) {
                    a.name = name;
                    a.role = role;
                    if !color.is_empty() {
                        a.color = color;
                    }
                    if !pw.is_empty() {
                        a.salt = new_id();
                        a.hash = hash_pw(&a.salt, &pw);
                    }
                    a.clone()
                } else {
                    if pw.chars().count() < 4 {
                        return Err("A senha precisa ter pelo menos 4 caracteres".into());
                    }
                    if self.accounts.len() >= 40 {
                        return Err("Muitos logins".into());
                    }
                    let salt = new_id();
                    let a = Account { id: new_id(), name, role, color, hash: hash_pw(&salt, &pw), salt };
                    self.accounts.push(a.clone());
                    a
                };
                if !self.accounts.iter().any(|a| a.role == Role::Gm) {
                    // Sem login de Mestre ninguém conseguiria administrar a mesa: desfaz.
                    self.accounts.retain(|a| a.id != acc.id);
                    return Err("Crie primeiro o login do Mestre".into());
                }
                let user = acc.user();
                self.users.insert(user.id.clone(), user.clone());
                Ok(vec![
                    Out(Aud::All, json!({ "t": "accounts", "accounts": self.public_accounts() })),
                    Out(Aud::All, json!({ "t": "user", "user": user })),
                ])
            }
            "account.delete" => {
                need_gm()?;
                let id = s("id");
                let left: Vec<&Account> = self.accounts.iter().filter(|a| a.id != id).collect();
                if !left.is_empty() && !left.iter().any(|a| a.role == Role::Gm) {
                    return Err("Não dá para apagar o único login de Mestre enquanto houver outros logins".into());
                }
                self.accounts.retain(|a| a.id != id);
                Ok(all(json!({ "t": "accounts", "accounts": self.public_accounts() })))
            }
            "user.update" => {
                let me = self.users.get_mut(&u.id).ok_or("Usuário não encontrado")?;
                if let Some(n) = m["name"].as_str() {
                    let n = trunc(n.trim(), 32);
                    if !n.is_empty() {
                        me.name = n;
                    }
                }
                if let Some(c) = m["color"].as_str() {
                    me.color = trunc(c, 16);
                }
                Ok(all(json!({ "t": "user", "user": me })))
            }

            other => Err(format!("Operação desconhecida: {other}")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cena_nova_nasce_com_ceu() {
        let mut w = World::new();
        let gm = User { id: "gm1".into(), name: "Mestre".into(), color: "#fff".into(), role: Role::Gm };
        let outs = w.apply(&gm, &json!({ "t": "scene.create", "name": "X" })).unwrap();
        let id = outs[0].1["scene"]["id"].as_str().unwrap().to_string();
        assert_eq!(w.scenes[&id].bg, "", "cena nova usa o céu (bg vazio)");
    }

    #[test]
    fn walls_vis_liga_e_desliga() {
        let mut w = World::new();
        let gm = User { id: "gm1".into(), name: "Mestre".into(), color: "#fff".into(), role: Role::Gm };
        let pl = User { id: "p1".into(), name: "Ana".into(), color: "#fff".into(), role: Role::Player };
        let id = w.active_scene.clone();
        assert!(!w.scenes[&id].walls_vis, "padrão: jogadores não veem as paredes");
        w.apply(&gm, &json!({ "t": "scene.update", "id": &id, "patch": { "walls_vis": true } })).unwrap();
        assert!(w.scenes[&id].walls_vis);
        assert!(w.apply(&pl, &json!({ "t": "scene.update", "id": &id, "patch": { "walls_vis": false } })).is_err());
        let mut v = serde_json::to_value(&w.scenes[&id]).unwrap();
        v.as_object_mut().unwrap().remove("walls_vis");
        let sc: Scene = serde_json::from_value(v).unwrap();
        assert!(!sc.walls_vis, "cena antiga sem o campo");
    }

    #[test]
    fn mapa_ate_100() {
        let mut w = World::new();
        let gm = User { id: "gm1".into(), name: "Mestre".into(), color: "#fff".into(), role: Role::Gm };
        let id = w.active_scene.clone();
        w.apply(&gm, &json!({ "t": "scene.resize", "id": &id, "w": 100, "h": 100 })).unwrap();
        assert_eq!((w.scenes[&id].w, w.scenes[&id].h, w.scenes[&id].cells.len()), (100, 100, 10000));
        w.apply(&gm, &json!({ "t": "scene.resize", "id": &id, "w": 150, "h": 100 })).unwrap();
        assert_eq!(w.scenes[&id].w, 100);
    }
}
