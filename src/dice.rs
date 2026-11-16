//! Rolagem de dados feita no servidor (autoritativa).
//! Suporta expressões como `1d20+3`, `2d6+1d3-1`, precisão/dificuldade do Lancer
//! e os modos `low` (menor dado), `high` (maior dado) e `crit` (dobra os dados, mantém os maiores).

use rand::Rng;
use serde_json::{json, Value};

pub fn roll(expr: &str, acc: i64, mode: &str) -> Result<Value, String> {
    let clean: String = expr
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect::<String>()
        .to_lowercase();
    if clean.is_empty() || clean.len() > 80 {
        return Err("Expressão de dados inválida".into());
    }

    // Quebra em termos com sinal.
    let mut terms: Vec<(bool, String)> = Vec::new();
    let mut cur = String::new();
    let mut neg = false;
    for ch in clean.chars() {
        if ch == '+' || ch == '-' {
            if !cur.is_empty() {
                terms.push((neg, std::mem::take(&mut cur)));
            }
            neg = ch == '-';
        } else {
            cur.push(ch);
        }
    }
    if !cur.is_empty() {
        terms.push((neg, cur));
    }
    if terms.is_empty() {
        return Err("Expressão de dados inválida".into());
    }

    let mut rng = rand::thread_rng();
    // D&D 5e: modos combináveis separados por vírgula — adv / dis / adv3 (vantagem com 3 dados),
    // dcrit (crítico: dobra os dados de dano), lucky (rola de novo um 1 natural no d20), rel (d20 mínimo 10).
    let flags: Vec<&str> = mode.split(',').collect();
    let has = |f: &str| flags.contains(&f);
    let mut d20_done = false;
    let mut nat: i64 = 0;
    let mut dice: Vec<Value> = Vec::new();
    let mut kept: Vec<i64> = Vec::new();
    let mut modi: i64 = 0;
    let mut total: i64 = 0;

    for (neg, term) in terms {
        let sign: i64 = if neg { -1 } else { 1 };
        if let Some((n, s)) = term.split_once('d') {
            let n: usize = if n.is_empty() {
                1
            } else {
                n.parse().map_err(|_| format!("Termo inválido: {term}"))?
            };
            let sides: i64 = s.parse().map_err(|_| format!("Termo inválido: {term}"))?;
            if n == 0 || n > 50 || !(2..=1000).contains(&sides) {
                return Err(format!("Termo fora dos limites: {term}"));
            }
            // teste de d20 do D&D (o primeiro d20 positivo da expressão)
            if sides == 20 && n == 1 && !neg && !d20_done && (has("adv") || has("dis") || has("adv3") || has("lucky") || has("rel") || has("d20")) {
                d20_done = true;
                let k = if has("adv3") { 3 } else if has("adv") || has("dis") { 2 } else { 1 };
                let mut rs: Vec<i64> = Vec::new();
                for _ in 0..k {
                    let mut v = rng.gen_range(1..=20);
                    if has("lucky") && v == 1 {
                        dice.push(json!({ "s": 20, "v": 1, "neg": false, "drop": true, "lucky": true }));
                        v = rng.gen_range(1..=20);
                    }
                    rs.push(v);
                }
                let pick = if has("dis") { *rs.iter().min().unwrap() } else { *rs.iter().max().unwrap() };
                let mut used = false;
                for v in &rs {
                    let keep = !used && *v == pick;
                    if keep {
                        used = true;
                    }
                    dice.push(json!({ "s": 20, "v": v, "neg": false, "drop": !keep }));
                }
                nat = pick;
                let val = if has("rel") && pick < 10 { 10 } else { pick };
                kept.push(val);
                total += val;
                continue;
            }
            let count = if mode == "crit" || has("dcrit") { n * 2 } else { n };
            let mut rolls: Vec<i64> = (0..count).map(|_| rng.gen_range(1..=sides)).collect();
            if mode == "crit" {
                rolls.sort_unstable_by(|a, b| b.cmp(a));
            }
            for (i, v) in rolls.iter().enumerate() {
                let drop = i >= n && !has("dcrit");
                if !drop {
                    kept.push(*v);
                    total += sign * v;
                }
                dice.push(json!({ "s": sides, "v": v, "neg": neg, "drop": drop }));
            }
        } else {
            let v: i64 = term.parse().map_err(|_| format!("Termo inválido: {term}"))?;
            modi += sign * v;
            total += sign * v;
        }
    }

    // Cyberpunk RED: o primeiro d10 é o dado do teste. 10 natural rola outro d10 e soma
    // (Sucesso Crítico); 1 natural rola outro d10 e subtrai (Falha Crítica). Não encadeia.
    let mut crit = "";
    if mode == "cpr" {
        let first = dice.iter().find(|d| d["s"] == 10 && d["drop"] == false && d["neg"] == false).map(|d| d["v"].as_i64().unwrap_or(0));
        if let Some(v) = first {
            if v == 10 || v == 1 {
                let x: i64 = rng.gen_range(1..=10);
                let neg = v == 1;
                total += if neg { -x } else { x };
                crit = if neg { "falha" } else { "sucesso" };
                dice.push(json!({ "s": 10, "v": x, "neg": neg, "drop": false, "extra": true }));
            }
        }
    }

    match mode {
        "low" => total = kept.iter().copied().min().unwrap_or(0),
        "high" => total = kept.iter().copied().max().unwrap_or(0),
        _ => {}
    }

    // Precisão (+) / Dificuldade (-): rola N d6, usa o maior.
    let acc = acc.clamp(-10, 10);
    let acc_dice: Vec<i64> = (0..acc.abs()).map(|_| rng.gen_range(1..=6)).collect();
    let acc_val = acc.signum() * acc_dice.iter().copied().max().unwrap_or(0);
    total += acc_val;

    Ok(json!({
        "expr": clean,
        "total": total,
        "dice": dice,
        "mod": modi,
        "acc": acc,
        "accDice": acc_dice,
        "accVal": acc_val,
        "mode": mode,
        "crit": crit,
        "nat": nat,
    }))
}
