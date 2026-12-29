# DROP!T: map (folder `D:\Code\DriveShop` and website address keep the old name)

Free CEP panel for Photoshop (23+) and Illustrator (25.3+), Windows and (built from a kit) Mac, that shows Drive folders (added by shared link) and local folders, one tab each. Read only, no sign-in. Version 1.3.0. One source folder; the Illustrator copy is `com.dropit.ai` with `installer/manifest.illustrator.xml`.

- Git: private repo `github.com/yuukiii1/DROPIT`, branch `main`; `js/client.json` and `dist/` stay local.

## Run, build, test
- Install: `dist/DROPIT-Setup.exe` (users) or `install.ps1` (developer, no admin), then Window > Extensions (legacy) > DROP!T. Needs `js/client.json` (README).
- Test: `node --test` (27 tests). Windows release: `build.ps1`, then `powershell.exe -File test/installer.test.ps1 [-Shot file.png]`. Mac kit: `build-mac.ps1`.
- UI preview with sample data: `python -m http.server 8765 --directory com.dropit.cep`. The console shows one expected CSInterface error. A background tab freezes CSS animations.
- Entry points: `index.html` (panel), `host.jsx` (Photoshop script).

## How it connects
`panel.js` (UI) -> `api` = `backend.js` in Photoshop or `mock.js` in a browser -> `drive.js`, `store.js`, `local.js`; `backend.js` -> `host.jsx` through `evalScript`.

## Storage (`%APPDATA%\DROPIT`)
- `config.json`: theme (auto|light|slate|dark), sortKey (name|modified|size|type), sortDir (1|-1), folders [{id: Drive id or absolute path, name, resourceKey?}], favorites {id: {id,name,mimeType,resourceKey?,root}}, dismissed (update version hidden by the user). A 1.1 file is migrated on load. A broken file becomes `config.json.bad`.
- At start the backend moves `%APPDATA%\DriveShop` (old name) to `%APPDATA%\DROPIT` once, and deletes `token.bin` (before 1.3). Old `cache/` and `outbox/` folders are unused.
- `opened/`: Drive files that became a new document; Settings deletes them, except those open in Photoshop. Placing downloads to `%TEMP%\DROPIT-*`, deleted after, or by the start sweep after one day.
- `spike/spike.log`: drag test log.

## Network
Drive v3 with `X-Goog-Api-Key`: files.list, files.get, alt=media (old links: `X-Goog-Drive-Resource-Keys`). Thumbnails only from google/googleusercontent hosts, without the key. `GET https://driveshop-panel.vercel.app/version.json` at start.

