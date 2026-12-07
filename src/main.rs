//! OMNI VTT — servidor de sessão para jogar em LAN.
//!
//! O anfitrião roda este executável; todos (inclusive o anfitrião) entram pelo navegador.
//! O estado do jogo vive aqui, é salvo em `data/world.json` e sincronizado por WebSocket.

mod dice;
mod director;
mod map;
mod omniscene;
mod world;

use axum::{
    body::Bytes,
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        ConnectInfo, DefaultBodyLimit, Path, State,
    },
    http::{header, HeaderMap, StatusCode, Uri},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use futures_util::{SinkExt, StreamExt};
use rust_embed::RustEmbed;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    net::SocketAddr,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};
use tokio::sync::broadcast;
use world::{new_id, Aud, Out, Role, User, World};

#[derive(RustEmbed)]
#[folder = "web/"]
struct Web;

/// Uma mesa (campanha). Cada mesa tem o seu próprio mundo salvo em data/tables/<id>/world.json.
#[derive(Clone, serde::Serialize, serde::Deserialize)]
struct Table {
    id: String,
    name: String,
    /// Sistema de jogo: "lancer" ou "shadowops".
    #[serde(default = "lancer_sys")]
    system: String,
    /// D&D 5e: edição das regras da mesa ("2014" ou "2024").
    #[serde(default, skip_serializing_if = "String::is_empty")]
    edition: String,
}

fn lancer_sys() -> String {
    "lancer".into()
}

#[derive(Default, serde::Serialize, serde::Deserialize)]
struct Tables {
    active: String,
    list: Vec<Table>,
}

fn load_world(path: &std::path::Path) -> World {
    let mut world = match std::fs::read(path) {
        Ok(bytes) => match serde_json::from_slice::<World>(&bytes) {
            Ok(w) => w,
            Err(e) => {
                let bak = path.with_file_name(format!("world.corrompido.{}.json", new_id()));
                let _ = std::fs::copy(path, &bak);
                eprintln!("AVISO: {} ilegível ({e}). Cópia salva em {}. Iniciando mundo novo.", path.display(), bak.display());
                World::new()
            }
        },
        Err(_) => World::new(),
    };
    world.sanitize();
    world
}

struct App {
    tables: Mutex<Tables>,
    /// Muda a cada troca de mesa: conexões da mesa anterior são encerradas.
    epoch: AtomicU64,
    world: Mutex<World>,
    tx: broadcast::Sender<Arc<(Aud, String)>>,
    online: Mutex<HashMap<String, usize>>,
    gm_password: Option<String>,
    data_dir: PathBuf,
    dirty: AtomicBool,
    port: u16,
    /// Download dos pacotes (jb2a, psfx): { running, total, done, failed, msg } por pacote.
    packs: Mutex<HashMap<String, Value>>,
}

impl App {
    fn cast(&self, aud: Aud, v: Value) {
        let _ = self.tx.send(Arc::new((aud, v.to_string())));
    }

    fn presence(&self) {
        let ids: Vec<String> = self.online.lock().unwrap().keys().cloned().collect();
        self.cast(Aud::All, json!({ "t": "presence", "online": ids }));
    }

    fn table_path(&self, id: &str) -> PathBuf {
        self.data_dir.join("tables").join(id).join("world.json")
    }

    fn write_tables(&self, t: &Tables) {
        if let Ok(bytes) = serde_json::to_vec_pretty(t) {
            let _ = std::fs::write(self.data_dir.join("tables.json"), bytes);
        }
    }

    /// Grava o mundo ativo de forma síncrona (usado na troca de mesa, já com as travas em mãos).
    fn save_now(&self, w: &World, id: &str) {
        let path = self.table_path(id);
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        if let Ok(bytes) = serde_json::to_vec(w) {
            let tmp = path.with_extension("json.tmp");
            if std::fs::write(&tmp, bytes).is_ok() {
                let _ = std::fs::rename(&tmp, &path);
            }
        }
    }

    async fn save(&self) {
        let (bytes, path) = {
            let w = self.world.lock().unwrap();
            let id = self.tables.lock().unwrap().active.clone();
            (serde_json::to_vec(&*w).unwrap_or_default(), self.table_path(&id))
        };
        if bytes.is_empty() {
            return;
        }
        if let Some(dir) = path.parent() {
            let _ = tokio::fs::create_dir_all(dir).await;
        }
        let tmp = path.with_extension("json.tmp");
        if tokio::fs::write(&tmp, bytes).await.is_ok() {
            let _ = tokio::fs::rename(&tmp, &path).await;
        }
    }
}

fn lan_urls(port: u16) -> Vec<String> {
    let mut out = Vec::new();
    if let Ok(ifs) = local_ip_address::list_afinet_netifas() {
        for (_, ip) in ifs {
            if let std::net::IpAddr::V4(v4) = ip {
                if !v4.is_loopback() && !v4.is_link_local() {
                    out.push(format!("http://{v4}:{port}"));
                }
            }
        }
    }
    out.sort();
    out.dedup();
    out
}

/// Abre a mesa em uma janela própria de aplicativo (Edge em modo app, sem barra de navegador).
/// Se o Edge não existir, cai para o navegador padrão.
fn open_window(url: &str) {
    #[cfg(windows)]
    {
        use std::process::Command;
        for edge in [
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        ] {
            if std::path::Path::new(edge).exists()
                && Command::new(edge)
                    .arg(format!("--app={url}"))
                    .arg("--window-size=1600,950")
                    .spawn()
                    .is_ok()
            {
                return;
            }
        }
        let _ = Command::new("cmd").args(["/C", "start", "", url]).spawn();
    }
    #[cfg(not(windows))]
    println!("Abra no navegador: {url}");
}

