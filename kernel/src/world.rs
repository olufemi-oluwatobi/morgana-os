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
struct New { #[serde(default)] f: Fields, #[serde(default)] source: Option<String>, #[serde(default)] id: Option<String> }

#[derive(Deserialize)]
struct Edit { id: String, #[serde(default)] set: Fields }

#[derive(Deserialize)]
#[serde(tag = "do", rename_all = "lowercase")]
enum Ask {
    Device { name: String },
    Open { name: String },
    /// A saved space and the steps since. This replaces what is here, whole or not at all.
    Load { #[serde(default)] saved: Option<Saved>, #[serde(default)] log: Vec<Step> },
    /// The next page of a saved space's items.
    Refill { items: Vec<Item> },
    /// Steps from somewhere else, in order. News of them goes out as usual.
    Follow { log: Vec<Step> },
    Close, About,
    Invite { who: String, role: Role },
    Remove { who: String },
    Install { id: String, program: Program },
    Uninstall { id: String },
    Put { kind: String, #[serde(default)] f: Fields, #[serde(default)] source: Option<String>, #[serde(default)] id: Option<String> },
    /// Many of one kind, as one step.
    Pour { kind: String, items: Vec<New> },
    Change { edits: Vec<Edit> },
    Bin { ids: Vec<String> },
    Find { #[serde(default)] id: Option<String>, #[serde(default)] kind: Option<String>, #[serde(default)] words: String, #[serde(default)] limit: Option<usize> },
    Watch { kinds: BTreeSet<String> },
    Undo, Redo, Print,
}
#[derive(Deserialize)]
struct Request { #[serde(default, rename = "as")] who: String, #[serde(default)] at: u64, #[serde(default)] space: String, #[serde(flatten)] ask: Ask }

const NOT_IN: &str = "You are not in that space.";
const BAD_NAME: &str = "A name is letters, numbers, dots and dashes.";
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
        let step = Step { n: s.n + 1, at, by: who.into(), turn, of, ops };
        s.commit(step.clone())?;
        Ok(json!({ "tell": self.news(space, &step), "step": step }))
    }
    fn news(&self, space: &str, step: &Step) -> Value {
        let (Some(s), Some(w)) = (self.spaces.get(space), self.watch.get(space)) else { return json!({}) };
        let mut touched: BTreeMap<&str, &str> = BTreeMap::new();
        for op in &step.ops { let id: &str = match op { Op::Add { item } => &item.id, Op::Set { id, .. } | Op::Gone { id, .. } => id, _ => continue }; if let Some(i) = s.item(id) { touched.insert(id, &i.kind); } }
        let mut tell = BTreeMap::new();
        for (p, kinds) in w {
            if *p == step.by { continue }
            let ids: Vec<_> = touched.iter().filter(|(_, k)| (kinds.contains(**k) || kinds.contains("*")) && s.can_see(p, k)).map(|(id, _)| *id).collect();
            if !ids.is_empty() { tell.insert(p.clone(), ids); }
        }
        json!(tell)
    }
    fn run(&mut self, r: Request) -> Result<Value, String> {
        let (who, sp, at) = (r.who.as_str(), r.space.as_str(), r.at);
        match r.ask {
            Ask::Device { name } => { if !name.chars().all(|c| c.is_ascii_alphanumeric()) { return Err("A device name is letters and numbers.".into()) } self.device = name; Ok(json!(true)) }
            Ask::Open { name } => {
                if !good_name(who) || sp.is_empty() { return Err("A space needs an owner and an id.".into()) }
                if self.spaces.contains_key(sp) { return Err("That space is already open.".into()) }
                self.spaces.insert(sp.into(), Space::default());
                self.write(sp, who, at, Turn::Do, None, vec![Op::Name { now: name }, Op::Member { who: who.into(), now: Some(Role::Manage) }])
            }
            // These come from the host only, never from a program: the host hands over what it kept itself.
            Ask::Load { saved, log } => { let mut s = saved.map_or_else(Space::default, Space::restore); for step in log { s.commit(step)? } let n = s.n; self.spaces.insert(sp.into(), s); Ok(json!({ "steps": n })) }
            Ask::Refill { items } => { self.spaces.get_mut(sp).ok_or(NOT_IN)?.refill(items); Ok(json!(true)) }
            Ask::Follow { log } => { let mut out = vec![]; for step in log { self.spaces.get_mut(sp).ok_or(NOT_IN)?.commit(step.clone())?; out.push(self.news(sp, &step)); } Ok(json!({ "tell": out })) }
            Ask::Close => { self.watch.remove(sp); Ok(json!(self.spaces.remove(sp).is_some())) }
            Ask::About => { let s = self.at(sp, who)?; Ok(json!({ "name": s.name, "steps": s.n, "you": s.role_of(who), "members": s.members, "programs": s.programs })) }
            Ask::Print => Ok(json!(self.at(sp, who)?.print())),
            Ask::Invite { who: w, role } => {
                let s = self.at(sp, who)?;
                if !s.can_manage(who) { return Err("You can't add people here.".into()) }
                if !good_name(&w) { return Err(BAD_NAME.into()) }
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
                if !good_name(&id) { return Err(BAD_NAME.into()) }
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
            Ask::Put { kind, f, source, id } => { let mut out = self.pour(sp, who, at, kind, vec![New { f, source, id }])?; out["id"] = out["ids"][0].take(); Ok(out) }
            Ask::Pour { kind, items } => self.pour(sp, who, at, kind, items),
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
                    let i = s.item(id).ok_or(NOTHING)?;
                    if !(s.can_change(who, &i.kind) || (*i.by == *who && s.can_add(who, &i.kind))) { return Err(format!("You can't change a {} here.", i.kind)) } }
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
                let mut hits: Vec<(&String, &Item)> = vec![];
                for (n, s) in &spaces { let mut got = 0; for i in s.list.iter().rev() {
                    if i.gone || kind.as_ref().is_some_and(|k| **k != *i.kind) || !s.can_see(who, &i.kind) || !want.iter().all(|w| i.has(w)) { continue }
                    hits.push((n, i)); got += 1; if got == limit { break }
                } }
                if spaces.len() > 1 { hits.sort_by(|a, b| b.1.at.cmp(&a.1.at)); hits.truncate(limit) }
                Ok(json!(hits.iter().map(|(n, i)| show(n, i)).collect::<Vec<_>>()))
            }
        }
    }

    /// New things, as one step. The same thing from the same external updates what is there, and leaves your own edits alone.
    fn pour(&mut self, sp: &str, who: &str, at: u64, kind: String, new: Vec<New>) -> Result<Value, String> {
        let s = self.at(sp, who)?;
        if kind.is_empty() { return Err("An item needs a kind.".into()) }
        if !s.can_add(who, &kind) { return Err(format!("You can't add a {kind} here.")) }
        let external = s.is_external(who);
        let (mut ops, mut ids, mut fresh, mut here) = (vec![], vec![], 0, BTreeSet::new());
        for x in new {
            small(&x.f)?;
            let source = x.source.map(|x| format!("{who}/{x}").into_boxed_str());
            if let Some(src) = &source { if !here.insert(src.clone()) { continue } }
            let said = |f: &Fields| f.iter().map(|(k, v)| (k.clone(), mark(v))).collect::<BTreeMap<_, _>>();
            if let Some(old) = source.as_ref().and_then(|x| s.sources.get(x)).map(|i| &s.list[*i as usize]) {
                if *old.kind != *kind || !external { return Err("That is already here.".into()) }
                ids.push(old.id.to_string());
                let mut now = old.said.clone(); now.extend(said(&x.f));
                if now == old.said { continue }
                for (k, v) in x.f { if old.said.get(&k) != Some(&mark(&v)) && old.f.get(&k).map(mark) == old.said.get(&k).copied() { ops.push(Op::Set { id: old.id.to_string(), was: old.f.get(&k).cloned(), key: k, now: Some(v) }) } }
                ops.push(Op::Said { id: old.id.to_string(), now });
                continue
            }
            // a phone names its own new things, so they keep their name once the server has them
            let id = if let Some(id) = x.id { if !good_name(&id) { return Err(BAD_NAME.into()) } if s.item(&id).is_some() || ids.contains(&id) { return Err("That is already here.".into()) } id } else if fresh == 0 { format!("{}{}", self.device, s.n + 1) } else { format!("{}{}.{fresh}", self.device, s.n + 1) };
            fresh += 1; ids.push(id.clone());
            ops.push(Op::Add { item: Item { id: id.into(), kind: kind.as_str().into(), by: who.into(), at, outside: external, source, said: if external { said(&x.f) } else { BTreeMap::new() }, gone: false, f: x.f.into() } });
        }
        if ops.is_empty() { return Ok(json!({ "ids": ids, "same": true })) }
        let mut out = self.write(sp, who, at, Turn::Do, None, ops)?; out["ids"] = json!(ids); out["fresh"] = json!(fresh); Ok(out)
    }
    /// A space as text, ready to keep. Asked for on its own, so nothing has to read it twice.
    pub fn save(&self, page: usize, space: &str) -> Result<String, String> { self.spaces.get(space).ok_or(NOT_IN)?.save(page) }
}