## Files
- `README.md`: setup, use, test. `DESIGN.md`: visual rules. `.gitignore`: client.json, logs.
- `site/index.html`, `site/privacy.html`: public home page and privacy policy; live at `driveshop-panel.vercel.app` (Vercel project `driveshop-panel`, deployed by upload, not from git; local 1.3.0 text not yet deployed). `site/version.json`: {version}, read by the update check.
- Google Cloud project `healthy-mender-519207-q9` ("DriveShop"): Drive API and the API key. Its old OAuth client is no longer used.
- `site/favicon.svg`: the mark for the two web pages (changed pages are not yet deployed).
- `build.ps1`: needs client.json with api_key, runs tests, zips the panel and compiles `installer/Installer.cs` with csc into `dist/DROPIT-Setup.exe` (gitignored).
- `installer/Installer.cs`: `Theme` (colours, `Ui`, `Pill`), `ShadowLayer`, `CompletionDialog` (copied from LAPSE!T), `InstallerForm` (helpers `Line`, `Check`, `PillButton`, `DeleteDir`, `Tell`, `Blocked` (nothing selected or app open), `Chosen`; `Unpack(root,name,payload,manifest)` stages then swaps; `Install(root,payload,aiManifest,ps,ai)`; `Uninstall(root,ps,ai)`; `RunInstall` sets PlayerDebugMode 11-13; `RunUninstall` keeps settings). `app.manifest` (asInvoker), `app.ico`, `pkg-background.png` (both made by make-icons).
- `installer/manifest.illustrator.xml`: the Illustrator manifest (ids `com.dropit.ai`, ILST 25.3+); a test keeps its version equal to the main one.
- `installer/build-pkg.sh` (`component(choice,name,rosettaApp)`: package root, postinstall with PlayerDebugMode and Rosetta note; then productbuild with Photoshop/Illustrator choices; without Apple's tools `make_component(choice)` and `make_product` do the same with xar, cpio and mkbom), `installer/BUILD-ON-MAC.txt` (steps for the Mac owner). `build-mac.ps1`: tests, zips panel + these files into `dist/DROPIT-macOS-build-kit.zip`. `.gitattributes`: LF for `*.sh`.
- `.github/workflows/installers.yml`: started by hand; writes client.json from the secret `DRIVE_API_KEY`. Job `windows`: `build.ps1` + `installer.test.ps1`, then job `macos` on Ubuntu 26.04 (no Mac runner): installs xar and bomutils (fixed commit), `build-pkg.sh`, `test/pkg.test.sh`. Uploads the .exe and the .pkg as artifacts.
- `install.ps1`: developer install: PlayerDebugMode 11-13, removes `com.driveshop.cep`, copies the panel to `%APPDATA%\Adobe\CEP\extensions\com.dropit.cep`, warns without client.json.

- `visuals/`: `brand/` (favicon.svg, mark.svg, mark-256.png, `make-icons.ps1` with `New-Mark(size)`: draws the panel icons and app.ico), `icons/` (4 panel icons), `screenshots/` (11 shots; first-screen, settings, installer show DROP!T, the rest still show the old mark).

### com.dropit.cep
- `CSXS/manifest.xml`: ids `com.dropit.cep`/`.panel`, PHXS/PHSP 23+, CSXS 11, `--enable-nodejs --mixed-context`, size 340x600 (min 290x420).
- `index.html`: folder tab bar (`#places`, `#placeList`), update bar `#update` (`#updateText`, `#updateGet`, `#updateClose`), screens `#start` (brand, `#startAdd`, `#startSettings`), `#browser` (path bar with `#addFolder`, search `#find`/`#findClear`, views and sort, grid, footer `#placeHint`/`#placeBtn`), dialogs `#add` (`#addKinds`, `#linkForm`), `#settings` (theme, opened files, version), `#confirm`, `#toast`, `#live`; CSP; loads CSInterface, util, mock, panel.
- `img/icon-light.png`, `icon-dark.png` and `_x2`: panel icons named in the manifest.
- `css/panel.css`: theme tokens per `data-theme`, layout, tile states, keyframes fade/rise/pop/spin/forward/back, hidden scrollbars, reduced motion (includes `::backdrop`), `.bigadd`, `.choice`, `.field`, `.find`, `.notice`.
- `js/CSInterface-6.1.0.js`: Adobe library (copied from LAPSE!T).
- `js/client.example.json`: {api_key}; copy to `client.json` (gitignored), read by backend.js.

### host.jsx
- `dsIllustrator`, `dsKey(doc)` (Photoshop id; Illustrator URI-encoded path), `dsPlaceArt(doc,file)` (Illustrator: place, fit to artboard, centre, embed; removes the frame on error), `dsFile(path) -> File` (escapes `%`).
- `dsDocInfo()` -> `doc|id|name` or `none|`. `dsOpen(path)` -> `opened|name`/`error|msg`.
- `dsPlace(path,docId)` -> `placed|name`, `opened|name` (no docId), `closed|`, `error|msg`; embedded layer. Calls dsOpen.
- `dsOpenPaths()` -> `ok|path|path...`: files of all open documents (backend deleteOpened).

### js/local.js
- SKIP, PICTURES, PICTURE_LIMIT, RESOURCE_LIMIT, `missing()`; `itemOf(path,stat)` -> Drive-shaped item, id = absolute path.
- `psdPreview(file)`: the JPEG in PSD image resource 1036, or null.
- `createLocal(roots)`: read only; inner `allowed(path)` (refuses paths outside the added roots). Returns `children(id)` (skips dot, system and link entries), `metadata(id)`, `preview(item) -> {type,data}|null`. Used by backend.

### js/util.js (Node and `window.DSUtil`)
- Constants FOLDER, SHORTCUT, EXTENSIONS (placeable).
- `extOf(name)`, `splitName(name)`, `safeName(name)` (disk-safe, max 120; cache, backend), `jsxString(v)` (ExtendScript literal; backend host).
- `isLocal(id)` (has a slash; backend, panel). `driveLink(text) -> {id,resourceKey}` (drive.google.com folder links only, error code `link`; backend driveFolder, mock).
- `newer(a,b)`: version `a` is above `b` (backend latestVersion).
- `kindOf(item) -> folder|image|unsupported`; `sortItems(items,key,dir)` folders first; `uniqueName(name,taken)`.
- `toRgb`, `toHex`, `mix`, `luminance`, `contrast(a,b)`, `deriveTheme(bgHex) -> tokens` (panel applyTheme).

### js/http.js
- `request(url,{method,headers,body,onResponse,signal,timeout}) -> {status,headers,body}`; network errors get code `offline`. Used by drive, backend.
- `parseJson(res) -> object|{}`.


### js/drive.js
- FIELDS, `fail`.
- `createDrive({apiKey,base,sleep})`: inner `remember`, `keyed` (resource key header), `call` (adds the key to API URLs only, backoff), `check` (404 code `missing`; 403/429 "Try again later"), `getJson`, `metadata(id)`, `follow` (shortcuts; private or broken stays as is), `quoted`.
- Returns `metadata, remember(item), children(id), thumbnail(link), download(file,part,{onProgress,signal}) (md5 check)`.

### js/store.js
- DEFAULTS, `writeJson` (atomic), `readJson(file,fallback)` (keeps .bad).
- `createStore(dir) -> {config, save(patch), favorites(), toggleFavorite(item,root) -> added}`; migrates a 1.1 config.


### js/backend.js
- TEMP, SITE, `sweepTemp(now)` (deletes `DROPIT-*` temp folders older than 1 day), `dataRoot(platform)` (APPDATA, or Mac Application Support); both exported.
- `createBackend(cs)`: app from `cs.getHostEnvironment().appId` (`appName`); data in `DROPIT` (Photoshop) or `DROPIT/illustrator` (seeded with the Photoshop config once); moves the old DriveShop folder, deletes token.bin, sweeps temp, remembers resource keys. Inner `localThumbnail(item)`, `host(fn,...args)`, `openedFiles()`.
- Returns `store, version (from manifest), appName, children, metadata, driveFolder(link) -> {id,name,resourceKey}, pickFolder() -> {id,name}|null, thumbnail(item)->blob url, download(item,onProgress,signal)->path, discard(path) (temp downloads only), keep(path,id)->path, openedInfo() -> {count,bytes}, deleteOpened() -> {deleted,kept,failed}, docInfo, place, open, latestVersion(url?) -> newer version|null, openSite, openExternal (google.com only), hostColour, onThemeChange`.

### js/mock.js
- Sample `window.DSMock` with the backend.js shape (helpers wait, item, folder, colour; link id `private` fails; `?update` in the address shows the update notice); inactive inside Photoshop.

### js/panel.js
- State: tab (open folder, null = none), trail, view, items, selected, focused, loadCount, drag, query, downloads, failed, placing, thumbs, latest.
- UI helpers: `make`, `announce`, `toast(text,type,label,onAction)`, `report(err)`, `ask(text,yes)`, `showScreen` (start|browser, closes dialogs), `applyTheme`.
- Tabs: `renderTabs(addedId)`, `openTab(id, addedId)` (no id = first screen), `addFolder(folder)` (no duplicates), `removeTab(id)` (never deletes files).
- Add dialog: `addStep(link)`, `linkNote(error)`, `openAdd`, `addLink(event)` (api.driveFolder; closing cancels), `addLocal` (api.pickFolder).
- Browser: `current`, `openRoot`, `load(motion,focusId)`, `renderCrumbs`, `columns`, `starred`, `render` (filters by query; rows by column count), `tileOf`, `itemOf`, `kind`, `tile`, `paint` (status; reuses the `.progress` bar while downloading), `watcher` + `thumbnail` (a failed one is retried), `setFocus`, `updatePlace`, `select(item,add)`, `picked()`.
- Place: `placeAll(list)` (one target document for all; errors summed up at the end; Cancel stops the rest), `activate`, `place(item,doc,mayAsk)` (download, place or keep+open, discard; returns [word,name] or null).
- Drag: `dragDown`, `dragDone` and document pointer/Escape listeners (mouse tracking with pointer capture; release outside the panel calls `place`).
- `favourite`, `applySort`, `setFind`, `search` (clears the selection), `showUpdate`, `showOpened`, `openSettings`, `deleteOpened` (confirm first), `reveal(node)` (focus a tile and glide it into view), `smoothWheel(box) -> glideTo(top)` (`glideGrid` is the grid one); wiring, grid keys, CEP key registration (Mac key codes differ), theme option named "Match <appName>", update check at the end.

## spike/com.driveshop.spike (temporary drag test, installed as `com.driveshop.spike`)
- `CSXS/manifest.xml`, `index.html` (two draggable files, logs dragstart/dragend/drop: `host`, `log`), `host.jsx` (`makeTestFiles(dir)`, `describeDoc()`).

## test
- `installer.test.ps1`: runs the built exe's Install and Uninstall in a temp folder; `-Shot` saves a picture of the window (`Invoke-Step`, `Assert`).
- `pkg.test.sh <file.pkg>`: Linux; unpacks the package and compares files, owners and the Bom (`bom` reads it) with the source.
- `local.test.js`: path limits, PSD preview (helper setup).
- `core.test.js`: util (links, versions), store, theme contrast (helper tmp).
- `google.test.js`: drive against a local server (fakeServer, json).
- `backend.test.js`: host script calls and names, local use, temp discard and sweep, delete opened files, latestVersion.