#[tokio::main]
async fn main() {
    let mut port: u16 = 7777;
    let mut gm_password: Option<String> = None;
    // Por padrão os dados ficam numa pasta "data" ao lado do executável.
    let mut data_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join("data")))
        .unwrap_or_else(|| PathBuf::from("data"));
    let mut open_browser = true;
    let mut reset_logins = false;
    let mut args = std::env::args().skip(1);
    while let Some(a) = args.next() {
        match a.as_str() {
            "--port" | "-p" => port = args.next().and_then(|v| v.parse().ok()).unwrap_or(port),
            "--gm-password" => gm_password = args.next().filter(|p| !p.is_empty()),
            "--data" => data_dir = args.next().map(PathBuf::from).unwrap_or(data_dir),
            "--no-open" => open_browser = false,
            // Esqueceu a senha do Mestre: apaga os logins da mesa ativa (volta à entrada livre).
            "--reset-logins" => reset_logins = true,
            // Jogador: só abre a janela apontando para o PC do Mestre.
            "--join" => {
                let host = args.next().unwrap_or_default();
                if host.is_empty() {
                    eprintln!("Uso: OmniVTT --join IP[:PORTA]   (ex.: --join 192.168.0.10)");
                    return;
                }
                let host = if host.contains(':') { host } else { format!("{host}:7777") };
                open_window(&format!("http://{host}"));
                return;
            }
            "--help" | "-h" => {
                println!("OmniVTT                     inicia a sessão (Mestre) e abre a mesa");
                println!("OmniVTT --join IP[:PORTA]   entra na sessão de outro PC (jogador)");
                println!("opções: [--port 7777] [--data PASTA] [--no-open] [--reset-logins]");
                return;
            }
            _ => eprintln!("Argumento ignorado: {a}"),
        }
    }

    std::fs::create_dir_all(data_dir.join("assets")).expect("não foi possível criar a pasta de dados");
    // Mesas: carrega o registro (ou cria, migrando o mundo antigo de data/world.json).
    let tables_file = data_dir.join("tables.json");
    let mut tables: Tables = std::fs::read(&tables_file).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    if tables.list.is_empty() {
        let id = "principal".to_string();
        let dir = data_dir.join("tables").join(&id);
        let _ = std::fs::create_dir_all(&dir);
        let old = data_dir.join("world.json");
        if old.exists() && !dir.join("world.json").exists() {
            let _ = std::fs::rename(&old, dir.join("world.json"));
        }
        tables.list.push(Table { id: id.clone(), name: "Mesa principal".into(), system: lancer_sys(), edition: String::new() });
        tables.active = id;
    }
    if !tables.list.iter().any(|t| t.id == tables.active) {
        tables.active = tables.list[0].id.clone();
    }
    let mut world = load_world(&data_dir.join("tables").join(&tables.active).join("world.json"));
    if reset_logins {
        world.accounts.clear();
        println!("Logins da mesa ativa apagados: a entrada voltou a ser livre.");
    }
    if let Ok(bytes) = serde_json::to_vec_pretty(&tables) {
        let _ = std::fs::write(&tables_file, bytes);
    }

    let (tx, _) = broadcast::channel(1024);
    let app = Arc::new(App {
        tables: Mutex::new(tables),
        epoch: AtomicU64::new(0),
        world: Mutex::new(world),
        tx,
        online: Mutex::new(HashMap::new()),
        gm_password,
        data_dir,
        dirty: AtomicBool::new(false),
        port,
        packs: Mutex::new(HashMap::new()),
    });

    // Salvamento automático.
    {
        let app = app.clone();
        tokio::spawn(async move {
            loop {
                tokio::time::sleep(Duration::from_secs(2)).await;
                if app.dirty.swap(false, Ordering::Relaxed) {
                    app.save().await;
                }
            }
        });
    }
    // Modo Diretor: avança a sequência em andamento (passos com hora marcada).
    {
        let app = app.clone();
        tokio::spawn(async move {
            loop {
                tokio::time::sleep(Duration::from_millis(50)).await;
                let outs = {
                    let mut w = app.world.lock().unwrap();
                    if !w.director["run"].is_object() {
                        continue;
                    }
                    w.director_tick(world::now_ms())
                };
                if !outs.is_empty() {
                    for Out(aud, v) in outs {
                        app.cast(aud, v);
                    }
                    app.dirty.store(true, Ordering::Relaxed);
                }
            }
        });
    }
    // Salva ao fechar com Ctrl+C.
    {
        let app = app.clone();
        tokio::spawn(async move {
            if tokio::signal::ctrl_c().await.is_ok() {
                app.save().await;
                println!("\nMundo salvo. Até a próxima missão.");
                std::process::exit(0);
            }
        });
    }

    let router = Router::new()
        .route("/ws", get(ws_handler))
        .route("/api/info", get(info))
        .route("/api/upload", post(upload).layer(DefaultBodyLimit::max(80 * 1024 * 1024)))
        .route("/api/import/omniscene", post(import_omniscene).layer(DefaultBodyLimit::max(80 * 1024 * 1024)))
        .route("/api/modules", post(set_modules))
        .route("/api/tables", post(tables_api))
        .route("/api/book", post(book).layer(DefaultBodyLimit::max(300 * 1024 * 1024)))
        .route("/api/library", get(library_list).post(library_add).layer(DefaultBodyLimit::max(300 * 1024 * 1024)))
        .route("/api/library/delete", post(library_del))
        .route("/assets/:name", get(asset))
        .route("/api/dnd/:name", get(dnd_data))
        .route("/api/da/:name", get(da_data))
        .route("/api/pack/:name", get(pack_status).post(pack_start))
        .route("/packs/:name/*path", get(pack_file))
        .fallback(static_file)
        .layer(DefaultBodyLimit::max(12 * 1024 * 1024))
        .with_state(app.clone());

    let listener = match tokio::net::TcpListener::bind(("0.0.0.0", port)).await {
        Ok(l) => l,
        Err(e) => {
            // Provavelmente a sessão já está aberta neste PC: só reabre a janela.
            eprintln!("Porta {port} em uso ({e}). Se a sessão já está rodando, reabrindo a janela; senão use --port OUTRA_PORTA.");
            if open_browser {
                open_window(&format!("http://localhost:{port}"));
            }
            return;
        }
    };

    let local = format!("http://localhost:{port}");
    println!("==============================================");
    println!("  OMNI VTT  //  sessão iniciada");
    println!("==============================================");
    println!("  Você (Mestre):   {local}");
    for u in lan_urls(port) {
        println!("  Jogadores (LAN): {u}");
    }
    println!("  Dados salvos em: {}", app.data_dir.display());
    println!("  Ctrl+C para encerrar.");
    println!("==============================================");

    if open_browser {
        open_window(&local);
    }

    if let Err(e) = axum::serve(listener, router.into_make_service_with_connect_info::<SocketAddr>()).await {
        eprintln!("Erro no servidor: {e}");
    }
}

// ------------------------------------------------------------------ HTTP

