# Dillinger

Write Markdown on the left and see the formatted document on the right. Start a draft without signing in, or save it to your account and pick it up on another device.

**[Open Dillinger](https://pea-dillinger.fazt.sh/)** · [Saving documents](#saving-documents) · [Import and export](#import-and-export) · [Self-hosting](#self-hosting-on-holm)

## Saving documents

**Just writing on this device?** Open the editor and start typing. As a guest, your documents stay in this browser profile for this site. You can keep writing after the editor has loaded, even if you lose your connection. Export a copy of anything you want to keep before clearing browser data.

**Taking a document with you?** Sign in, write or edit a document, and wait for **Saved to your account**. Open the same Dillinger URL on your other device and sign in with the same account. Your saved documents are in the Documents list. If the editor was already open there, reload it to get the latest saved version.

Autosave waits two seconds after an edit. If you turn it off, use **Save Session** before leaving. Account saves need a connection. **Saving…** means a save is still in progress; it doesn’t interrupt typing.

### Moving a guest draft into your account

Signing in doesn’t upload drafts from the browser. To move one, choose **Export as → Markdown** while signed out. Then sign in, import the file and save it. Signing out returns you to the guest library without storing private documents there.

### If a save is interrupted

- **Two devices edited the same library:** Dillinger won’t overwrite a newer save. Export your unsaved work before reloading, then bring back the edits you want to keep. Documents are available across devices, but open editors don’t update one another in real time.
- **Your account is unreachable:** retry the connection. **Work in this browser only** opens the guest library, not an offline copy of your account. When you return to a private document, it stays hidden until your session is verified.
- **A guest tab closed unexpectedly:** if a recovery checkpoint is available, choose **Save recovery copy** to open it as a new document. Guest recovery is local, not a backup. With autosave off, recovery is opt-in for each tab.

## Import and export

Import Markdown, plain text or HTML. To add an image, paste, drop or select a PNG, JPEG, GIF or WebP. Images are embedded in the document rather than uploaded separately.

Under **Export as**, choose:

| Format | What you get |
| --- | --- |
| Markdown | The editable source, suitable for moving a draft between libraries or editors. |
| HTML | A portable HTML document. Choose **Styled HTML** to include formatting. |
| PDF | A named A4 PDF with selectable text. It downloads directly, without a print dialog or an upload. |

PDF export includes headings, lists, tables and inline raster images. External images use alt text; formulas use TeX notation. The first PDF export needs access to the site to load the renderer and fonts.

An account library holds up to **200 documents and 512 KiB of encoded JSON per save**, including embedded images. The image picker accepts files up to 5 MiB and 32 megapixels, so an image that fits in the editor can still be too large for an account save.

## Self-hosting on Holm

`holm/` is the source for running Dillinger on a Holm node. It uses the shared editor components and supplies the browser entry point, private storage handler and packaging. **Build from the repository root and deploy `dist/holm/`, not `holm/` or `dist/holm/web/` alone.**

### Build and test

Use Node 22.13+ (or a newer supported LTS), npm with dev dependencies, and the Holm CLI. No `.env` file or node credentials are needed to build.

```sh
npm ci
npm run build:holm
holm app validate dist/holm --spec-v1
npx playwright install chromium  # if Chromium is not already installed
npm run test:holm
```

The browser suite starts its own server on port 4173. To use an installed browser, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. To preview guest editing separately:

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist/holm/web
```

Open <http://127.0.0.1:4173/>. This serves static files only; use a Holm node to test sign-in and account saves. External storage providers such as GitHub and Dropbox aren’t connected in this deployment. See the [repository README](../README.md) for the Next.js deployment and its provider configuration.

### Deploy

```sh
holm @<peer> app deploy dist/holm --spec-v1 --host <your-app-host>
```

For an existing app, confirm the peer, host and app ID before using `--force` to replace the package. After deploying, sign in with a test account, save a document, and reopen it in a second browser. Check that a different account cannot see it. Package validation alone doesn’t exercise sign-in or storage.

Git install tags are separate from live deployments. `holm/v0.1.0` predates account storage and direct PDF export. For a new Git release, place the reviewed package under `holm/` in a separate release commit, retain upstream credit and the MIT license, validate a fresh checkout, and use a new tag rather than moving an existing one.

### Directory guide

| Path | Purpose |
| --- | --- |
| [`web/`](web/) | Editor startup, guest recovery, account saves, import and export. |
| [`api/main.js`](api/main.js) | Session and workspace endpoints. Library reads and writes use the signed-in member’s private storage; writes check the library revision in a transaction. |
| [`site/`](site/) and [`contentPages.ts`](contentPages.ts) | Prerendered homepage and reference pages. |
| [`holm.json`](holm.json) and [`holm.symbol.svg`](holm.symbol.svg) | App metadata and Dillinger’s “D” mark. |
| [`vite.config.mts`](vite.config.mts) and [`notices/`](notices/) | Package assembly and third-party notices. |
| [`tests/`](tests/) | Browser tests for editing, saving, recovery, privacy and export. |

[Dillinger](https://github.com/joemccann/dillinger) is the open-source Markdown editor by Joe McCann and its contributors, distributed under the [MIT license](../LICENSE). The deployable package includes that license and notices for its bundled dependencies.
