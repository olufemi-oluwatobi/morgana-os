//! One space: its members, its programs, its items, and the log they all come from.
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet, HashMap, VecDeque};

pub type Fields = BTreeMap<String, Value>;

/// An item's own fields: a short sorted list, because a tree for two or three of them costs a phone too much memory.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Bag(Box<[(Box<str>, Value)]>);
impl Bag {
    pub fn get(&self, k: &str) -> Option<&Value> { self.0.binary_search_by(|(x, _)| (**x).cmp(k)).ok().map(|i| &self.0[i].1) }
    pub fn iter(&self) -> impl Iterator<Item = (&str, &Value)> { self.0.iter().map(|(k, v)| (&**k, v)) }
    fn set(&mut self, k: &str, v: Option<Value>) {
        let mut l = std::mem::take(&mut self.0).into_vec();
        match (l.binary_search_by(|(x, _)| (**x).cmp(k)), v) { (Ok(i), Some(v)) => l[i].1 = v, (Ok(i), None) => { l.remove(i); } (Err(i), Some(v)) => l.insert(i, (k.into(), v)), _ => {} }
        self.0 = l.into_boxed_slice();
    }
}
impl From<Fields> for Bag { fn from(f: Fields) -> Self { Bag(f.into_iter().filter(|(_, v)| !v.is_null()).map(|(k, v)| (k.into_boxed_str(), v)).collect()) } }
impl Serialize for Bag { fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> { s.collect_map(self.iter()) } }
impl<'de> Deserialize<'de> for Bag { fn deserialize<D: serde::Deserializer<'de>>(d: D) -> Result<Self, D::Error> { Fields::deserialize(d).map(Into::into) } }

/// How many steps back undo can reach. The host keeps every step; the kernel remembers only this many.
pub const REACH: usize = 2000;
/// Items in one saved page.
pub const PAGE: usize = 1000;

fn mix(h: u64, s: &str) -> u64 { s.bytes().chain([0]).fold(h, |h, b| (h ^ b as u64).wrapping_mul(0x100000001b3)) }
const SEED: u64 = 0xcbf29ce484222325;
/// An external's words, as a number small enough for JavaScript to carry whole.
pub fn mark(v: &Value) -> u64 { mix(SEED, &v.to_string()) >> 12 }

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role { Look, Add, Change, Manage }

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Sort { App, Persona, Order, External }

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
    pub id: Box<str>,
    pub kind: Box<str>,
    pub by: Box<str>,
    pub at: u64,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")] pub outside: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub source: Option<Box<str>>,
    /// Marks of what the external last said, so an external never writes over your own edit.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")] pub said: BTreeMap<String, u64>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")] pub gone: bool,
    pub f: Bag,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "lowercase")]
