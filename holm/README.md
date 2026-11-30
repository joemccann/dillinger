# Dillinger for Holm — local Markdown editor

This optional deployment target is based on [Dillinger by Joe McCann and its contributors](https://github.com/joemccann/dillinger). The original editor is MIT-licensed; the packaged notices are available at `/notices/Dillinger-MIT.txt` and `/notices/bundled-dependencies.txt`.

Run these commands from the **repository root**. Use Node 22.13+ (or a newer supported LTS), npm with the lockfile, and the Holm CLI (tested with 0.325.0) to generate the app identity. Include dev dependencies. No `.env` file or Holm credentials are needed.

```sh
npm ci
npm run build:holm
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist/holm/web
# Open http://127.0.0.1:4173/ ; Ctrl-C stops the static server.
```

`dist/holm/` is the **package root** (`holm.json`, identity metadata, `web/`, and private `api/main.js`). Serve `dist/holm/web/`, not the package root or the checkout. Python is only a local static file server; neither Python, Node nor Next is part of the Holm runtime. To inspect the package locally:

```sh
holm app validate dist/holm --spec-v1
```

This checks package ingestion, not serving, browser execution, deployment permissions, or the effective CSP on any node. To publish after testing, use an explicitly selected peer and a hostname you are authorized to deploy:

```sh
holm @<peer> app deploy dist/holm --spec-v1 --host <your-app-host>
```

Replace the placeholders before running the command. Visit the returned HTTPS URL and check editing, saving, and restoring a document after reload. Never deploy the repository root or `holm/web/` (the TypeScript source). This is a build-from-source target; the node does not install npm dependencies. The original Next application still uses `npm run build` and `npm start`.

## What's in this target

`vite.config.mts` builds the static editor and content pages, reusing Dillinger's Tailwind theme. It neither loads dotenv files nor exposes environment variables via Vite's env prefix. The repo's `public/` is **not** copied wholesale. The build packages generated web assets and dependency notices, copies the session handler, and runs `holm app identity generate dist/holm`. The canonical `holm.symbol.svg` uses the initial D from the upstream wordmark (`public/img/icons/dillinger.svg`); the generated icons and manifest live in `web/`. The upstream MIT notice and supplementary notices for bundled fonts and libraries ship in `web/notices/`. Vite cleans the web output on rebuild; unexpected top-level or private API entries are an error.

Below the full-height editor, `/` includes the original homepage’s introduction, eight features, eight FAQs and five local links. `site/` and `contentPages.ts` prerender those articles to `web/{features,guide,compare,integrations,ai}/index.html`, plus the five linked comparison details. Reference pages use HTML and CSS only; they do not load Monaco or access draft storage. The Markdown guide and comparison details reuse the existing source components. Cloud integrations, server-generated PDFs, and Emacs are explicitly distinguished from local capabilities.

`web/main.tsx` configures the Monaco React loader with the installed ESM editor and a bundled same-origin worker, hydrates the existing Zustand store and mounts the local shell. `web/LocalEditor.tsx` composes the shared Dillinger navbar, title, Monaco, sanitized preview, document list, settings and shortcuts. As upstream, narrow screens show the editor only, and zen mode centers the writing column. `LocalSidebar` includes the working Documents section and actions. There are no placeholder provider menus or ad scripts. Vite binds file import, export and clipboard handling to local modules instead of Next routes. React, Markdown, Monaco, KaTeX fonts and styles are served locally. Script and worker sources are same-origin; inline styles are needed by Monaco. Remote preview images (including the welcome sample) are intentionally blocked rather than sending reader requests to third parties.

The generic guest avatar opens the same popup as the member avatar: guests choose **Sign in**, while members see **Account** and **Sign out**. Opening the popup does not navigate; the sign-in and account actions use Holm’s same-tab `/auth/account?redirect=/` page. Account navigation retains the editor’s unsaved-changes warning. Sign out POSTs to Holm’s same-origin logout URL and rechecks `/api/session` without reloading or altering the draft. Signing out does **not** erase local documents or make them private on a shared browser. `GET /api/session` returns only the signed-in flag and, for members, Holm’s avatar and logout URLs. The response is not cacheable. The check mark remains when a photo fails to load. If status is unknown (static preview or offline), the neutral avatar offers **Account** without claiming a sign-in state. Dillinger does not contact Google or store profile data.

Import `.md`, `.markdown`, `.txt`, `.htm` or `.html` by picker or drop. HTML is converted in an inert template using Turndown. Insert, paste or drop a PNG, JPEG, GIF or WebP image (up to 5 MiB and 32 megapixels) as inline Markdown; nothing is uploaded. Large images still count against browser save and recovery limits. **Export as** downloads the current Markdown, HTML or Styled HTML locally. HTML downloads sanitize markup, retain native MathML, and block scripts, forms, and remote resources; original Markdown is not rewritten. **Print / Save as PDF** opens a separate local print view of that same formatted document (A4 with 20 mm margins). Choose your browser’s PDF destination; cancellation does not change the draft. Allow pop-ups for the app if the print view is blocked. This is not the Next server’s binary PDF endpoint. Edit/rename, switch documents, and use **Save Session** or the default two-second autosave. The original `files`, `currentDocument` and `profileV3` keys and document format are unchanged. Use a dedicated origin: these keys are per browser origin, **not** per path or account. This is device storage, not a backup. Private mode, quota, concurrent tabs, clearing site data or closing before a save can lose work. An already loaded editor can work offline; a cold offline launch is not guaranteed. Cloud file providers, server-side PDF generation, SVG insertion, member workspaces, remote sync and cross-origin migration remain outside this target. The Next site retains its existing integrations.

The Holm-only save binding checks browser storage and coordinates writers with Web Locks. A sidebar **Save Session** commits the document list and selection locally and shows **Documents saved** at the bottom right after success. Preferences are saved separately when changed. No Holm login or network is required for this action. Use HTTPS (or localhost); a browser without Web Locks cannot safely save and will offer a download instead. A storage alert means the current edits may only be in memory: download the current Markdown or the recovery JSON before closing. For corrupt data, the original bytes are not overwritten. With Auto Save on, IndexedDB also keeps a separate local recovery checkpoint while the committed save is pending. With Auto Save off, opt in under **Settings** explicitly for this tab; the choice resets on reload. A checkpoint is not a committed save. After interruption, choose **Save recovery copy** to save it as a new document without replacing the original. Site-data eviction and a crash before a checkpoint completes can still lose edits.

## Release layout

Keep this source branch buildable. For a versioned Git install, publish a **separate release commit** with the reviewed contents of `dist/holm/` under `holm/` (not under `dist/`), a root README crediting upstream, and the MIT license. Do not tag this source tree: its `holm/web/` is unbuilt TSX. Validate `holm/` from a fresh checkout of the release commit before assigning a new `holm/vX.Y.Z` tag. After the tag exists on the fork, test `holm @<test-peer> app install github.com/<fork-owner>/dillinger/holm@vX.Y.Z --host <fresh-test-host>`; confirm the reported commit and `h1`. Never move a published version tag.

## Verification

```sh
npm run build:holm       # includes the Holm-only TypeScript check
npx playwright install chromium  # if not already installed
npm run test:holm        # starts its own plain HTTP server; leave port 4173 free
```

To run against an installed Chromium instead of downloading Playwright's browser, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/path/to/chromium` on the test command. Tests exercise the built artifact, not a Vite dev server or mocked editor. They cover local import/export, saves and recovery, keyboard and mobile interactions, content navigation, and packaging. The local static server cannot certify a node’s auth configuration, host routing or response headers.
