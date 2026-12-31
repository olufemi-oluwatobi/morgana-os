# Working on Morgana

- Read `README.md` first: it says what each file is for and what isn't done.
- Free Cloudflare plan only. Don't add D1, a paid service or a model that writes answers without asking.
- Four places are always at the bottom: Home (the wall), Spaces, Orders and Apps, with the plus in the middle. The Store is an app. The skin is in Settings, and Settings and Notices are buttons on Home.
- Screens open in place, in the outlet. They never slide, grow or sit on top like a sheet. Sheets are only for a short question.
- Metal is the default skin. No pixel art and no pixel skin. Every app has the main page's background; its own colour is only at the top and on its buttons.
- Orders can be written and read back, but nothing runs them until the owner says so. The page must keep saying that.
- A Space is a chat with channels, where people and personas are members. What brings things in is an External.
- Words in the app are plain and short, and never mention models or servers.
- The kernel decides what is allowed. Never check permission only on the screen.
- Everything a person, a feed or a file wrote goes through `esc` before it is shown. Other sites and people's own pages open only in the sealed window in `apps/inside.js`.
- Looks come from the skin's variables. Look at a change in all four skins, at 360 to 430 px wide.
- No keys in the repository. `COMPOSIO_API_KEY` is set in Cloudflare's dashboard.
- `npm run check` must pass before a push. A push to `main` deploys.
- Media is core: its row of thumbnails is always on Home. Thumbnails of pages never run their scripts.
- There is one API, `web/api.js`. New powers go there, not in a screen. After a change run `npm run docs`. Things only a person may do are marked `own`; never take that off to make something easier.
- A small app may see the person's things or reach the internet, never both.
