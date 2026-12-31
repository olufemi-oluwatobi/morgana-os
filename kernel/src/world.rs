//! Every space on this device, and what may be asked of them.
use crate::space::*;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, HashMap};

#[derive(Default)]
pub struct World {
    device: String,
    spaces: BTreeMap<String, Space>,
    /// Who wants to hear about which kinds. Asked for again each time a program starts, so it is not in the log.
    watch: BTreeMap<String, HashMap<String, BTreeSet<String>>>,
}

#[derive(Deserialize)]
struct Edit { id: String, #[serde(default)] set: Fields }

#[derive(Deserialize)]
#[serde(tag = "do", rename_all = "lowercase")]
enum Ask {
    Device { name: String },
    Open { name: String },
    Load { log: Vec<Step> },
    Log { #[serde(default)] since: u64 },
    Invite { who: String, role: Role },
    Remove { who: String },
    Install { id: String, program: Program },
    Uninstall { id: String },
    Put { kind: String, #[serde(default)] f: Fields, #[serde(default)] source: Option<String> },
    Change { edits: Vec<Edit> },
    Bin { ids: Vec<String> },
    Find { #[serde(default)] id: Option<String>, #[serde(default)] kind: Option<String>, #[serde(default)] words: String, #[serde(default)] limit: Option<usize> },
    Watch { kinds: BTreeSet<String> },
    Undo, Redo, Print,
}
#[derive(Deserialize)]
struct Request { #[serde(default, rename = "as")] who: String, #[serde(default)] at: u64, #[serde(default)] space: String, #[serde(flatten)] ask: Ask }

const NOT_IN: &str = "You are not in that space.";
/// More than this in one text belongs in the file store, with a ticket here.
const MOST: usize = 200_000;
fn small(f: &Fields) -> Result<(), String> { for (k, v) in f { if v.as_str().is_some_and(|s| s.len() > MOST) { return Err(format!("\"{k}\" is too big for an item. Keep it as a file.")) } } Ok(()) }

impl World {
    pub fn handle(&mut self, bytes: &[u8]) -> String {
        let r = serde_json::from_slice::<Request>(bytes).map_err(|e| format!("I can't read that: {e}")).and_then(|r| self.run(r));
        match r { Ok(v) => json!({ "ok": v }), Err(e) => json!({ "no": e }) }.to_string()
    }
    fn at(&self, id: &str, who: &str) -> Result<&Space, String> { self.spaces.get(id).filter(|s| s.is_member(who)).ok_or_else(|| NOT_IN.into()) }

    /// Writes a step, then says who should hear. Nobody hears about a kind they cannot see, or about their own step.
    fn write(&mut self, space: &str, who: &str, at: u64, turn: Turn, of: Option<u64>, ops: Vec<Op>) -> Result<Value, String> {
        let s = self.spaces.get_mut(space).ok_or(NOT_IN)?;
        let step = Step { n: s.log.len() as u64 + 1, at, by: who.into(), turn, of, ops };
        s.commit(step.clone())?;
        let mut touched: BTreeMap<&str, &str> = BTreeMap::new();
        for op in &step.ops { let id = match op { Op::Add { item } => &item.id, Op::Set { id, .. } | Op::Gone { id, .. } => id, _ => continue }; if let Some(i) = s.items.get(id) { touched.insert(id, &i.kind); } }
        let mut tell = BTreeMap::new();
        if let Some(w) = self.watch.get(space) { for (p, kinds) in w {
            if p == who { continue }
            let ids: Vec<_> = touched.iter().filter(|(_, k)| (kinds.contains(**k) || kinds.contains("*")) && s.can_see(p, k)).map(|(id, _)| *id).collect();
            if !ids.is_empty() { tell.insert(p.clone(), ids); }
        } }
        Ok(json!({ "step": step, "tell": tell }))
    }
    fn run(&mut self, r: Request) -> Result<Value, String> {
        let (who, sp, at) = (r.who.as_str(), r.space.as_str(), r.at);
        match r.ask {
            Ask::Device { name } => { if !name.chars().all(|c| c.is_ascii_alphanumeric()) { return Err("A device name is letters and numbers.".into()) } self.device = name; Ok(json!(true)) }
            Ask::Open { name } => {
                if who.is_empty() || sp.is_empty() { return Err("A space needs an owner and an id.".into()) }
                if self.spaces.contains_key(sp) { return Err("That space is already open.".into()) }
                self.spaces.insert(sp.into(), Space::default());
                self.write(sp, who, at, Turn::Do, None, vec![Op::Name { now: name }, Op::Member { who: who.into(), now: Some(Role::Manage) }])
            }
            // The host only hands over logs it keeps itself. This replaces what is here, whole or not at all.
            Ask::Load { log } => { let mut s = Space::default(); for step in log { s.commit(step)? } let n = s.log.len(); self.spaces.insert(sp.into(), s); Ok(json!({ "steps": n })) }
            Ask::Log { since } => { let s = self.at(sp, who)?; if !s.can_manage(who) { return Err("Only someone who manages this space can read its whole log.".into()) } Ok(json!(s.log.get(since as usize..).unwrap_or(&[]))) }
            Ask::Print => Ok(json!(self.at(sp, who)?.print())),
            Ask::Invite { who: w, role } => {
                let s = self.at(sp, who)?;
                if !s.can_manage(who) { return Err("You can't add people here.".into()) }
                if s.programs.contains_key(&w) { return Err("That name belongs to a program here.".into()) }
                if s.members.get(&w) == Some(&Role::Manage) && role != Role::Manage && s.members.values().filter(|r| **r == Role::Manage).count() == 1 { return Err("Someone has to manage this space.".into()) }
                self.write(sp, who, at, Turn::Do, None, vec![Op::Member { who: w, now: Some(role) }])
            }
            Ask::Remove { who: w } => {
                let s = self.at(sp, who)?;
                if !s.can_manage(who) && !(w == who && !s.programs.contains_key(who)) { return Err("You can't remove people here.".into()) }
                if !s.members.contains_key(&w) { return Err(NOTHING.into()) }
                if s.members.get(&w) == Some(&Role::Manage) && s.members.values().filter(|r| **r == Role::Manage).count() == 1 { return Err("Someone has to manage this space.".into()) }
                self.write(sp, who, at, Turn::Do, None, vec![Op::Member { who: w, now: None }])
            }
            Ask::Install { id, mut program } => {
                let s = self.at(sp, who)?;
                if !s.can_manage(who) { return Err("You can't add programs here.".into()) }
                if s.members.contains_key(&id) { return Err("That name belongs to a person here.".into()) }
                program.owner = who.into();
                self.write(sp, who, at, Turn::Do, None, vec![Op::Program { id, now: Some(program) }])
            }
            Ask::Uninstall { id } => {
                let s = self.at(sp, who)?;
                if !s.can_manage(who) { return Err("You can't remove programs here.".into()) }
                if !s.programs.contains_key(&id) { return Err(NOTHING.into()) }
                self.write(sp, who, at, Turn::Do, None, vec![Op::Program { id, now: None }])
            }
            Ask::Put { kind, f, source } => {
                small(&f)?;
                let s = self.at(sp, who)?;
                if kind.is_empty() { return Err("An item needs a kind.".into()) }
                if !s.can_add(who, &kind) { return Err(format!("You can't add a {kind} here.")) }
                let door = s.is_door(who);
                // the same thing from the same door updates what is there, and leaves your own edits alone
                let source = source.map(|x| format!("{who}/{x}"));
                if let Some(old) = source.as_ref().and_then(|x| s.sources.get(x)).and_then(|id| s.items.get(id)) {
                    if old.kind != kind || !door { return Err("That is already here.".into()) }
                    let mut ops: Vec<Op> = f.iter().filter(|(k, v)| old.said.get(*k) != Some(v) && old.f.get(*k) == old.said.get(*k))
                        .map(|(k, v)| Op::Set { id: old.id.clone(), key: k.clone(), was: old.f.get(k).cloned(), now: Some(v.clone()) }).collect();
                    let id = old.id.clone();
                    let mut said = old.said.clone(); said.extend(f);
                    if said == old.said { return Ok(json!({ "id": id, "same": true })) }
                    ops.push(Op::Said { id: id.clone(), now: said });
                    let mut out = self.write(sp, who, at, Turn::Do, None, ops)?; out["id"] = json!(id); return Ok(out)
                }
                let id = format!("{}{}", self.device, s.log.len() + 1);
                let item = Item { id: id.clone(), kind, by: who.into(), at, outside: door, source, said: if door { f.clone() } else { Fields::new() }, gone: false, f, words: String::new() };
                let mut out = self.write(sp, who, at, Turn::Do, None, vec![Op::Add { item }])?;
                out["id"] = json!(id); Ok(out)
            }
            Ask::Change { edits } => {
                let s = self.at(sp, who)?;
                let mut ops: Vec<Op> = vec![];
                let mut live: HashMap<(String, String), Option<Value>> = HashMap::new();
                for e in edits {   // all of it, or none of it
                    small(&e.set)?;
                    let i = s.seen(who, &e.id).ok_or(NOTHING)?;
                    if !s.can_change(who, &i.kind) { return Err(format!("You can't change a {} here.", i.kind)) }
                    for (key, v) in e.set {
                        let now = if v.is_null() { None } else { Some(v) }; let k = (e.id.clone(), key.clone());
                        let was = live.get(&k).cloned().unwrap_or_else(|| i.f.get(&key).cloned());
                        if was != now { live.insert(k, now.clone()); ops.push(Op::Set { id: e.id.clone(), key, was, now }) }
                    }
                }
                if ops.is_empty() { return Ok(json!({ "same": true })) }
                self.write(sp, who, at, Turn::Do, None, ops)
            }
            Ask::Bin { ids } => {
                let s = self.at(sp, who)?;
                let mut ops = vec![];
                for id in ids.into_iter().collect::<BTreeSet<_>>() { let i = s.seen(who, &id).ok_or(NOTHING)?; if !s.can_change(who, &i.kind) { return Err(format!("You can't remove a {} here.", i.kind)) } ops.push(Op::Gone { id, was: false, now: true }) }
                if ops.is_empty() { return Ok(json!({ "same": true })) }
                self.write(sp, who, at, Turn::Do, None, ops)
            }
            Ask::Undo | Ask::Redo => {
                let back = matches!(r.ask, Ask::Undo);
                let s = self.at(sp, who)?;
                let Some((of, ops, left)) = s.turn(who, back) else { return Err(if back { "Nothing to undo." } else { "Nothing to redo." }.into()) };
                // you can only take back what you could still do today
                for op in &ops { let id = match op { Op::Set { id, .. } | Op::Gone { id, .. } => id, _ => continue };
                    let i = s.items.get(id).ok_or(NOTHING)?;
                    if !(s.can_change(who, &i.kind) || (i.by == who && s.can_add(who, &i.kind))) { return Err(format!("You can't change a {} here.", i.kind)) } }
                let mut out = self.write(sp, who, at, if back { Turn::Undo } else { Turn::Redo }, Some(of), ops)?;
                if left > 0 { out["left"] = json!(left) }
                Ok(out)
            }
            Ask::Watch { kinds } => { self.at(sp, who)?; self.watch.entry(sp.into()).or_default().insert(who.into(), kinds); Ok(json!(true)) }
            Ask::Find { id, kind, words, limit } => {
                // with no space named, look through every space this one is in
                let spaces: Vec<(&String, &Space)> = if sp.is_empty() { self.spaces.iter().filter(|(_, s)| s.is_member(who)).collect() } else { self.spaces.iter().filter(|(n, s)| *n == sp && s.is_member(who)).collect() };
                if !sp.is_empty() && spaces.is_empty() { return Err(NOT_IN.into()) }
                let show = |n: &String, i: &Item| { let mut v = json!({ "id": i.id, "space": n, "kind": i.kind, "by": i.by, "at": i.at, "f": i.f }); if i.outside { v["outside"] = json!(true) } v };
                if let Some(id) = id { return Ok(json!(spaces.iter().filter_map(|(n, s)| s.seen(who, &id).map(|i| show(n, i))).collect::<Vec<_>>())) }
                let limit = limit.unwrap_or(20).min(500);
                let want: Vec<String> = words.to_lowercase().split_whitespace().map(Into::into).collect();
                let starts = |hay: &str, w: &str| hay.match_indices(w).any(|(p, _)| p == 0 || !hay.as_bytes()[p - 1].is_ascii_alphanumeric());
                let mut hits: Vec<(&String, &Item)> = vec![];
                for (n, s) in &spaces { let mut got = 0; for id in s.order.iter().rev() {
                    let i = &s.items[id];
                    if i.gone || kind.as_ref().is_some_and(|k| *k != i.kind) || !want.iter().all(|w| starts(&i.words, w)) || !s.can_see(who, &i.kind) { continue }
                    hits.push((n, i)); got += 1; if got == limit { break }
                } }
                if spaces.len() > 1 { hits.sort_by(|a, b| b.1.at.cmp(&a.1.at)); hits.truncate(limit) }
                Ok(json!(hits.iter().map(|(n, i)| show(n, i)).collect::<Vec<_>>()))
            }
        }
    }
}
