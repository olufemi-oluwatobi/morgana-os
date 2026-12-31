//! One space: its members, its programs, its items, and the log they all come from.
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet, HashMap};

pub type Fields = BTreeMap<String, Value>;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role { Look, Add, Change, Manage }

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Sort { App, Persona, Order, Door }

/// Something that runs in a space for a member. It can never do more than that member can.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Program {
    pub sort: Sort,
    #[serde(default)] pub owner: String,
    #[serde(default)] pub see: BTreeSet<String>,
    #[serde(default)] pub add: BTreeSet<String>,
    #[serde(default)] pub change: BTreeSet<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Item {
    pub id: String,
    pub kind: String,
    pub by: String,
    pub at: u64,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")] pub outside: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub source: Option<String>,
    /// What the door last said, so a door never writes over your own edit.
    #[serde(default, skip_serializing_if = "Fields::is_empty")] pub said: Fields,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")] pub gone: bool,
    pub f: Fields,
    #[serde(skip)] pub words: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "lowercase")]
pub enum Op {
    Add { item: Item },
    Set { id: String, key: String, was: Option<Value>, now: Option<Value> },
    Gone { id: String, was: bool, now: bool },
    Said { id: String, now: Fields },
    Name { now: String },
    Member { who: String, now: Option<Role> },
    Program { id: String, now: Option<Program> },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Turn { Do, Undo, Redo }

/// One line of the log. `of` is the step an undo or redo is about.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Step {
    pub n: u64,
    pub at: u64,
    pub by: String,
    pub turn: Turn,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub of: Option<u64>,
    pub ops: Vec<Op>,
}

#[derive(Default)]
pub struct Space {
    pub name: String,
    pub members: BTreeMap<String, Role>,
    pub programs: BTreeMap<String, Program>,
    pub items: HashMap<String, Item>,
    pub order: Vec<String>,
    pub sources: HashMap<String, String>,
    pub log: Vec<Step>,
    undo: HashMap<String, Vec<u64>>,
    redo: HashMap<String, Vec<u64>>,
}

pub const NOTHING: &str = "There is nothing there.";

fn gather(v: &Value, out: &mut String) {
    match v {
        Value::String(s) => { out.push_str(&s.to_lowercase()); out.push(' ') }
        Value::Array(a) => a.iter().for_each(|x| gather(x, out)),
        Value::Object(o) => o.values().for_each(|x| gather(x, out)),
        _ => {}
    }
}
impl Item {
    pub fn index(&mut self) {
        let mut s = String::new();
        if let Some(t) = self.f.get("title") { gather(t, &mut s) }
        for (k, v) in &self.f { if k != "title" { gather(v, &mut s) } }
        self.words = s;
    }
}
fn has(set: &BTreeSet<String>, kind: &str) -> bool { set.contains(kind) || set.contains("*") }

impl Space {
    /// The role a member has, or the most a program's owner could do.
    fn role(&self, who: &str) -> Option<Role> {
        match self.programs.get(who) { Some(p) => self.members.get(&p.owner).copied(), None => self.members.get(who).copied() }
    }
    pub fn is_member(&self, who: &str) -> bool { self.role(who).is_some() }
    pub fn can_see(&self, who: &str, kind: &str) -> bool {
        self.role(who).is_some() && self.programs.get(who).map_or(true, |p| p.sort != Sort::Door && has(&p.see, kind))
    }
    pub fn can_add(&self, who: &str, kind: &str) -> bool {
        self.role(who) >= Some(Role::Add) && self.programs.get(who).map_or(true, |p| has(&p.add, kind))
    }
    pub fn can_change(&self, who: &str, kind: &str) -> bool {
        self.role(who) >= Some(Role::Change) && self.programs.get(who).map_or(true, |p| p.sort != Sort::Door && has(&p.change, kind))
    }
    /// Only people manage. A program never can, whoever owns it.
    pub fn can_manage(&self, who: &str) -> bool { !self.programs.contains_key(who) && self.members.get(who) == Some(&Role::Manage) }
    pub fn is_door(&self, who: &str) -> bool { self.programs.get(who).is_some_and(|p| p.sort == Sort::Door) }

    /// An item this one may know about. Hidden, missing and binned all look the same.
    pub fn seen(&self, who: &str, id: &str) -> Option<&Item> { self.items.get(id).filter(|i| !i.gone && self.can_see(who, &i.kind)) }