async fn static_file(uri: Uri) -> Response {
    let p = uri.path().trim_start_matches('/');
    let p = if p.is_empty() { "index.html" } else { p };
    match Web::get(p) {
        Some(f) => {
            let mime = mime_guess::from_path(p).first_or_octet_stream();
            (
                [
                    (header::CONTENT_TYPE, mime.as_ref().to_string()),
                    (header::CACHE_CONTROL, "no-cache".to_string()),
                ],
                f.data.into_owned(),
            )
                .into_response()
        }
        None => (StatusCode::NOT_FOUND, "404").into_response(),
    }
}

async fn info(State(app): State<Arc<App>>, ConnectInfo(addr): ConnectInfo<SocketAddr>) -> Json<Value> {
    let host = addr.ip().is_loopback();
    let (modules, accounts) = {
        let w = app.world.lock().unwrap();
        (w.modules.clone(), w.public_accounts())
    };
    let t = app.tables.lock().unwrap();
    let mesa = t.list.iter().find(|x| x.id == t.active).cloned();
    Json(json!({
        "urls": lan_urls(app.port), "port": app.port, "version": env!("CARGO_PKG_VERSION"), "modules": modules, "host": host,
        "mesa": mesa, "accounts": accounts,
        // a lista completa de mesas só interessa ao anfitrião
        "tables": if host { json!(t.list) } else { json!([]) },
    }))
}

/// Gerencia as mesas (criar, abrir, renomear, apagar). Só a partir do computador anfitrião.
async fn tables_api(State(app): State<Arc<App>>, ConnectInfo(addr): ConnectInfo<SocketAddr>, Json(body): Json<Value>) -> Result<Json<Value>, (StatusCode, String)> {
    if !addr.ip().is_loopback() {
        return Err((StatusCode::FORBIDDEN, "Apenas o computador anfitrião gerencia as mesas".into()));
    }
    let bad = |m: &str| (StatusCode::BAD_REQUEST, m.to_string());
    let id = body["id"].as_str().unwrap_or("").to_string();
    let name: String = body["name"].as_str().unwrap_or("").trim().chars().take(60).collect();
    let mut reload = false;
    let mut created = String::new();
    let mut mods = Value::Null;
    {
        // ordem das travas: mundo primeiro, depois o registro de mesas (igual ao salvamento)
        let mut w = app.world.lock().unwrap();
        let mut t = app.tables.lock().unwrap();
        match body["action"].as_str().unwrap_or("") {
            "create" => {
                if name.is_empty() {
                    return Err(bad("Dê um nome à mesa"));
                }
                if t.list.len() >= 50 {
                    return Err(bad("Muitas mesas"));
                }
                let sys = body["system"].as_str().filter(|x| world::SYSTEMS.contains(x)).unwrap_or("lancer").to_string();
                let nid = new_id();
                let mut nw = World::new_with(&sys);
                let edition = if sys == "dnd" { body["edition"].as_str().filter(|e| ["2014", "2024"].contains(e)).unwrap_or("2024").to_string() } else { String::new() };
                if !edition.is_empty() {
                    nw.ops["edition"] = json!(edition);
                }
                // módulos escolhidos na criação do mundo
                if let Some(obj) = body["modules"].as_object() {
                    for (k, v) in obj {
                        if k.len() <= 40 && v.is_boolean() {
                            nw.modules[k.as_str()] = v.clone();
                        }
                    }
                }
                app.save_now(&nw, &nid);
                created = nid.clone();
                t.list.push(Table { id: nid, name, system: sys, edition });
            }
            "modget" => {
                if !t.list.iter().any(|x| x.id == id) {
                    return Err(bad("Mesa não encontrada"));
                }
                mods = if t.active == id { w.modules.clone() } else { load_world(&app.table_path(&id)).modules };
            }
            "modules" => {
                // módulos de um mundo (aberto ou não), pela aba Mundos da tela inicial
                if !t.list.iter().any(|x| x.id == id) {
                    return Err(bad("Mesa não encontrada"));
                }
                let Some(obj) = body["modules"].as_object() else {
                    return Err(bad("Formato inválido"));
                };
                let set = |m: &mut Value| {
                    for (k, v) in obj {
                        if k.len() <= 40 && v.is_boolean() {
                            m[k.as_str()] = v.clone();
                        }
                    }
                };
                if t.active == id {
                    set(&mut w.modules);
                    app.dirty.store(true, Ordering::Relaxed);
                    app.cast(Aud::All, json!({ "t": "modules", "modules": w.modules }));
                } else {
                    let mut ow = load_world(&app.table_path(&id));
                    set(&mut ow.modules);
                    app.save_now(&ow, &id);
                }
            }
            "rename" => {
                let tb = t.list.iter_mut().find(|x| x.id == id).ok_or(bad("Mesa não encontrada"))?;
                if name.is_empty() {
                    return Err(bad("Dê um nome à mesa"));
                }
                tb.name = name;
            }
            "open" => {
                if !t.list.iter().any(|x| x.id == id) {
                    return Err(bad("Mesa não encontrada"));
                }
                if t.active != id {
                    app.save_now(&w, &t.active);
                    *w = load_world(&app.table_path(&id));
                    t.active = id;
                    app.epoch.fetch_add(1, Ordering::SeqCst);
                    app.online.lock().unwrap().clear();
                    reload = true;
                }
            }
            "delete" => {
                if t.active == id {
                    return Err(bad("Não dá para apagar a mesa que está aberta"));
                }
                if !t.list.iter().any(|x| x.id == id) {
                    return Err(bad("Mesa não encontrada"));
                }
                t.list.retain(|x| x.id != id);
                // Não apaga de verdade: move para data/mesas_apagadas, de onde dá para recuperar.
                let trash = app.data_dir.join("mesas_apagadas");
                let _ = std::fs::create_dir_all(&trash);
                let _ = std::fs::rename(app.data_dir.join("tables").join(&id), trash.join(format!("{id}-{}", new_id())));
            }
            _ => return Err(bad("Ação desconhecida")),
        }
        app.write_tables(&t);
    }
    if reload {
        app.dirty.store(false, Ordering::Relaxed);
        app.cast(Aud::All, json!({ "t": "reload" }));
    }
    let t = app.tables.lock().unwrap();
    Ok(Json(json!({ "tables": t.list, "active": t.active, "created": created, "modules": mods })))
}

