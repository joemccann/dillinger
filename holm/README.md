# Dillinger for Holm

Dillinger for Holm is our adapter for [Dillinger](https://github.com/joemccann/dillinger), the open-source Markdown editor by Joe McCann and its contributors. Our contribution is the Holm integration: it packages the editor for self-hosting on a Holm node and connects Dillinger’s existing **Save Session** and autosave controls to private account storage. Guests can still write without an account, and the upstream Next.js app is unchanged.

**[Open Dillinger](https://pea-dillinger.fazt.sh/)** · [Build and test the adapter](#build-preview-and-test) · [Deploy to your node](#source-and-deployment)

## What’s in `holm/`?

`holm/` is the **source for the adapter**, not a second copy of Dillinger or the folder you deploy. It reuses the existing editor and provides what it needs on Holm: a browser entry point, private account storage, local file exports and a deployment package.

| Path in this folder | What it does |
| --- | --- |
| [`web/`](web/) | Connects the editor to guest or account storage and handles import, export and recovery. |
| [`api/main.js`](api/main.js) | Runs on the node. Checks the session and reads or writes the signed-in member’s private library. |
| [`site/`](site/) and [`contentPages.ts`](contentPages.ts) | Generate the homepage content and reference pages at build time. |
| [`holm.json`](holm.json) and [`holm.symbol.svg`](holm.symbol.svg) | Define the app identity and its Dillinger “D” mark. |
| [`vite.config.mts`](vite.config.mts) and [`notices/`](notices/) | Assemble the deployable package, including third-party notices. |
| [`tests/`](tests/) | Exercise the built app in a browser, including saving, recovery and PDF download. |

**Edit `holm/` → run `npm run build:holm` → deploy `dist/holm/`.**

## Pick up a document on another device

1. Sign in to Dillinger and write or edit a document.
2. Wait for **Saved to your account**. If autosave is off, click **Save Session** first.
3. Open the same editor URL on your other device and sign in with the same Holm account. Your saved documents appear in the Documents list. If the editor was already open, reload it.

## Loading and save status

On a slow start, Dillinger shows its centered “D” mark and **Opening Dillinger…** after 300 ms. Fast loads skip the indicator. The mark stays still if the browser requests reduced motion.

When you return to a signed-in tab, your documents stay hidden until the session is verified. A slow check shows **Checking your session…**; **Retry connection** appears only if the check fails. Saving never covers the editor: the inline status changes from **Unsaved account changes** to **Saving…**, then to **Saved to your account** once the server confirms the latest edits.

## Where documents are saved

| Workspace | What gets saved | What stays on the device |
| --- | --- | --- |
| Guest | Documents in this browser profile, for this site only | The entire guest library. Clearing site data can erase it. |
| Signed in | Documents in the member’s private library for this Holm app | Unsaved edits, editor preferences and the current selection. |

Autosave waits two seconds after an edit. **Signing in does not upload guest drafts.** To move one into your account, export it as Markdown while signed out, then sign in, import the file and save. Signing out returns to the guest library; the editor asks before discarding unsaved member edits.

### Account storage and conflicts

**Account saves need a connection.** The adapter loads the library with `GET /api/workspace` and saves with `PUT /api/workspace`. The server uses the signed-in member’s `env.holm.app.member.ds`, not an owner supplied by the browser. It checks the library revision and writes in one transaction. If another device saved first, this tab cannot overwrite that save. Export unsaved edits before reloading. This is cross-device access, not live collaboration.

The account limit is **200 documents and 512 KiB of encoded JSON per save for the whole library**, including inline images. Member documents are held in page memory: the adapter does not write them into guest `localStorage` or the recovery journal. If the workspace cannot load, **Retry** or explicitly choose **Work in this browser only**; this does not open an offline copy of the account library.

### Guest saves and recovery

Guest saves use the existing `files` and `currentDocument` keys; preferences use `profileV3`. Web Locks coordinate cooperating tabs (HTTPS or localhost required). With autosave on, IndexedDB can hold a separate recovery checkpoint while a save is pending. With autosave off, recovery requires opting in for that tab in Settings. A checkpoint is not a backup. After an interruption, **Save recovery copy** creates a new document. If storage is full, blocked or corrupt, download the Markdown or recovery JSON before closing. An already loaded guest editor can work offline; a fresh offline launch is not guaranteed.

## Files and exports

- Import Markdown, text or HTML. Insert PNG, JPEG, GIF or WebP images (up to 5 MiB and 32 megapixels per image). Images are embedded in Markdown, not uploaded as separate attachments. **Saving an account document sends the embedded image as part of that document**, subject to the smaller library limit above.
- **Export as → PDF** generates a named A4 PDF on your device, without uploading your text or opening a print dialog. It uses a bundled font and a document layout with selectable text, headings, lists, tables and inline raster images. External images use alt text and formulas use their TeX notation. The PDF renderer and font bundle load on first PDF export; first use requires access to this site’s assets.
- Export Markdown, HTML or styled HTML locally. HTML exports sanitize markup and block scripts and remote resources.
- Holm account storage does not connect GitHub, Dropbox, Google Drive, OneDrive or Bitbucket. For those services, transfer files with Import and Export. The upstream site retains its own integrations.

## Build, preview and test

Run from the repository root. The build uses Node 22.13+ (or a newer supported LTS), npm with dev dependencies, and the Holm CLI (tested with 0.325.0). No `.env` file or Holm credentials are needed to build.

```sh
npm ci
npm run build:holm
holm app validate dist/holm --spec-v1
npx playwright install chromium  # if not already installed
npm run test:holm
```

The suite starts its own HTTP server; leave port 4173 free. To use an installed Chromium binary, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. To preview the guest editor separately:

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist/holm/web
```

Open <http://127.0.0.1:4173/>. This static server **cannot** run `/api/session` or `/api/workspace`; use a real Holm node to test sign-in and private saves.

## Source and deployment

Dillinger’s MIT license and bundled dependency notices ship at `/notices/Dillinger-MIT.txt` and `/notices/bundled-dependencies.txt`.

Deploy **`dist/holm/`**, not this source directory, the repository root, or `dist/holm/web/` alone. The package includes the manifest, identity files, `web/` and `api/main.js`. The node does not run npm, Next.js or Python. The regular Next build still uses `npm run build` and `npm start`.

```sh
holm @<peer> app deploy dist/holm --spec-v1 --host <your-app-host>
```

For an existing app, confirm the exact peer, host and app ID before using `--force` to replace the deployed package. Structural validation is not a runtime test.

**Git installs are versioned separately from live deployments.** The `holm/v0.1.0` package predates private account saves. To publish a new Git-installable version, put the reviewed contents of `dist/holm/` under `holm/` in a separate release commit, retain upstream credit and the MIT license, validate a fresh checkout, and assign a new `holm/vX.Y.Z` tag. Never move a published tag. Test installation on a fresh test host with `holm @<test-peer> app install github.com/<fork-owner>/dillinger/holm@vX.Y.Z --host <fresh-test-host>`.

## Release verification

- **Automated suite (generation 15 source):** 59 tests passed against the built editor, including loader placement and reduced motion, session-check failure and retry, the export menu, and a direct multipage PDF download. The member-workspace browser tests substitute the storage binding; the separate real-node check below exercised actual member storage.
- **Disposable Holm 0.325.0 node:** two browser sessions for account A verified save and reopen, rejection of a stale save, and preservation of the newer version. Account B saw an empty library. Sign-out restored the guest note and anonymous workspace reads returned `401`.
- **Production (generation 15):** the served editor bundle matched the tested build. The live export menu listed Markdown, HTML, Styled HTML and PDF. Selecting **PDF** downloaded a valid three-page A4 document without opening a print dialog. Signed-in save and reopen were verified on the disposable node, not with a production account.