    fn apply(&mut self, op: &Op) {
        match op {
            Op::Add { item } => {
                let mut i = item.clone(); i.index();
                if let Some(s) = &i.source { self.sources.insert(s.clone(), i.id.clone()); }
                if self.items.insert(i.id.clone(), i.clone()).is_none() { self.order.push(i.id) }
            }
            Op::Set { id, key, now, .. } => if let Some(i) = self.items.get_mut(id) {
                match now { Some(v) => { i.f.insert(key.clone(), v.clone()); } None => { i.f.remove(key); } }
                i.index();
            },
            Op::Gone { id, now, .. } => if let Some(i) = self.items.get_mut(id) { i.gone = *now },
            Op::Said { id, now } => if let Some(i) = self.items.get_mut(id) { i.said = now.clone() },
            Op::Name { now } => self.name = now.clone(),
            Op::Member { who, now } => { match now { Some(r) => { self.members.insert(who.clone(), *r); } None => { self.members.remove(who); } } }
            Op::Program { id, now } => { match now { Some(p) => { self.programs.insert(id.clone(), p.clone()); } None => { self.programs.remove(id); } } }
        }
    }
    /// The only way anything changes. Loading a log runs the same code, so the same steps always give the same space.
    pub fn commit(&mut self, s: Step) -> Result<(), String> {
        if s.n != self.log.len() as u64 + 1 { return Err(format!("Step {} came when step {} was due.", s.n, self.log.len() + 1)) }
        for op in &s.ops { self.apply(op) }
        let about_items = s.ops.iter().any(|o| matches!(o, Op::Add { .. } | Op::Set { .. } | Op::Gone { .. }));
        match (s.turn, s.of) {
            (Turn::Undo, Some(of)) => { self.undo.entry(s.by.clone()).or_default().pop(); self.redo.entry(s.by.clone()).or_default().push(of) }
            (Turn::Redo, Some(of)) => { self.redo.entry(s.by.clone()).or_default().pop(); self.undo.entry(s.by.clone()).or_default().push(of) }
            _ if about_items => { self.undo.entry(s.by.clone()).or_default().push(s.n); self.redo.remove(&s.by); }
            _ => {}
        }
        self.log.push(s);
        Ok(())
    }
    /// Works out the steps back (or forward again). A value someone else has changed since is left as they put it.
    pub fn turn(&self, who: &str, back: bool) -> Option<(u64, Vec<Op>, u32)> {
        let of = *if back { self.undo.get(who) } else { self.redo.get(who) }?.last()?;
        let step = self.log.get(of as usize - 1)?;
        let (mut ops, mut left) = (vec![], 0);
        // several changes to one value in one step are followed as they go
        let mut live: HashMap<(String, String), Option<Value>> = HashMap::new();
        let mut set = |id: &String, key: &String, from: &Option<Value>, to: &Option<Value>, ops: &mut Vec<Op>| {
            let k = (id.clone(), key.clone());
            let is = live.get(&k).cloned().unwrap_or_else(|| self.items.get(id).and_then(|i| i.f.get(key).cloned()));
            if &is == from { live.insert(k, to.clone()); ops.push(Op::Set { id: id.clone(), key: key.clone(), was: is, now: to.clone() }) } else { left += 1 }
        };
        let mut one = |op: &Op| match op {
            Op::Set { id, key, was, now } => if back { set(id, key, now, was, &mut ops) } else { set(id, key, was, now, &mut ops) },
            Op::Gone { id, was, now } => { let (from, to) = if back { (*now, *was) } else { (*was, *now) };
                if self.items.get(id).is_some_and(|i| i.gone == from) { ops.push(Op::Gone { id: id.clone(), was: from, now: to }) } }
            Op::Add { item } => if self.items.get(&item.id).is_some_and(|i| i.gone != back) { ops.push(Op::Gone { id: item.id.clone(), was: !back, now: back }) },
            _ => {}
        };
        if back { step.ops.iter().rev().for_each(&mut one) } else { step.ops.iter().for_each(&mut one) }
        Some((of, ops, left))
    }
    /// A short number for everything that can be seen here. Two copies that agree have the same one.
    pub fn print(&self) -> String {
        let mut h: u64 = 0xcbf29ce484222325;
        let mut eat = |s: &str| for b in s.bytes().chain([0]) { h ^= b as u64; h = h.wrapping_mul(0x100000001b3) };
        eat(&self.name);
        for (w, r) in &self.members { eat(w); eat(&format!("{r:?}")) }
        for (w, p) in &self.programs { eat(w); eat(&serde_json::to_string(p).unwrap_or_default()) }
        let mut ids: Vec<_> = self.items.values().filter(|i| !i.gone).collect();
        ids.sort_by(|a, b| a.id.cmp(&b.id));
        for i in ids { eat(&serde_json::to_string(i).unwrap_or_default()) }
        format!("{h:016x}")
    }
}