/// Liga/desliga módulos. Só aceito a partir do próprio computador anfitrião.
async fn set_modules(State(app): State<Arc<App>>, ConnectInfo(addr): ConnectInfo<SocketAddr>, Json(body): Json<Value>) -> Result<Json<Value>, (StatusCode, String)> {
    if !addr.ip().is_loopback() {
        return Err((StatusCode::FORBIDDEN, "Apenas o computador anfitrião gerencia os módulos".into()));
    }
    let Some(obj) = body.as_object() else {
        return Err((StatusCode::BAD_REQUEST, "Formato inválido".into()));
    };
    let modules = {
        let mut w = app.world.lock().unwrap();
        for (k, v) in obj {
            if k.len() <= 40 && v.is_boolean() {
                w.modules[k.as_str()] = v.clone();
            }
        }
        w.modules.clone()
    };
    app.dirty.store(true, Ordering::Relaxed);
    app.cast(Aud::All, json!({ "t": "modules", "modules": modules }));
    Ok(Json(json!({ "modules": modules })))
}

/// Cena do Cartógrafo (.omniscene v1): só o Mestre; grava a imagem em data/assets/ e manda a cena ao Mestre e,
/// filtrada (sem portas secretas nem paredes invisíveis), aos jogadores. Contrato: docs/contracts/omniscene-v1.md.
async fn import_omniscene(State(app): State<Arc<App>>, ConnectInfo(addr): ConnectInfo<SocketAddr>, headers: HeaderMap, body: Bytes) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let err = |(code, msg): (u16, String)| (StatusCode::from_u16(code).unwrap_or(StatusCode::BAD_REQUEST), Json(json!({ "error": msg })));
    // senhas com acento chegam em percent-encoding (X-Omni-Enc: uri), porque o navegador só manda ASCII em cabeçalhos
    let enc = headers.get("x-omni-enc").map(|v| v.as_bytes() == b"uri").unwrap_or(false);
    let hv = |k: &str| headers.get(k).map(|v| omniscene::header_text(v.as_bytes(), enc)).unwrap_or_default();
    let hdr = omniscene::Hdr { account: hv("x-omni-account"), password: hv("x-omni-password"), gm_password: hv("x-omni-gm-password") };
    // o hash da senha (20 mil rodadas) roda fora da trava do mundo; falha espera como o login do WebSocket
    let accounts = app.world.lock().unwrap().accounts.clone();
    let (gm_pw, loopback) = (app.gm_password.clone(), addr.ip().is_loopback());
    let auth = tokio::task::spawn_blocking(move || omniscene::authorize(&accounts, gm_pw.as_deref(), &hdr, loopback))
        .await
        .unwrap_or_else(|_| Err((500, "Falha interna ao conferir a senha.".into())));
    if let Err(e) = auth {
        tokio::time::sleep(Duration::from_millis(600)).await;
        return Err(err(e));
    }
    let v: Value = serde_json::from_slice(&body).map_err(|_| err((400, "Arquivo .omniscene inválido (JSON).".into())))?;
    let mut b = omniscene::build(&v).map_err(err)?;
    let asset = format!("{}{}.{}", new_id(), new_id(), b.ext);
    let dir = app.data_dir.join("assets");
    let _ = tokio::fs::create_dir_all(&dir).await;
    tokio::fs::write(dir.join(&asset), &b.bytes).await.map_err(|e| err((500, e.to_string())))?;
    b.scene.img["url"] = json!(format!("/assets/{asset}"));
    let (sid, name, walls) = (b.scene.id.clone(), b.scene.name.clone(), b.scene.walls.len());
    let (gm_scene, pl_scene) = app.world.lock().unwrap().insert_imported_scene(b.scene);
    app.dirty.store(true, Ordering::Relaxed);
    app.cast(Aud::Gm, json!({ "t": "scene.create", "scene": gm_scene }));
    app.cast(Aud::Players, json!({ "t": "scene.create", "scene": pl_scene }));
    Ok(Json(json!({ "ok": true, "sceneId": sid, "name": name, "wallCount": walls, "warnings": b.warnings })))
}

async fn upload(State(app): State<Arc<App>>, headers: HeaderMap, body: Bytes) -> Result<Json<Value>, (StatusCode, String)> {
    let ct = headers.get(header::CONTENT_TYPE).and_then(|v| v.to_str().ok()).unwrap_or("");
    let ext = match ct {
        "image/png" => "png",
        "image/jpeg" => "jpg",
        "image/webp" => "webp",
        "image/gif" => "gif",
        "audio/mpeg" | "audio/mp3" => "mp3",
        "audio/ogg" => "ogg",
        "audio/wav" | "audio/x-wav" | "audio/wave" => "wav",
        "audio/webm" => "webm",
        "audio/mp4" | "audio/x-m4a" | "audio/aac" => "m4a",
        "audio/flac" | "audio/x-flac" => "flac",
        _ => return Err((StatusCode::UNSUPPORTED_MEDIA_TYPE, "Envie PNG, JPG, WEBP, GIF ou áudio (MP3, OGG, WAV, M4A, FLAC)".into())),
    };
    if body.is_empty() {
        return Err((StatusCode::BAD_REQUEST, "Arquivo vazio".into()));
    }
    let name = format!("{}{}.{ext}", new_id(), new_id());
    tokio::fs::write(app.data_dir.join("assets").join(&name), &body)
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    Ok(Json(json!({ "url": format!("/assets/{name}") })))
}

/// Livro de regras em PDF de um sistema (ex.: cyberpunkred.pdf), guardado em data/assets.
/// Fica fora do executável: cada anfitrião carrega o próprio PDF. Só a partir do computador anfitrião.
async fn book(State(app): State<Arc<App>>, ConnectInfo(addr): ConnectInfo<SocketAddr>, headers: HeaderMap, body: Bytes) -> Result<Json<Value>, (StatusCode, String)> {
    if !addr.ip().is_loopback() {
        return Err((StatusCode::FORBIDDEN, "Apenas o computador anfitrião carrega o livro".into()));
    }
    let sys = headers.get("x-system").and_then(|v| v.to_str().ok()).unwrap_or("");
    if !world::SYSTEMS.contains(&sys) {
        return Err((StatusCode::BAD_REQUEST, "Sistema inválido".into()));
    }
    if !body.starts_with(b"%PDF") {
        return Err((StatusCode::UNSUPPORTED_MEDIA_TYPE, "Envie um arquivo PDF".into()));
    }
    let name = format!("{sys}livro.pdf");
    tokio::fs::write(app.data_dir.join("assets").join(&name), &body)
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    Ok(Json(json!({ "url": format!("/assets/{name}") })))
}

