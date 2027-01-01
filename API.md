# Morgana's API

This page is written from `web/api.js` by `node docs.mjs`. Don't edit it by hand.

One list of actions, used by three callers: the app itself, the spells people make, and an AI someone lets in. The kernel checks every one, so no caller can get past what it was given.

## Permission

For each kind of thing (notes, tasks, chats, files, folders, sites, masters, songs and so on) a helper has one of four:

| | |
|---|---|
| Off | It can't tell whether there are any |
| See | It can read them |
| Ask | It can suggest a change. Nothing happens until the person says yes |
| Do | It can change them. The person can undo it |

- A helper never has more than the person who let it in.
- Whoever let it in can change what it may do, undo its last change, or let it go. Its key stops at once.
- "Only you" means a person, in the app. No helper or spell can do it: inviting, roles, clearing notices, recording.

## Things

The plain way in. Every note, task, page and picture is a thing with a kind and some fields.

| Action | What it does | Takes | Who |
|---|---|---|---|
| `things.find` | Find things in this space, newest first. Give a kind, some words, or both. | `kind`?, `words`?, `limit`? | Anyone let in |
| `things.get` | Get one thing, whole. | `id` | Anyone let in |
| `things.add` | Add a thing. A note has title and text. A task has title and due (milliseconds). A master has title and text with [blanks]. A song has title and say. A spell has title and say. | `kind`, `fields` | Anyone let in |
| `things.change` | Change some fields of a thing. Fields you leave out stay as they are. Null takes a field away. | `id`, `set` | Anyone let in |
| `things.bin` | Take a thing away. It can be undone. | `id` | Anyone let in |
| `things.undo` | Undo the last change you made yourself. Never anyone else’s. | – | Anyone let in |

## Spaces

A space is a chat with channels. People, personas and helpers are in it.

| Action | What it does | Takes | Who |
|---|---|---|---|
| `spaces.about` | What this space is called, who is in it, its channels, and what you may do here. | – | Anyone let in |
| `spaces.read` | Read what was said in a channel, oldest first. | `channel`?, `limit`? | Anyone let in |
| `spaces.say` | Say something in a channel. | `text`, `channel`?, `about`? | Anyone let in |
| `spaces.channel` | Start a new channel. | `title` | Anyone let in |
| `spaces.list` | The spaces you are in. | – | Only you |
| `spaces.make` | Make a new space. | `name` | Only you |
| `spaces.invite` | Ask someone to join, by Morgana ID. They choose. | `who`, `role` | Only you |
| `spaces.role` | Change what a member may do. | `who`, `role` | Only you |
| `spaces.remove` | Take a member, or yourself, out of the space. | `who` | Only you |

## Notices

The bell on home, the bar at the top, and the phone when Morgana is closed.

| Action | What it does | Takes | Who |
|---|---|---|---|
| `notices.send` | Tell the person something now. Use it when they need to know, not for every step. | `title`, `text`?, `open`? | Anyone let in |
| `notices.remind` | Tell the person something at a time. The same name again moves it. | `name`, `title`, `at`, `text`? | Anyone let in |
| `notices.forget` | Cancel a reminder you set. | `name` | Anyone let in |
| `notices.list` | What is waiting behind the bell. | – | Only you |
| `notices.clear` | Clear one notice, or all of them. | `id`? | Only you |

## Spells

Something that gets done, or something to use. It can have sentences, a screen of its own, or both. Anyone, or an AI, can make one.

| Action | What it does | Takes | Who |
|---|---|---|---|
| `spells.list` | The spells in this space, and the spellbook each is in. | – | Anyone let in |
| `spells.read` | Get one spell: what it does in sentences, and the HTML of its screen if it has one. | `id` | Anyone let in |
| `spells.make` | Make a spell. Give say, html, or both. say is one sentence a line, starting with when: “Every Friday at 9.” or “When news comes in that says ghostwriting.”, then “Tell me about it.” html is one page with its styles and script inside, for a tool, a view or a game. It runs sealed off. In its script, await morgana.do("things.find", { kind: "task" }) uses this API, and the person is asked the first time. A spell that is let in can’t reach the internet, so load nothing from outside. | `title`, `say`?, `html`?, `book`? | Anyone let in |
| `spells.change` | Change a spell: its sentences, its screen, its name or its book. A new screen shows at once where it is open, and is asked again for what it may do. | `id`, `say`?, `html`?, `title`?, `book`? | Anyone let in |
| `spells.open` | Open a spell, or a thing in it. | `id`, `thing`? | Only you |
| `spells.pin` | Put a spell on the wall, or take it off. | `id`, `on`? | Only you |

## Store

What passes from one Morgana to another. A pack is one thing, as text.

| Action | What it does | Takes | Who |
|---|---|---|---|
| `store.list` | What the Store has: skins, personas and spells. | `sort`? | Only you |
| `store.get` | Get something from the Store. | `id` | Only you |
| `store.pack` | Turn a skin, master, song, spell, note or persona into a pack that anyone can open in theirs. | `id` | Anyone let in |
| `store.open` | Open a pack someone gave you, and keep what is in it. | `pack` | Anyone let in |

## Files

Pictures, sounds, clips and documents, and the folders anything can go in.

| Action | What it does | Takes | Who |
|---|---|---|---|
| `media.list` | The files in this space, newest first. | `type`?, `folder`?, `limit`? | Anyone let in |
| `media.read` | Get the file itself: a picture to look at, a sound to hear, or the words of a text file. Up to 4 MB. | `id` | Anyone let in |
| `media.add` | Keep a file. Give data in base64, or text for a text file. Up to 4 MB. | `title`, `type`, `data`?, `text`?, `folder`? | Anyone let in |
| `media.folders` | The folders in this space. in is the folder a folder sits in. | – | Anyone let in |
| `media.folder` | Make a folder. | `title`, `folder`? | Anyone let in |
| `media.move` | Put a thing in a folder: a file, a note, a master, a song, a spell or a folder. Leave folder out to take it out of the one it is in. | `id`, `folder`? | Anyone let in |
| `media.rename` | Give a file a new name. | `id`, `title` | Anyone let in |
| `media.say` | Put a file in a channel. | `id`, `channel`? | Anyone let in |
| `media.record` | Start recording: a voice note, a clip, or a picture of Morgana. | `what`, `seconds`? | Only you |

## Asking first

What was asked for and is waiting for a yes.

| Action | What it does | Takes | Who |
|---|---|---|---|
| `asks.list` | What you asked for that needs a yes, and what the person said. | – | Anyone let in |

A `?` means it can be left out.

## Calling it

**From an AI (Claude, ChatGPT and others).** Settings > AI helpers > Let one in. That gives an address, `/mcp`, and a key. In the AI app, add a custom connector with that address, no sign in, and a request header `Authorization: Bearer <key>`. The names there use `_` for the dot: `things_find`.

**From anything that can send a request.**

```
POST /api/do
Authorization: Bearer mg_...

{ "action": "things.add", "input": { "kind": "task", "fields": { "title": "Call Kemi" } } }
```

The answer is `{ "ok": ... }` or `{ "no": "why, in plain words" }`. 90 calls a minute for each helper.

**From a spell with its own screen.** In its script:

```
const { things } = await morgana.do('things.find', { kind: 'task' });
```

The person is asked the first time it wants something. From then on the page can't reach the internet: it can see your things or go online, never both. If its page changes, it asks again.