pub enum Op {
    Add { item: Item },
    Set { id: String, key: String, was: Option<Value>, now: Option<Value> },
    Gone { id: String, was: bool, now: bool },
    Said { id: String, now: BTreeMap<String, u64> },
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

/// What undo needs to know about a step, and no more.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Past { Add(Box<str>), Set(Box<str>, Box<str>, Option<Value>, Option<Value>), Gone(Box<str>, bool, bool) }

/// A space without its items, which follow in pages.
#[derive(Serialize, Deserialize)]
pub struct Saved { n: u64, name: String, members: BTreeMap<String, Role>, programs: BTreeMap<String, Program>, past: VecDeque<(u64, Vec<Past>)>, undo: BTreeMap<String, Vec<u64>>, redo: BTreeMap<String, Vec<u64>> }

#[derive(Default)]
pub struct Space {
    pub name: String,
    pub members: BTreeMap<String, Role>,
    pub programs: BTreeMap<String, Program>,
    /// In the order they came.
    pub list: Vec<Item>,
    index: HashMap<Box<str>, u32>,
    pub sources: HashMap<Box<str>, u32>,
    /// How many steps there have been.
    pub n: u64,
    past: VecDeque<(u64, Vec<Past>)>,
    undo: BTreeMap<String, Vec<u64>>,
    redo: BTreeMap<String, Vec<u64>>,
}

pub const NOTHING: &str = "There is nothing there.";

/// Is there a word in here that starts like this? `w` is already lower case.
fn word_in(text: &str, w: &str) -> bool {
    let edge = |t: &str, p: usize| !t[..p].chars().next_back().is_some_and(char::is_alphanumeric);
    if !w.is_ascii() { let t = text.to_lowercase(); let found = t.match_indices(w).any(|(p, _)| edge(&t, p)); return found }
    let (t, b) = (text.as_bytes(), w.as_bytes());
    memchr::memchr2_iter(b[0], b[0].to_ascii_uppercase(), t).any(|p| t.len() - p >= b.len() && t[p..p + b.len()].eq_ignore_ascii_case(b) && edge(text, p))
}
fn value_has(v: &Value, w: &str) -> bool {
    match v { Value::String(s) => word_in(s, w), Value::Array(a) => a.iter().any(|x| value_has(x, w)), Value::Object(o) => o.values().any(|x| value_has(x, w)), _ => false }
}
impl Item { pub fn has(&self, w: &str) -> bool { self.f.iter().any(|(_, v)| value_has(v, w)) } }

/// Names are people ("tobi"), programs ("madeus"), or a program used by a person ("madeus@tobi").
pub fn good_name(s: &str) -> bool { !s.is_empty() && s.len() <= 60 && s.chars().all(|c| c.is_alphanumeric() || "._-".contains(c)) }
fn split(who: &str) -> (&str, Option<&str>) { who.split_once('@').map_or((who, None), |(p, m)| (p, Some(m))) }
fn has(set: &BTreeSet<String>, kind: &str) -> bool { set.contains(kind) || set.contains("*") }

impl Space {
    /// The role a member has, or the most a program's owner could do.
    /// A program someone is using gets the lesser of the two, so opening an app never lends anyone its owner's power.
    fn role(&self, who: &str) -> Option<Role> {
        let (name, user) = split(who);
        match (self.programs.get(name), user) {
            (Some(p), None) => self.members.get(&p.owner).copied(),
            (Some(p), Some(u)) => Some((*self.members.get(&p.owner)?).min(*self.members.get(u)?)),
            (None, None) => self.members.get(name).copied(),
            (None, Some(_)) => None,
        }
    }
    fn program(&self, who: &str) -> Option<&Program> { self.programs.get(split(who).0) }
    pub fn role_of(&self, who: &str) -> Option<Role> { self.role(who) }
    pub fn is_member(&self, who: &str) -> bool { self.role(who).is_some() }
    pub fn can_see(&self, who: &str, kind: &str) -> bool {
        self.role(who).is_some() && self.program(who).map_or(true, |p| p.sort != Sort::External && has(&p.see, kind))
    }
    pub fn can_add(&self, who: &str, kind: &str) -> bool {
        self.role(who) >= Some(Role::Add) && self.program(who).map_or(true, |p| has(&p.add, kind))
    }
    pub fn can_change(&self, who: &str, kind: &str) -> bool {
        self.role(who) >= Some(Role::Change) && self.program(who).map_or(true, |p| p.sort != Sort::External && has(&p.change, kind))
    }
    /// Only people manage. A program never can, whoever owns it.
    pub fn can_manage(&self, who: &str) -> bool { self.program(who).is_none() && self.members.get(who) == Some(&Role::Manage) }
    pub fn is_external(&self, who: &str) -> bool { self.program(who).is_some_and(|p| p.sort == Sort::External) }

    /// An item this one may know about. Hidden, missing and binned all look the same.
    pub fn item(&self, id: &str) -> Option<&Item> { self.index.get(id).map(|i| &self.list[*i as usize]) }
    fn item_mut(&mut self, id: &str) -> Option<&mut Item> { self.index.get(id).map(|i| &mut self.list[*i as usize]) }
    pub fn seen(&self, who: &str, id: &str) -> Option<&Item> { self.item(id).filter(|i| !i.gone && self.can_see(who, &i.kind)) }