// ---------------------------------------------------------------- biblioteca de PDFs
// Suplementos e aventuras que o anfitrião carrega; ficam em data/assets e o índice em data/library.json.
fn library_index(app: &App) -> Vec<Value> {
    std::fs::read_to_string(app.data_dir.join("library.json"))
        .ok()
        .and_then(|t| serde_json::from_str::<Vec<Value>>(&t).ok())
        .unwrap_or_default()
}
fn library_save(app: &App, list: &[Value]) -> Result<(), (StatusCode, String)> {
    let text = serde_json::to_string_pretty(list).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    std::fs::write(app.data_dir.join("library.json"), text).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))
}
fn pct_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

async fn library_list(State(app): State<Arc<App>>) -> Json<Value> {
    Json(json!({ "items": library_index(&app) }))
}

async fn library_add(State(app): State<Arc<App>>, ConnectInfo(addr): ConnectInfo<SocketAddr>, headers: HeaderMap, body: Bytes) -> Result<Json<Value>, (StatusCode, String)> {
    if !addr.ip().is_loopback() {
        return Err((StatusCode::FORBIDDEN, "Apenas o computador anfitrião carrega PDFs".into()));
    }
    let sys = headers.get("x-system").and_then(|v| v.to_str().ok()).unwrap_or("");
    if !world::SYSTEMS.contains(&sys) {
        return Err((StatusCode::BAD_REQUEST, "Sistema inválido".into()));
    }
    if !body.starts_with(b"%PDF") {
        return Err((StatusCode::UNSUPPORTED_MEDIA_TYPE, "Envie um arquivo PDF".into()));
    }
    let title = pct_decode(headers.get("x-title").and_then(|v| v.to_str().ok()).unwrap_or("Documento"));
    let title: String = title.trim().trim_end_matches(".pdf").trim_end_matches(".PDF").chars().take(120).collect();
    let mut slug: String = title.chars().filter(|c| c.is_ascii_alphanumeric()).take(48).collect::<String>().to_lowercase();
    if slug.is_empty() {
        slug = "doc".into();
    }
    let mut list = library_index(&app);
    let mut file = format!("lib{sys}{slug}.pdf");
    let mut n = 2;
    while list.iter().any(|x| x["file"] == file.as_str()) {
        file = format!("lib{sys}{slug}{n}.pdf");
        n += 1;
    }
    tokio::fs::write(app.data_dir.join("assets").join(&file), &body)
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let item = json!({ "system": sys, "title": if title.is_empty() { "Documento".to_string() } else { title }, "file": file, "url": format!("/assets/{file}"), "size": body.len() });
    list.push(item.clone());
    library_save(&app, &list)?;
    Ok(Json(item))
}

async fn library_del(State(app): State<Arc<App>>, ConnectInfo(addr): ConnectInfo<SocketAddr>, Json(body): Json<Value>) -> Result<Json<Value>, (StatusCode, String)> {
    if !addr.ip().is_loopback() {
        return Err((StatusCode::FORBIDDEN, "Apenas o computador anfitrião remove PDFs".into()));
    }
    let file = body["file"].as_str().unwrap_or("");
    let mut list = library_index(&app);
    let before = list.len();
    list.retain(|x| x["file"] != file);
    if list.len() == before || file.contains("..") || !file.chars().all(|c| c.is_ascii_alphanumeric() || c == '.') {
        return Err((StatusCode::NOT_FOUND, "Arquivo não encontrado".into()));
    }
    let _ = tokio::fs::remove_file(app.data_dir.join("assets").join(file)).await;
    library_save(&app, &list)?;
    Ok(Json(json!({ "ok": true })))
}

async fn asset(State(app): State<Arc<App>>, Path(name): Path<String>) -> Response {
    let ok = !name.is_empty()
        && !name.contains("..")
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '.');
    if !ok {
        return (StatusCode::BAD_REQUEST, "nome inválido").into_response();
    }
    match tokio::fs::read(app.data_dir.join("assets").join(&name)).await {
        Ok(bytes) => {
            let mime = mime_guess::from_path(&name).first_or_octet_stream();
            (
                [
                    (header::CONTENT_TYPE, mime.as_ref().to_string()),
                    (header::CACHE_CONTROL, "public, max-age=31536000, immutable".to_string()),
                ],
                bytes,
            )
                .into_response()
        }
        Err(_) => (StatusCode::NOT_FOUND, "404").into_response(),
    }
}

/// D&D 5e: conteúdo extraído dos livros do anfitrião (data/dnd/*.json). Fica só no computador dele
/// e é entregue aos jogadores da mesa; não vai embutido no programa.
async fn dnd_data(State(app): State<Arc<App>>, Path(name): Path<String>) -> Response {
    sys_data(&app, "dnd", name).await
}

/// Dragon Age RPG: idem, em data/dragonage (core.json com as regras, books.json com o texto dos livros).
async fn da_data(State(app): State<Arc<App>>, Path(name): Path<String>) -> Response {
    sys_data(&app, "dragonage", name).await
}

async fn sys_data(app: &App, dir: &str, name: String) -> Response {
    let ok = !name.is_empty() && !name.contains("..") && name.ends_with(".json") && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-');
    if !ok {
        return (StatusCode::BAD_REQUEST, "nome inválido").into_response();
    }
    match tokio::fs::read(app.data_dir.join(dir).join(&name)).await {
        Ok(bytes) => ([(header::CONTENT_TYPE, "application/json".to_string()), (header::CACHE_CONTROL, "no-cache".to_string())], bytes).into_response(),
        Err(_) => (StatusCode::NOT_FOUND, "404").into_response(),
    }
}

