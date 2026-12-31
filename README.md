# Morgana OS

A place to work that looks how you want: a wall of cards, spaces to talk in, personas, and small apps, on the phone first. It works with no account and no connection: it opens straight to home and keeps everything on the phone. Signing in shares spaces and lets things run while the phone is off.

Under it is the kernel, one small WebAssembly program written in Rust. It holds spaces, members, programs, items and the log. It has no clock, network, storage or chance: the host gives it the time and keeps the steps it returns. The same steps always give the same space, so the phone and the server run the same one.

| Path | What it is |
|---|---|
| `kernel/src/space.rs` | One space: roles, permission, the log, undo and redo |
| `kernel/src/world.rs` | What may be asked of the kernel, and who hears about a change |
| `kernel/src/lib.rs` | JSON in, JSON out |
| `worker/index.ts` | The front desk: who is asking, and which object to ask |
| `worker/clerk.ts` | Sign-in, the same as Rimi and Madeus |
| `worker/directory.ts` | Who has which Morgana ID |
| `worker/space/` | One object per space: the kernel, the log, live updates |
| `worker/person/` | One object per person: spaces, accounts, and a queue of work on its own alarm |
| `worker/externals/` | How things come in. `external.ts` says what an external is; `composio.ts` knows no app by name |
| `web/morgana.js` | The host's side, and the calls programs use |
| `web/checks.js` | The tests, the same in Node and on a phone |
| `web/personas.js` | How a persona answers. No model: she looks things up with only what she was given. The same on the phone and the server |
| `web/app/app.js` | Home, the Apps page, the plus, skins, notices, settings, the one search, starting up |
| `web/app/rooms.js` | The spaces on this phone: tried here at once, sent, then settled by the server's own steps. Waits with no signal |
| `web/app/page.js` | The outlet. A screen opens in place and the one below goes to sleep. Four places are always there: home, spaces, orders, apps |
| `web/app/ui.js`, `bar.js` | Views that redraw themselves, small sheets for a question, the bar at the top |
| `web/app/skin.js`, `sounds.js`, `art.js` | The skin's sentences, every sound, every picture. Metal is the one it starts with |
| `web/app/notices.js`, `tools.js` | Notices and notifications; recording, screenshots, files |
| `web/app/apps.js`, `apps/` | The list of apps and what each may touch; one file per app, loaded when opened |
| `web/check.html` | The kernel's tests, run on the phone in your hand, at `/check/` |
| `pack.mjs` | Puts the site together in `out/`. Nothing is compiled: the files are the app |

`npm run build` puts the site together, and is what Cloudflare runs. `npm run kernel` compiles the kernel (Rust with the `wasm32-unknown-unknown` target; `web/kernel.wasm` is kept in git, so Cloudflare does not need Rust). `npm run check` checks types, bundles the worker and runs every test against a pretend Clerk, Composio and feed. It must pass before a push.

## To add an external

Write one file in `worker/externals/` like `gmail.ts`, and add it to the list in `worker/externals/index.ts`. Say its name in Composio, what it can be told about, how often to look, and how to turn what it gives into items.

## To add an app

Write `web/app/apps/<id>.js`: `export default (v, { arg }) => { v.html = () => '…'; v.acts.name = arg => …; }`. Buttons say `data-do="name:arg"`. Add it to `APPS` and `LOAD` in `web/app/apps.js`, with `may`: the kinds of item it can see, add and change. The kernel holds it to that. Everything a person or a feed wrote goes through `esc`.

## To put it online

1. Cloudflare: Workers & Pages > Create > this repository. Name it `morgana-os`, build command `npm run build`.
2. Clerk: an app for Morgana. Its publishable key goes in `wrangler.jsonc`.
3. Composio: a new project for Morgana. Its key is the one secret, `COMPOSIO_API_KEY`, set in Cloudflare's dashboard. News is set up by itself the first time someone connects.

## Rules

- Everything that changes is a step in the log. Nothing changes any other way.
- A program can never do more than the member who added it. When they leave, it stops.
- Hidden, missing and binned things give the same answer.
- What an external brings is marked `outside`, and never writes over a person's edit.
- Undo takes back your own work only. A value someone changed since stays.
- `as` is trusted: the host must know who is asking before it calls. The worker lets a person act only as themselves, or as an app they have open (`madeus@tobi`), which gets the lesser of the two powers.
- Accounts belong to a person. A space gets what came in, never the key to where it came from.
- One job per file. An external never touches storage; a space never touches the network.

## Keeping it quick

- Nothing on screen follows the finger, blurs what is behind it or redraws while scrolling. The metal is a small ready-made picture in `web/tex/`.
- Only the screen on top is drawn. Sleeping ones catch up when they wake.
- Home shows the wall you had last time at once, before the kernel is ready. Each app's code is fetched while the phone is idle.
- Inside someone else's frame the address isn't ours, so the app doesn't use the browser's history there.

## Orders, next

Orders are Godtongue over the whole kernel and its calls: when this happens, or at this time, do these things. They run on the backend, with cron, limited like any program. The kernel already knows the sort `order`. The Orders page (`web/app/apps/orders.js`) writes them, reads each line back and keeps them as `order` items. Nothing runs them yet, and the page says so.

## Not done

- Live Godtongue. The skin and the songs read their own small set of sentences here.
- Files live inside each space's own database, up to 20 MB each. Selling storage means moving them to R2.
- Payments. Everything is free.
- Only Gmail and feeds bring things in so far.
- A phone can't photograph or record its other apps from a web page. Screenshots are of Morgana; the screen can be recorded on a computer.
- Moving into an account brings notes, tasks, songs, masters, media and scores. Old chats stay on the phone they were on.
- Tried in Chrome with a pretend Clerk, Composio and two phones. Not yet with the real ones.
