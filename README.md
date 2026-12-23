# Mandarin — Scheduler & Work

The work app of the citrus family, split out of Citrus Maxima on 16/11/2026. Mandarin owns everything that comes from the rotas:

- **Today** — the shift you are on (or the next one) with a 24-hour dial, who is in hour by hour, your team and nurses, the morning briefing, Tonight (when to sleep for the next shift), the after-shift log, tomorrow's team the evening before, proposals from Claude, contract and licence dates.
- **Calendar** — the month with every day open as a day sheet: your shift, who shares it, all sites with the rota's planned staffing, on call, leave, corrections (swap, cover, cancel, leave) and the shift log. Export your shifts as `.ics`.
- **Team** — everyone in your schedules (GP, FSED and village specialists, nurses), the roster grid, who you work with most and when next, favourite colleagues.
- **Nurses** — the posting board (confirmed, heard, guessed), paste a leader's message, pulled-out nurses, staffing per site.
- **Month** — the month report, the Saudi labour-law check, leave planning, every swap and cover with who owes whom, the shift log in numbers.
- **Career** — jobs and contracts, end of service, payslips checked against the contract and the rota's overtime, licences and CME, offers weighed against your past jobs, a printable CV.

## How it fits with the other apps

One Google Drive tree for every app (see `HUB.md` in Citrus). Mandarin writes only `My Apps/hub/mandarin/`:

| File | For | What is in it |
|---|---|---|
| `state.json` | Mandarin on your other devices | everything Mandarin keeps (merged per record, newest edit wins) |
| `status.json` | Citrus (contract v2) | one-line summary, today / next, week hours, nights, pending items, deep links |
| `shifts.json` | Citrus, Clementine, Calamansi | your days from a week back to six weeks ahead (each with the picture key of its place), the roster by rota key, the shift legend, and `months`: each month's GP codes with their place |
| `overtime.json` | the people app | colleagues' overtime days by rota key (the day and the code, nothing else) and each overtime place's name, picture key and hours. Written only once an overtime sheet with colleagues was read |
| `swaps.json` | the people app | the shifts you and a colleague took for each other: the day, which way round (`swap`, `gave`, `got`), the colleague's rota key and name. No note, no shift code, no count. Written only once you have one |
| `backups/state-YYYY-MM-DD.json` | you | one copy a day, newest 14 |

**From Citrus (hand-over contract 1):** Opus takes `shift-note` items (`text`, `mood` 1 to 5) addressed to `mandarin` from `hub/citrus/outbox.json`, or by link `?do=take&from=citrus#item=<base64url>`. From the file a note is saved without asking, once (record id `cx-<item id>`); by link alone it is shown and waits for a tap. The outcome goes back in `status.json › extra.outbox` (`accepts`, `taken`), never the words. `?do=open&id=cx-<id>` opens that shift's note.

Rota files live in `My Apps/Rotas/` (Mandarin imports, names and uploads them). Mandarin **reads** only: `hub/citrus/state.json` (once, to bring the work over; and for read-only contact cards until Clementine exists), `hub/citrus/plan.json` (blocks for the dial), `hub/claude/status.json` (proposals: posting, swap, nurse). Contact cards belong to Clementine; goals and planning belong to Citrus.

Deep links: `…/Mandarin/?from=citrus&do=today|calendar|nurses|team|month|career|log|leave|pay|licences`. Shared `.xlsx` files from WhatsApp arrive through the Web Share Target; a shared posting message opens Paste postings.

## Development

Vanilla ES modules in `docs/`, no build step. Live at opus.citrusgrove.dev: the Cloudflare Worker `citrus-opus` serves `docs/` (see `wrangler.jsonc`), and Workers Builds deploys every push to `main` (connected 17/12/2026; before that, versions were zips uploaded by hand).

```
bash test/all.sh      # every test; deploy only when it passes
sh scripts-bump.sh    # before each deploy: module list and cache name in the service worker
```

Without a browser, `tools/screens.mjs` prints every tab as text from a saved state (see its header). Browser tests use Playwright and an in-memory Google (`test/fake-google.mjs`). Tests that need the real rota files read `test/data/*.xlsx`, which is git-ignored and never committed; they skip themselves without it. No real names, phone numbers or pay in the repo.