// ---------------------------------------------------------------- pacotes de animações e sons
// Pacotes gratuitos de terceiros que não podem (ou não cabem) ir dentro do programa. O anfitrião baixa uma vez
// do GitHub (curl.exe, que vem no Windows), eles ficam em data/... e o servidor entrega aos jogadores da mesa.
//  - jb2a: "JB2A - Jules&Ben's Animated Assets" (CC BY-NC-SA 4.0), ~1,6 GB de .webm → data/fx/jb2a
//  - psfx: "PSFX - Peri's Sound Effects" (licença própria, não comercial, proíbe redistribuir como pacote),
//    ~27 MB de .ogg → data/sfx/psfx
//  - lwfx: módulo "Lancer Weapon FX" do Foundry (Z3nner e colaboradores; o repositório não publica licença, então
//    nada dele vai no programa) — macros por arma, sons e sprites → data/fx/lwfx. Junto vem o banco de nomes do
//    JB2A para o Sequencer (scripts/jb2a_sequencer.js), que as macros usam ("jb2a.bullet.01.orange").
struct Pack {
    name: &'static str,
    repo: &'static str,
    /// pastas (ou arquivos) do repositório que entram no pacote
    prefixes: &'static [&'static str],
    exts: &'static [&'static str],
    /// parte do caminho tirada no destino ("Library/" → data/fx/jb2a/Generic/...)
    strip: &'static str,
    dir: [&'static str; 2],
    license: &'static str,
    credit: &'static str,
    /// arquivos de outro repositório: (repositório, caminho, destino)
    extra: &'static [(&'static str, &'static str, &'static str)],
}
const PACKS: [Pack; 3] = [
    Pack {
        name: "jb2a",
        repo: "Jules-Bens-Aa/JB2A_DnD5e",
        prefixes: &["Library/"],
        exts: &["webm"],
        strip: "Library/",
        dir: ["fx", "jb2a"],
        license: "License.txt",
        credit: "Animações do pacote gratuito \"JB2A - Jules&Ben's Animated Assets\" (https://github.com/Jules-Bens-Aa/JB2A_DnD5e),\nlicenciado sob Creative Commons Attribution-NonCommercial-ShareAlike 4.0 (CC BY-NC-SA 4.0).\nUso não comercial; mantenha este crédito ao redistribuir. Os arquivos não foram alterados.\n",
        extra: &[],
    },
    Pack {
        name: "psfx",
        repo: "JimHPerry/psfx",
        prefixes: &["library/"],
        exts: &["ogg"],
        strip: "library/",
        dir: ["sfx", "psfx"],
        license: "PSFX_License_v1.1.pdf",
        credit: "Sons do PSFX - Peri's Sound Effects, de Peri Eskell (https://github.com/JimHPerry/psfx).\nLicença de uso não comercial (ver PSFX_License_v1.1.pdf): proíbe uso comercial, redistribuir o pacote\ne qualquer uso para IA. Por isso os sons não vão dentro do programa: cada anfitrião baixa a sua cópia.\n",
        extra: &[],
    },
    Pack {
        name: "lwfx",
        repo: "Z3nner/lancer-weapon-fx",
        prefixes: &["soundfx/", "sprites/", "video/", "advisories/", "packs_source/weaponfx/", "scripts/weaponEffects.js"],
        exts: &["ogg", "wav", "png", "svg", "webm", "js"],
        strip: "",
        dir: ["fx", "lwfx"],
        license: "",
        credit: "Efeitos do módulo \"Lancer Weapon FX\" para o Foundry VTT, de Z3nner e colaboradores\n(https://github.com/Z3nner/lancer-weapon-fx); vídeos da pasta video/ por fptheflufypawed e @rovdyl.\nO repositório não publica licença: uso pessoal na sua mesa, não redistribua estes arquivos.\nAs macros usam as animações do JB2A (pacote jb2a) pelo banco de nomes jb2a_sequencer.js do JB2A.\n",
        extra: &[("Jules-Bens-Aa/JB2A_DnD5e", "scripts/jb2a_sequencer.js", "jb2a_sequencer.js")],
    },
];
fn pack(name: &str) -> Option<&'static Pack> {
    PACKS.iter().find(|p| p.name == name)
}
fn pack_dir(app: &App, p: &Pack) -> PathBuf {
    app.data_dir.join(p.dir[0]).join(p.dir[1])
}
fn safe_rel(path: &str) -> bool {
    !path.is_empty() && !path.contains("..") && path.chars().all(|c| c.is_ascii_alphanumeric() || "_./-".contains(c))
}
/// Nome de destino seguro para um caminho do repositório ("Effects (Manual)/X.js" → "Effects__Manual_/X.js").
fn safe_name(path: &str) -> String {
    path.chars().map(|c| if c.is_ascii_alphanumeric() || "_./-".contains(c) { c } else { '_' }).collect()
}
/// Caminho do repositório para a URL (espaços e parênteses codificados).
fn url_path(path: &str) -> String {
    path.replace('%', "%25").replace(' ', "%20").replace('(', "%28").replace(')', "%29")
}
fn ext_of(path: &str) -> &str {
    path.rsplit_once('.').map(|(_, e)| e).unwrap_or("")
}

/// Caminhos (relativos, com "/") dos arquivos já baixados.
fn pack_files(dir: &std::path::Path, exts: &[&str]) -> Vec<String> {
    let mut out = Vec::new();
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        let Ok(rd) = std::fs::read_dir(&d) else { continue };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                stack.push(p);
            } else if p.extension().and_then(|x| x.to_str()).is_some_and(|x| exts.contains(&x)) {
                if let Ok(rel) = p.strip_prefix(dir) {
                    out.push(rel.to_string_lossy().replace('\\', "/"));
                }
            }
        }
    }
    out.sort();
    out
}

fn pack_state(app: &App, name: &str) -> Value {
    app.packs.lock().unwrap().get(name).cloned().unwrap_or_else(|| json!({ "running": false, "total": 0, "done": 0, "failed": 0, "msg": "" }))
}
fn pack_update(app: &App, name: &str, f: impl FnOnce(&mut Value)) {
    let mut m = app.packs.lock().unwrap();
    let v = m.entry(name.to_string()).or_insert_with(|| json!({ "running": false, "total": 0, "done": 0, "failed": 0, "msg": "" }));
    f(v);
}
fn bump(v: &mut Value, k: &str) {
    v[k] = json!(v[k].as_u64().unwrap_or(0) + 1);
}

/// Situação de um pacote: quantos arquivos há e o andamento do download. Com ?list=1, também a lista de arquivos.
async fn pack_status(State(app): State<Arc<App>>, Path(name): Path<String>, axum::extract::Query(q): axum::extract::Query<HashMap<String, String>>) -> Result<Json<Value>, StatusCode> {
    let p = pack(&name).ok_or(StatusCode::NOT_FOUND)?;
    let files = pack_files(&pack_dir(&app, p), p.exts);
    let mut v = pack_state(&app, p.name);
    v["installed"] = json!(files.len());
    if q.contains_key("list") {
        v["files"] = json!(files);
    }
    Ok(Json(v))
}

