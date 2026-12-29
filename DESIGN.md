# DROP!T design

Flat, native Photoshop look. Thumbnails give the only rich colour. No gradients or shadows.

- Blue (`accent`) means selected or primary action only. Never use it for text, icons or focus rings.
- Tokens are in `com.driveshop.cep/css/panel.css`; "Match Photoshop" derives them in `js/util.js` `deriveTheme`.
- Type "Adobe Clean", "Segoe UI" 11/16; titles 13/18 semibold. Spacing 8/16/24. Radius 4 tiles, 6 overlays, 12 buttons. Targets at least 24 px.
- Every state has text or an icon as well as colour.
- Motion: transform and opacity only, 100 to 220 ms, `cubic-bezier(.22,1,.36,1)`; off under reduced motion. A re-sort does not animate.
- Motion shows on: screen change, first-screen items, dialog step change, folder slide, thumbnail hover and press, selection tick, button press, backdrop, toast, download bar.
- No visible scrollbar. The mouse wheel and the arrow keys glide.
- Brand, shared with LAPSE!T: the name has "!" for "I". The mark is a white "D!" on a blue (`#1473e6`) rounded square, with the "!" of the LAPSE!T "L!". The mark is the one place where blue is not selection or action. The small tab-bar glyph uses `currentColor`. Wordmark "DROP!T" 20/24 semibold. Redraw the icons with `visuals/brand/make-icons.ps1`.
- The same panel runs in Photoshop and Illustrator. Text names the application that is open.
- The installer uses the theme, pill buttons and done dialog of the LAPSE!T installer.
- No sign-in and no upload. Order in the browser: path bar, search row, Files/Favourites and sort, grid, footer (hint and Place).
- Search filters the open folder while you type; a query change clears the selection. The update notice is a bar under the tabs, not a toast, and not blue.
- One Add dialog: two large choices (Drive folder, Local folder), then the link steps above the field. Errors sit under the field.
- Folder tabs sit above the browser (hidden with no folder): square, edge to edge, active = panel background plus a 2 px `--text` top bar. The Files/Favourites pills below filter only the open folder.
- Selection only with Shift+click or Space; several pictures allowed. A plain click clears it. The Place button shows the count.
- Dragging: grab cursor on pictures, grabbing while held, one toast says where to release. Escape cancels.
- Grid only, `minmax(120px, 1fr)`. One Tab stop, arrows move without selecting.
