# Externals: the plan

An external brings something of yours from somewhere else into a space, so it can be seen beside everything else. Composio holds the sign-ins; Morgana never sees a password or a token. Prices here were read on composio.dev in December 2026.

## Works now, in tests with a pretend Composio

- One sign-in per person per app, used in any space they choose.
- Gmail comes in as mail. Feeds come in with no Composio at all.
- News arrives by webhook. If that fails, the person's own alarm looks for it.
- What comes in is marked `outside`, never writes over a person's edit, and is only information: nothing in it is followed as an instruction.

## Next, in this order

Each is one file in `worker/externals/`, like `gmail.ts`.

| | Comes in as | Why now |
|---|---|---|
| 1. Google Calendar | Dates | Today, on home, is the first thing anyone looks for |
| 2. Google Drive | Pages, with a thumbnail | Media and pages in one place |
| 3. Slack | Chats | Work that is already happening elsewhere |
| 4. Notion, then GitHub | Pages, tasks | For people who make things |

## Then, going out

Sending mail, making an event, posting a message. Each becomes an action in `web/api.js` (`externals.send` and so on) with the same four levels as everything else, and two rules of its own:

- It starts at Ask. The person sees the whole message and who it goes to before it leaves.
- It can't be undone, so the page says that.

## What it costs

| | Free | $29 a month |
|---|---|---|
| Calls | 100,000 a month, 20,000 of them on Composio's own app sign-ins | $29 of use, then by the call |
| Things arriving | 50,000 a month, 10,000 on their sign-ins | $0.003 each, $0.006 if they do the looking |
| Connected accounts on their sign-ins | 1,000 | $0.10 each above that |

Looking every 15 minutes is 2,880 calls a month for one account, so the free 20,000 is about 7 accounts. Being told instead of looking costs nothing while nothing happens. So: webhooks first, look rarely, and use Morgana's own Google sign-in before there are many people. Google has to approve that for mail, which takes time, so start it early.

## Needed from the owner

1. A Composio project only for Morgana, and its key in Cloudflare as `COMPOSIO_API_KEY`.
2. The Clerk app's publishable key in `wrangler.jsonc`.