/// Comando sem janela de console (o curl roda em segundo plano).
fn quiet(cmd: &str) -> tokio::process::Command {
    #[allow(unused_mut)]
    let mut c = tokio::process::Command::new(cmd);
    #[cfg(windows)]
    c.creation_flags(0x0800_0000);
    c
}

/// Começa (ou retoma) o download de um pacote. Só a partir do computador anfitrião.
async fn pack_start(State(app): State<Arc<App>>, Path(name): Path<String>, ConnectInfo(addr): ConnectInfo<SocketAddr>) -> Result<Json<Value>, (StatusCode, String)> {
    if !addr.ip().is_loopback() {
        return Err((StatusCode::FORBIDDEN, "Apenas o computador anfitrião baixa os pacotes".into()));
    }
    let p = pack(&name).ok_or((StatusCode::NOT_FOUND, "Pacote desconhecido".into()))?;
    let mut busy = false;
    pack_update(&app, p.name, |v| {
        busy = v["running"].as_bool().unwrap_or(false);
        if !busy {
            *v = json!({ "running": true, "total": 0, "done": 0, "failed": 0, "msg": "Buscando a lista de arquivos…" });
        }
    });
    if !busy {
        let app2 = app.clone();
        tokio::spawn(async move {
            let msg = pack_download(&app2, p).await.unwrap_or_else(|e| e);
            pack_update(&app2, p.name, |v| {
                v["running"] = json!(false);
                v["msg"] = json!(msg);
            });
        });
    }
    Ok(Json(pack_state(&app, p.name)))
}

async fn pack_download(app: &Arc<App>, p: &'static Pack) -> Result<String, String> {
    let dir = pack_dir(app, p);
    tokio::fs::create_dir_all(&dir).await.map_err(|e| format!("Não consegui criar {}: {e}", dir.display()))?;
    let api = format!("https://api.github.com/repos/{}/git/trees/main?recursive=1", p.repo);
    let out = quiet("curl.exe")
        .args(["-sSfL", "--retry", "3", "-H", "User-Agent: OmniVTT", "-H", "Accept: application/vnd.github+json", &api])
        .output()
        .await
        .map_err(|e| format!("Não consegui rodar o curl.exe ({e}). Ele vem no Windows 10/11."))?;
    if !out.status.success() {
        return Err(format!("O GitHub não respondeu: {}", String::from_utf8_lossy(&out.stderr).trim()));
    }
    let tree: Value = serde_json::from_slice(&out.stdout).map_err(|e| format!("Lista inválida: {e}"))?;
    let mut list: Vec<(String, String, u64)> = tree["tree"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|x| {
                    let path = x["path"].as_str()?;
                    if x["type"].as_str() != Some("blob") || path.contains("..") || !p.prefixes.iter().any(|pre| path.starts_with(pre)) || !p.exts.contains(&ext_of(path)) {
                        return None;
                    }
                    let url = format!("https://raw.githubusercontent.com/{}/main/{}", p.repo, url_path(path));
                    Some((url, safe_name(path.trim_start_matches(p.strip)), x["size"].as_u64().unwrap_or(0)))
                })
                .collect()
        })
        .unwrap_or_default();
    for (repo, path, dest) in p.extra {
        list.push((format!("https://raw.githubusercontent.com/{repo}/main/{path}"), dest.to_string(), 0));
    }
    if list.is_empty() {
        return Err("A lista de arquivos veio vazia.".into());
    }
    pack_update(app, p.name, |v| {
        v["total"] = json!(list.len());
        v["msg"] = json!("Baixando…");
    });
    // licença e crédito junto dos arquivos
    if !p.license.is_empty() {
        let raw = format!("https://raw.githubusercontent.com/{}/main/{}", p.repo, p.license);
        let _ = quiet("curl.exe").args(["-sSfL", "--retry", "2", "-o"]).arg(dir.join(p.license)).arg(raw).status().await;
    }
    let _ = tokio::fs::write(dir.join("ATTRIBUTION.txt"), p.credit).await;
    let sem = Arc::new(tokio::sync::Semaphore::new(6));
    let mut jobs = Vec::new();
    for (url, rel, size) in list {
        let dest = dir.join(&rel);
        // os extras (size 0) são sempre baixados de novo: são pequenos e podem mudar
        if size > 0 && std::fs::metadata(&dest).map(|m| m.len() == size).unwrap_or(false) {
            pack_update(app, p.name, |v| bump(v, "done"));
            continue;
        }
        let (app, sem) = (app.clone(), sem.clone());
        jobs.push(tokio::spawn(async move {
            let _permit = sem.acquire().await;
            if let Some(d) = dest.parent() {
                let _ = tokio::fs::create_dir_all(d).await;
            }
            let part = dest.with_extension(format!("{}.part", ext_of(&rel)));
            let ok = quiet("curl.exe").args(["-sSfL", "--retry", "3", "-o"]).arg(&part).arg(&url).status().await.map(|s| s.success()).unwrap_or(false)
                && tokio::fs::rename(&part, &dest).await.is_ok();
            if !ok {
                let _ = tokio::fs::remove_file(&part).await;
            }
            pack_update(&app, p.name, |v| bump(v, if ok { "done" } else { "failed" }));
        }));
    }
    for j in jobs {
        let _ = j.await;
    }
    let failed = pack_state(app, p.name)["failed"].as_u64().unwrap_or(0);
    Ok(if failed > 0 {
        format!("Concluído com {failed} falha(s): clique de novo para tentar só as que faltam.")
    } else {
        "Pacote instalado.".into()
    })
}

