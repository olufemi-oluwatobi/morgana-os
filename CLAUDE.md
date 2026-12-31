# Working on Morgana

- Read `README.md` first: it says what each file is for and what isn't done.
- Free Cloudflare plan only. Don't add D1, a paid service or a model that writes answers without asking.
- Home is the wall: Spaces and Orders are the core and stay on top, the apps are below, and the Store is one of them. There is no stack.
- Orders can be written and read back, but nothing runs them until the owner says so. The page must keep saying that.
- A Space is a chat with channels, where people and personas are members. What brings things in is an External.
- Words in the app are plain and short, and never mention models or servers.
- The kernel decides what is allowed. Never check permission only on the screen.
- Everything a person, a feed or a file wrote goes through `esc` before it is shown. Other sites and people's own pages open only in the sealed window in `apps/inside.js`.
- Looks come from the skin's variables. Look at a change in all five skins, at 360 to 430 px wide.
- No keys in the repository. `COMPOSIO_API_KEY` is set in Cloudflare's dashboard.
- `npm run check` must pass before a push. A push to `main` deploys.
