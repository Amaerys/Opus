# Opus (formerly Mandarin) — notes for Claude

- Renamed Opus on 26/11/2026: only the visible name changed. Storage keys (mandarin.*), the Drive tag `mandarin`, status app id `mandarin`, the repo and the URL stay, so nothing moves and every link keeps working.

- Owner's app: Scheduler & Work, split from Citrus Maxima (Amaerys/citrus-maxima) on 16/11/2026. Plain English in the UI, dates dd/mm/yyyy, metric.
- One data owner per kind: rotas, corrections, nurse postings, shift log, career → Mandarin. Contact cards → Clementine (read-only copy in `directory.js`). Goals and planning → Citrus. Never write into another app's Drive folder.
- Drive contract: `HUB.md` in the Citrus repo; layout: `claude/drive-layout.md`. Folders are found by tag (`appProperties.citrusApp`, google.js `appFolder`), old paths `My Apps/hub/mandarin` and `My Apps/Rotas` only as the fallback. Never move or rename a folder (Citrus does), never create one by path once a tagged one exists. status.json says `drive.byTag`.
- Before every deploy: `bash test/all.sh` must pass, then `sh scripts-bump.sh` (service worker module list and cache name).
- Never commit real names, phone numbers, staff IDs or salaries: `test/data/` is git-ignored, tests pick "me" from the real file at run time.
- Real-data browser tests pin the clock (`page.clock.install`).
- Keep `tools/check-imports.mjs` green: every named import and `X.name` use must exist.
- Add seminal upgrades to the App Building Master Log (skill: app-master-log).
- No browser in the sandbox (the Playwright tests then cannot run)? `tools/screens.mjs` prints every tab as text from a saved state at a pinned time, on jsdom installed outside the repo. Use it with a real backup to see what the owner sees; never commit the backup.
- A schedule's month comes from `monthOf` in rota-parser.js (cell, else file name, else a refusal). A file that still carries last month's cell is read as next month only when that month is already loaded and the weekdays are next month's (app.js `settleMonth`).
- Overtime (field medicine) is a second schedule beside the rota: `field.js`, `state.field[dateKey] = {code, note, at}`, never a rota entry. `myDay().today` falls back to it on a day the rota leaves free (`er` is the rota's own shift, `field` the overtime one); the weekly limit and the labour check count the rota only. Its sheet is imported by reading the owner's line alone (`readMyRow`): never store or upload the sheet's other names, IDs or phones.
- A rota can also come as a PDF (the sheet printed to PDF): `pdf-grid.js` (pure) rebuilds the table from where the text sits, `parseRotaPdf` feeds the same grid parser. Not for the nurses' sheet. A PDF has no cell outlines, so MCI marks are carried over from the stored rota (`fromPdfOver` in app.js). Test: `node test/pdfgrid.mjs` (made-up people).
- Silver has two skins: the 2026 look (`data-skin="v3"`, default since 2.6.0, one colour per kind of day) and the classic one (Settings switch, or `?skin=classic`).
- 2.7.0: a two-day swap is one save (`SW.pairSwap` writes both days, each with `pair` naming the other; "Remove both days"); next month's rota reminder follows `TM.rotaNudge` (your own unit's rota, "Later" sleeps 3 days, 1 in the last 3); Today asks about a shift once (Needs you, with Skip, device-only `mandarin.rateSkip`) and shows a schedule update for 3 days; Snapchat/Instagram buttons render only when a colleague has them. Tests: `test/swap2.mjs`, `test/v27.mjs`.
