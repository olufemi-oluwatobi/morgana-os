# Working on Morgana

- Read `README.md` first: it says what each file is for and what isn't done.
- Free Cloudflare plan only. Don't add D1, a paid service or a model that writes answers without asking.
- Everything happens inside one space. Four places are always at the bottom: Wall, Chat, Spells and Field, with the plus in the middle. The space's name at the top changes space. There are no apps: notes, tasks, files and games are all spells, kept in spellbooks. Settings, search and Notices are buttons at the top of the wall.
- Screens open in place, in the outlet. They never slide, grow or sit on top like a sheet. Sheets are only for a short question.
- Clean and minimal, small type, flat colour on near black (the Pop skin). No metal, no heavy lettering, no clever shapes, no pixel art. Colour belongs to cards and tiles; every page has the wall's background.
- Spells that say when can be written and read back, but nothing runs them until the owner says so. The page must keep saying that.
- A Space is a chat with channels, where people and personas are members. What brings things in is an External.
- Words in the app are plain and short, and never mention models or servers.
- The kernel decides what is allowed. Never check permission only on the screen.
- Everything a person, a feed or a file wrote goes through `esc` before it is shown. Other sites and people's own pages open only in the sealed window in `spells/inside.js` or `run` in `web/app/api.js`. Thumbnails of screens never run their scripts.
- Looks come from the skin's variables. Look at a change in all four skins, at 360 to 430 px wide.
- No keys in the repository. `COMPOSIO_API_KEY` is set in Cloudflare's dashboard.
- `npm run check` must pass before a push. A push to `main` deploys.
- The wall is a carousel (live, today, continue, active spells, what came in) and then Active spells, Active docs and Media. Everything is listed with the one tile in `web/app/thumbs.js`, three across, with tabs above. Don't invent another list style.
- There is one API, `web/api.js`. New powers go there, not in a screen. After a change run `npm run docs`. Things only a person may do are marked `own`; never take that off to make something easier.
- A spell's own screen may see the person's things or reach the internet, never both.
