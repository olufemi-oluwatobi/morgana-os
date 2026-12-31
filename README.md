# Morgana OS

The kernel is one small WebAssembly program, written in Rust. It holds spaces, members, programs, items and the log. It has no clock, network, storage or chance: the host gives it the time and keeps the steps it returns. The same steps always give the same space, on a phone or a server.

| Path | What it is |
|---|---|
| `kernel/src/space.rs` | One space: roles, permission, the log, undo and redo |
| `kernel/src/world.rs` | What may be asked of the kernel, and who hears about a change |
| `kernel/src/lib.rs` | JSON in, JSON out |
| `web/morgana.js` | The host's side, and the calls programs use |
| `web/checks.js` | The tests, the same in Node and on a phone |
| `web/index.html` | The check page. `npm run page` puts it together in `out/` |

`npm run build` compiles the kernel (Rust with the `wasm32-unknown-unknown` target). `npm test` runs the tests.

## Rules

- Everything that changes is a step in the log. Nothing changes any other way.
- A program can never do more than the member who added it. When they leave, it stops.
- Hidden, missing and binned things give the same answer.
- What a door brings is marked `outside`, and never writes over a person's edit.
- Undo takes back your own work only. A value someone changed since stays.
- `as` is trusted: the host must know who is asking before it calls. The kernel does not check passwords.

## Not done

- Two devices changing one space while apart. Steps must arrive in order for now.
- Files, views, surfaces, jobs, `offer`/`do`, `ask` and `think`.
- Memory: 50,000 items take about 125 MB, because the log stays in memory beside them.
- Search with no matches reads everything: about 40 ms on a computer, 170 ms in a browser slowed four times.
