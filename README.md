# MEGAHOODS — Quotation Generator (Revision 2)

Single-file web app for MEGAVERKS / MEGAVENTS: kitchen-exhaust quotations
(SS hoods, SISW/DIDW blowers, GI ducting), customer folders, CRM leads,
payments, service tickets, site-ops reports, drawings and warranty tracking —
with Google Drive / Google Sheets sync across devices.

## Repository layout

| Path | What it is |
|---|---|
| `index.html` | **The whole app.** Open it in a browser (or serve the repo with GitHub Pages). Everything else is data/sync plumbing. |
| `MEGAHOODS_Google_Drive_Sync_v3.txt` | **Canonical Google Apps Script** for Drive/Sheets sync. The app embeds an identical copy (`GAS_SOURCE`) used by *Setup → Download Apps Script*. Edit this file, then sync it into `index.html` — never let the two drift (the test suite fails if they differ). |
| `Customer Folder/` | Sample generated quotations (`.html` + `.json`) per customer — the same layout the app produces. |
| `tests/run-tests.js` | Node test suite — run with `node tests/run-tests.js`. |
| `.github/workflows/ci.yml` | Runs the test suite on every push / PR. |

Older numbered builds (`version 5.html`, `VERSION 7.html`, …) were removed —
git history and git tags keep the released versions; the working tree carries
only `index.html`.

## Quick start

1. **Run the app** — open `index.html` in any modern browser, or enable GitHub
   Pages on this repo and use the `https://<user>.github.io/...` URL.
2. **Connect sync (one time)** —
   - Create a new Apps Script project at https://script.google.com, paste the
     entire contents of `MEGAHOODS_Google_Drive_Sync_v3.txt`, set your
     `SECRET`, `SHEET_ID` and `ROOT_FOLDER_ID`.
   - Deploy → New deployment → **Web app** → *Execute as: Me*, *Who has
     access: Anyone* → copy the `/exec` URL.
   - In the app: **Setup → Google Drive sync** → paste URL + secret →
     *Test connection* → turn **Auto sync** ON.
3. **Change the pass key** — *Settings → Panel pass key* (the factory default
   is `1234`).

## Architecture notes

- **State lives in `localStorage`**; `pull` (every 2 min / on focus / online)
  merges records, folders, tickets, payments, leads and site-ops from Drive.
  Exports under *Settings → Backup & restore* give a full portable dump;
  the app reminds you if the last export is over a week old.
- **Quote numbers** (`MEGA/QT/DDMM/YYYY/NN`) are reserved against both local
  records and numbers issued on other devices (learned from the synced
  *Quotations* sheet via `read_sheet`), so two devices quoting the same day
  cannot collide.
- **Quotations print/PDF** from the embedded `QSTYLE` stylesheet with
  `print-color-adjust: exact` and page-break rules so dark headers and totals
  survive Save-as-PDF.
- The assistant mascot initialises on browser idle (`requestIdleCallback`),
  never on the startup path.

## Development

```bash
node tests/run-tests.js     # 24 checks: hygiene, GAS parity, calculations
```

When you change the sync endpoint, edit `MEGAHOODS_Google_Drive_Sync_v3.txt`
and update the embedded copy in `index.html` (search for `const GAS_SOURCE`),
then redeploy the Web app. The CI suite fails if the two copies differ.

Releases are tagged (`git tag v13 && git push origin v13`); do not commit
snapshots as `version N.html` files.
