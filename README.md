# Morgana OS

The kernel is one small WebAssembly program, written in Rust. It holds spaces, members, programs, items and the log. It has no clock, network, storage or chance: the host gives it the time and keeps the steps it returns. The same steps always give the same space, on a phone or a server.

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
| `web/index.html` | The check page. `npm run page` puts it together in `out/` |

`npm run build` compiles the kernel (Rust with the `wasm32-unknown-unknown` target; `web/kernel.wasm` is kept in git, so Cloudflare does not need Rust). `npm run check` checks types, bundles the worker and runs every test against a pretend Clerk, Composio and feed. It must pass before a push.

## To add an external

Write one file in `worker/externals/` like `gmail.ts`, and add it to the list in `worker/externals/index.ts`. Say its name in Composio, what it can be told about, how often to look, and how to turn what it gives into items.

## To put it online

1. Cloudflare: Workers & Pages > Create > this repository. Name it `morgana-os`, build command `npm run page`.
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

## Not done

- Changing things with no connection. A phone keeps a copy and catches up, but the server decides the order.
- Files, views, surfaces, jobs, `offer`/`do`, `ask` and `think`.
- Being asked before joining a space. An invite adds you at once.
- The app's own screens: sign-in, the Wall and the skins are not joined to this yet.
- Search with no matches reads everything: about 17 ms for 50,000 items on a computer.