/// Entrega um arquivo de um pacote (/packs/jb2a/... ou /packs/psfx/...).
async fn pack_file(State(app): State<Arc<App>>, Path((name, path)): Path<(String, String)>) -> Response {
    let Some(p) = pack(&name) else { return (StatusCode::NOT_FOUND, "404").into_response() };
    if !safe_rel(&path) || !p.exts.contains(&ext_of(&path)) {
        return (StatusCode::BAD_REQUEST, "nome inválido").into_response();
    }
    // .js das macros vai como texto: o navegador nunca o executa como script da página
    let mime = match ext_of(&path) { "ogg" => "audio/ogg", "wav" => "audio/wav", "png" => "image/png", "svg" => "image/svg+xml", "js" => "text/plain; charset=utf-8", _ => "video/webm" };
    match tokio::fs::read(pack_dir(&app, p).join(&path)).await {
        // arquivos de terceiros: nada deles roda como página (SVG aberto direto também não executa script)
        Ok(bytes) => (
            [
                (header::CONTENT_TYPE, mime.to_string()),
                (header::CACHE_CONTROL, "public, max-age=31536000, immutable".to_string()),
                (header::X_CONTENT_TYPE_OPTIONS, "nosniff".to_string()),
                (header::CONTENT_SECURITY_POLICY, "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox".to_string()),
            ],
            bytes,
        )
            .into_response(),
        Err(_) => (StatusCode::NOT_FOUND, "404").into_response(),
    }
}

// ------------------------------------------------------------- WebSocket

async fn ws_handler(ws: WebSocketUpgrade, ConnectInfo(addr): ConnectInfo<SocketAddr>, State(app): State<Arc<App>>) -> Response {
    ws.max_message_size(4 * 1024 * 1024)
        .on_upgrade(move |sock| client(sock, addr, app))
}

fn visible(aud: &Aud, role: Role, uid: &str) -> bool {
    match aud {
        Aud::User(id) => id == uid,
        Aud::All => true,
        Aud::Gm => role == Role::Gm,
        Aud::Players => role == Role::Player,
    }
}

async fn client(sock: WebSocket, addr: SocketAddr, app: Arc<App>) {
    let (mut sink, mut stream) = sock.split();

    // 1) Espera o pedido de entrada.
    let my_epoch = app.epoch.load(Ordering::SeqCst);
    let mut user: User = loop {
        let Some(Ok(msg)) = stream.next().await else { return };
        let Message::Text(txt) = msg else { continue };
        let Ok(m) = serde_json::from_str::<Value>(&txt) else { continue };
        if m["t"] != "join" {
            continue;
        }
        // Mesa com logins configurados: só entra com login e senha, no papel definido pelo Mestre.
        let checked: Result<Option<User>, &str> = {
            let w = app.world.lock().unwrap();
            if w.accounts.is_empty() {
                Ok(None)
            } else {
                match w.verify_login(m["account"].as_str().unwrap_or(""), m["password"].as_str().unwrap_or("")) {
                    Some(u) => Ok(Some(u)),
                    None => Err("Login ou senha incorretos."),
                }
            }
        };
        match checked {
            Ok(Some(u)) => break u,
            Err(why) => {
                tokio::time::sleep(Duration::from_millis(600)).await; // atrasa tentativas em série
                let _ = sink.send(Message::Text(json!({ "t": "joinError", "msg": why }).to_string())).await;
                continue;
            }
            Ok(None) => {}
        }
        // Mesa sem logins: entrada livre; só o computador anfitrião entra como Mestre.
        let role = if m["gm"].as_bool().unwrap_or(false) {
            if addr.ip().is_loopback() {
                Role::Gm
            } else {
                let why = "Só o computador anfitrião entra como Mestre enquanto a mesa não tiver logins.";
                let _ = sink.send(Message::Text(json!({ "t": "joinError", "msg": why }).to_string())).await;
                continue;
            }
        } else {
            Role::Player
        };
        let id = m["id"]
            .as_str()
            .filter(|s| (8..=40).contains(&s.len()) && s.chars().all(|c| c.is_ascii_alphanumeric()) && !s.starts_with("acc"))
            .map(String::from)
            .unwrap_or_else(new_id);
        let name: String = m["name"].as_str().unwrap_or("").trim().chars().take(32).collect();
        let color: String = m["color"].as_str().unwrap_or("#4aa3ff").chars().take(16).collect();
        break User {
            id,
            name: if name.is_empty() { "Lancer".into() } else { name },
            color,
            role,
        };
    };

    // 2) Registra, assina o canal e tira a fotografia do estado (tudo sob a mesma trava).
    let (mut rx, snap) = {
        let mut w = app.world.lock().unwrap();
        w.users.insert(user.id.clone(), user.clone());
        let rx = app.tx.subscribe();
        app.cast(Aud::All, json!({ "t": "user", "user": user }));
        (rx, w.snapshot_for(&user))
    };
    app.dirty.store(true, Ordering::Relaxed);
    *app.online.lock().unwrap().entry(user.id.clone()).or_insert(0) += 1;

    let welcome = json!({ "t": "welcome", "you": user, "state": snap });
    if sink.send(Message::Text(welcome.to_string())).await.is_ok() {
        app.presence();

        // 3) Laço principal.
        loop {
            tokio::select! {
                r = rx.recv() => match r {
                    Ok(m) => {
                        if visible(&m.0, user.role, &user.id) && sink.send(Message::Text(m.1.clone())).await.is_err() {
                            break;
                        }
                    }
                    // Cliente lento demais: derruba para que reconecte e pegue o estado inteiro.
                    Err(_) => break,
                },
                msg = stream.next() => match msg {
                    Some(Ok(Message::Text(txt))) => {
                        if app.epoch.load(Ordering::SeqCst) != my_epoch {
                            break; // a mesa foi trocada: esta conexão pertence à anterior
                        }
                        let Ok(m) = serde_json::from_str::<Value>(&txt) else { continue };
                        let res: Result<(), String> = {
                            let mut w = app.world.lock().unwrap();
                            match w.apply(&user, &m) {
                                Ok(outs) => {
                                    for Out(aud, v) in outs {
                                        app.cast(aud, v);
                                    }
                                    if let Some(u2) = w.users.get(&user.id) {
                                        user.name = u2.name.clone();
                                        user.color = u2.color.clone();
                                    }
                                    Ok(())
                                }
                                Err(e) => Err(e),
                            }
                        };
                        match res {
                            Ok(()) => app.dirty.store(true, Ordering::Relaxed),
                            Err(e) => {
                                let _ = sink.send(Message::Text(json!({ "t": "error", "msg": e }).to_string())).await;
                            }
                        }
                    }
                    Some(Ok(Message::Close(_))) | Some(Err(_)) | None => break,
                    Some(Ok(_)) => {}
                },
            }
        }
    }

    // 4) Saída.
    {
        let mut on = app.online.lock().unwrap();
        if let Some(n) = on.get_mut(&user.id) {
            *n = n.saturating_sub(1);
            if *n == 0 {
                on.remove(&user.id);
            }
        }
    }
    app.presence();
}