    fn apply(&mut self, op: Op) {
        match op {
            Op::Add { item } => {
                if self.index.contains_key(&item.id) { return }
                let at = self.list.len() as u32;
                if let Some(s) = &item.source { self.sources.insert(s.clone(), at); }
                self.index.insert(item.id.clone(), at); self.list.push(item);
            }
            Op::Set { id, key, now, .. } => if let Some(i) = self.item_mut(&id) { i.f.set(&key, now) },
            Op::Gone { id, now, .. } => if let Some(i) = self.item_mut(&id) { i.gone = now },
            Op::Said { id, now } => if let Some(i) = self.item_mut(&id) { i.said = now },
            Op::Name { now } => self.name = now,
            Op::Member { who, now } => { match now { Some(r) => { self.members.insert(who, r); } None => { self.members.remove(&who); } } }
            Op::Program { id, now } => { match now { Some(p) => { self.programs.insert(id, p); } None => { self.programs.remove(&id); } } }
        }
    }
    /// The only way anything changes. Loading a log runs the same code, so the same steps always give the same space.
    pub fn commit(&mut self, s: Step) -> Result<(), String> {
        if s.n != self.n + 1 { return Err(format!("Step {} came when step {} was due.", s.n, self.n + 1)) }
        self.n = s.n;
        // asking for something, and the answer, are not changes to undo: undo goes to the last real one
        let asked = |id: &str| self.item(id).is_some_and(|i| &*i.kind == "proposal");
        let past: Vec<Past> = s.ops.iter().filter_map(|o| match o {
            Op::Add { item } if &*item.kind == "proposal" => None,
            Op::Set { id, .. } | Op::Gone { id, .. } if asked(id) => None,
            Op::Add { item } => Some(Past::Add(item.id.clone())),
            Op::Set { id, key, was, now } => Some(Past::Set(id.as_str().into(), key.as_str().into(), was.clone(), now.clone())),
            Op::Gone { id, was, now } => Some(Past::Gone(id.as_str().into(), *was, *now)),
            _ => None }).collect();
        let about_items = !past.is_empty();
        match (s.turn, s.of) {
            (Turn::Undo, Some(of)) => { self.undo.entry(s.by.clone()).or_default().pop(); self.redo.entry(s.by.clone()).or_default().push(of) }
            (Turn::Redo, Some(of)) => { self.redo.entry(s.by.clone()).or_default().pop(); self.undo.entry(s.by.clone()).or_default().push(of) }
            _ if about_items => { self.undo.entry(s.by.clone()).or_default().push(s.n); self.redo.remove(&s.by); }
            _ => {}
        }
        for l in [&mut self.undo, &mut self.redo] { if let Some(v) = l.get_mut(&s.by) { if v.len() > REACH { v.remove(0); } } }
        if about_items { self.past.push_back((s.n, past)); if self.past.len() > REACH { self.past.pop_front(); } }
        for op in s.ops { self.apply(op) }
        Ok(())
    }
    /// Works out the steps back (or forward again). A value someone else has changed since is left as they put it.
    pub fn turn(&self, who: &str, back: bool) -> Option<(u64, Vec<Op>, u32)> {
        let of = *if back { self.undo.get(who) } else { self.redo.get(who) }?.last()?;
        let step = &self.past.get(self.past.binary_search_by_key(&of, |p| p.0).ok()?)?.1;
        let (mut ops, mut left) = (vec![], 0);
        // several changes to one value in one step are followed as they go
        let mut live: HashMap<(Box<str>, Box<str>), Option<Value>> = HashMap::new();
        let mut set = |id: &Box<str>, key: &Box<str>, from: &Option<Value>, to: &Option<Value>, ops: &mut Vec<Op>| {
            let k = (id.clone(), key.clone());
            let is = live.get(&k).cloned().unwrap_or_else(|| self.item(id).and_then(|i| i.f.get(key).cloned()));
            if &is == from { live.insert(k, to.clone()); ops.push(Op::Set { id: id.to_string(), key: key.to_string(), was: is, now: to.clone() }) } else { left += 1 }
        };
        let mut one = |op: &Past| match op {
            Past::Set(id, key, was, now) => if back { set(id, key, now, was, &mut ops) } else { set(id, key, was, now, &mut ops) },
            Past::Gone(id, was, now) => { let (from, to) = if back { (*now, *was) } else { (*was, *now) };
                if self.item(id).is_some_and(|i| i.gone == from) { ops.push(Op::Gone { id: id.to_string(), was: from, now: to }) } }
            Past::Add(id) => if self.item(id).is_some_and(|i| i.gone != back) { ops.push(Op::Gone { id: id.to_string(), was: !back, now: back }) },
        };
        if back { step.iter().rev().for_each(&mut one) } else { step.iter().for_each(&mut one) }
        Some((of, ops, left))
    }
    /// A short number for everything that can be seen here. Two copies that agree have the same one.
    pub fn print(&self) -> String {
        let mut h = SEED;
        let mut eat = |s: &str| h = mix(h, s);
        eat(&self.name);
        for (w, r) in &self.members { eat(w); eat(&format!("{r:?}")) }
        for (w, p) in &self.programs { eat(w); eat(&serde_json::to_string(p).unwrap_or_default()) }
        let mut ids: Vec<_> = self.list.iter().filter(|i| !i.gone).collect();
        ids.sort_by(|a, b| a.id.cmp(&b.id));
        for i in ids { eat(&serde_json::to_string(i).unwrap_or_default()) }
        format!("{h:016x}")
    }

    /// Page 0 is everything but the items. The items follow, PAGE at a time, until a page is empty.
    pub fn save(&self, page: usize) -> Result<String, String> {
        if page > 0 { return match self.list.chunks(PAGE).nth(page - 1) { Some(l) => serde_json::to_string(l).map_err(|e| e.to_string()), None => Ok(String::new()) } }
        #[derive(Serialize)]
        struct View<'a> { n: u64, name: &'a str, members: &'a BTreeMap<String, Role>, programs: &'a BTreeMap<String, Program>, past: &'a VecDeque<(u64, Vec<Past>)>, undo: &'a BTreeMap<String, Vec<u64>>, redo: &'a BTreeMap<String, Vec<u64>> }
        serde_json::to_string(&View { n: self.n, name: &self.name, members: &self.members, programs: &self.programs, past: &self.past, undo: &self.undo, redo: &self.redo }).map_err(|e| e.to_string())
    }
    pub fn restore(s: Saved) -> Space {
        Space { n: s.n, name: s.name, members: s.members, programs: s.programs, past: s.past, undo: s.undo, redo: s.redo, ..Default::default() }
    }
    pub fn refill(&mut self, items: Vec<Item>) { for item in items { self.apply(Op::Add { item }) } }
}
