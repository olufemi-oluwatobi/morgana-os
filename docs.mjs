// Writes API.md from the list of actions itself, so the two can't disagree. `npm test` fails if they do.
import { writeFileSync } from 'node:fs';
import { ACTIONS, KINDS } from './web/api.js';
const PARTS = [['things', 'Things', 'The plain way in. Every note, task, page and picture is a thing with a kind and some fields.'], ['spaces', 'Spaces', 'A space is a chat with channels. People, personas and helpers are in it.'], ['notices', 'Notices', 'The bell on home, the bar at the top, and the phone when Morgana is closed.'], ['spells', 'Spells', 'Something that gets done, or something to use. It can have sentences, a screen of its own, or both. Anyone, or an AI, can make one.'], ['store', 'Store', 'What passes from one Morgana to another. A pack is one thing, as text.'], ['media', 'Files', 'Pictures, sounds, clips and documents, and the folders anything can go in.'], ['asks', 'Asking first', 'What was asked for and is waiting for a yes.']];
const row = ([name, a]) => `| \`${name}\` | ${a.says} | ${Object.entries(a.in).map(([k, [, , must]]) => `\`${k}\`${must ? '' : '?'}`).join(', ') || '–'} | ${a.own ? 'Only you' : 'Anyone let in'} |`;
export const text = () => `# Morgana's API

This page is written from \`web/api.js\` by \`node docs.mjs\`. Don't edit it by hand.

One list of actions, used by three callers: the app itself, the spells people make, and an AI someone lets in. The kernel checks every one, so no caller can get past what it was given.

## Permission

For each kind of thing (${Object.values(KINDS).slice(0, 8).join(', ').toLowerCase()} and so on) a helper has one of four:

| | |
|---|---|
| Off | It can't tell whether there are any |
| See | It can read them |
| Ask | It can suggest a change. Nothing happens until the person says yes |
| Do | It can change them. The person can undo it |

- A helper never has more than the person who let it in.
- Whoever let it in can change what it may do, undo its last change, or let it go. Its key stops at once.
- "Only you" means a person, in the app. No helper or spell can do it: inviting, roles, clearing notices, recording.

${PARTS.map(([p, n, w]) => `## ${n}\n\n${w}\n\n| Action | What it does | Takes | Who |\n|---|---|---|---|\n${Object.entries(ACTIONS).filter(([k]) => k.startsWith(p + '.')).map(row).join('\n')}`).join('\n\n')}

A \`?\` means it can be left out.

## Calling it

**From an AI (Claude, ChatGPT and others).** Settings > AI helpers > Let one in. That gives an address, \`/mcp\`, and a key. In the AI app, add a custom connector with that address, no sign in, and a request header \`Authorization: Bearer <key>\`. The names there use \`_\` for the dot: \`things_find\`.

**From anything that can send a request.**

\`\`\`
POST /api/do
Authorization: Bearer mg_...

{ "action": "things.add", "input": { "kind": "task", "fields": { "title": "Call Kemi" } } }
\`\`\`

The answer is \`{ "ok": ... }\` or \`{ "no": "why, in plain words" }\`. 90 calls a minute for each helper.

**From a spell with its own screen.** In its script:

\`\`\`
const { things } = await morgana.do('things.find', { kind: 'task' });
\`\`\`

The person is asked the first time it wants something. From then on the page can't reach the internet: it can see your things or go online, never both. If its page changes, it asks again.
`;
if (process.argv[1]?.endsWith('docs.mjs')) writeFileSync('API.md', text());
