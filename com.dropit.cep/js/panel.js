// UI only. All file, network and Photoshop work is behind `api` (backend.js, or mock.js in a browser).
(function () {
    const U = window.DSUtil;
    const inHost = !!window.__adobe_cep__;
    const cs = inHost ? new CSInterface() : null;
    const api = inHost
        ? require(cs.getSystemPath(SystemPath.EXTENSION) + "/js/backend.js").createBackend(cs)
        : window.DSMock;
    const config = api.store.config;
    const $ = (id) => document.getElementById(id);

    let trail = [];           // folders from the root to the current one
    let view = "files";       // "files" | "favs"
    let items = [];
    const selected = new Set(); // ids picked with Shift+click or Space
    let focused = null;       // item id (roving tab stop)
    let loadCount = 0;        // drops answers that arrive late
    let tab = null;           // the open folder {id, name}; null = no folder yet
    let drag = null;          // the tile under the pressed mouse button
    let query = "";           // the search text, lower case
    const downloads = new Map(); // id -> {progress, controller}, while a file comes down
    const failed = new Set();
    const placing = new Set();
    const thumbs = new Map();    // id:checksum -> url

    function make(tag, attrs, ...children) {
        const node = document.createElement(tag);
        for (const [key, value] of Object.entries(attrs || {})) {
            if (key === "text") node.textContent = value;
            else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
            else node.setAttribute(key, value);
        }
        node.append(...children);
        return node;
    }

    const announce = (text) => { $("live").textContent = text; };

    // ---- messages ----
    let toastTimer;
    function toast(text, type, actionLabel, onAction) {
        clearTimeout(toastTimer);
        const box = $("toast");
        box.hidden = true;
        $("toastText").textContent = text;
        box.className = "toast " + (type || "");
        box.setAttribute("role", type === "error" ? "alert" : "status");
        $("toastAction").hidden = !actionLabel;
        $("toastAction").textContent = actionLabel || "";
        $("toastAction").onclick = () => { box.hidden = true; onAction(); };
        box.hidden = false;
        // errors and toasts with an action stay until the user acts
        if (type !== "error" && !actionLabel) toastTimer = setTimeout(() => { box.hidden = true; }, 4500);
    }
    $("toastClose").onclick = () => { $("toast").hidden = true; };

    function report(err) {
        if (err.code === "cancelled") return;
        toast(err.code === "offline" ? "You are offline. Local folders still work." : err.message || "Something went wrong", "error");
    }

    function ask(text, yesLabel) {
        const dialog = $("confirm");
        $("confirmText").textContent = text;
        $("confirmYes").textContent = yesLabel;
        dialog.returnValue = "no";
        dialog.showModal();
        return new Promise((resolve) => dialog.addEventListener("close", () => resolve(dialog.returnValue === "yes"), { once: true }));
    }

    function showScreen(name) {
        for (const id of ["start", "browser"]) $(id).hidden = id !== name;
        document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    }

    // ---- theme ----
    function applyTheme() {
        const root = document.documentElement;
        root.removeAttribute("style");
        root.dataset.theme = config.theme;
        if (config.theme === "auto") {
            for (const [token, value] of Object.entries(U.deriveTheme(api.hostColour()))) root.style.setProperty("--" + token, value);
        }
    }

    // ---- folder tabs ----
    function renderTabs(addedId) {
        const box = $("placeList");
        const hadFocus = box.contains(document.activeElement);
        box.replaceChildren(...config.folders.map((folder) => {
            const on = folder.id === tab?.id;
            return make("div", { class: `place${on ? " on" : ""}${folder.id === addedId ? " added" : ""}` },
                make("button", { class: "label", "aria-pressed": String(on), title: U.isLocal(folder.id) ? folder.id : folder.name, text: folder.name, onclick: () => openTab(folder.id).catch(report) }),
                make("button", { class: "remove", "aria-label": `Remove ${folder.name} tab`, title: `Remove ${folder.name} tab`, text: "×", onclick: () => removeTab(folder.id).catch(report) }));
        }));
        $("places").hidden = !config.folders.length;
        const active = box.querySelector(".on");
        if (!active) return;
        active.scrollIntoView({ block: "nearest", inline: "nearest" });
        if (hadFocus) active.firstChild.focus();
    }

    async function openTab(id, addedId) {
        const at = (x) => config.folders.findIndex((f) => f.id === x);
        const motion = at(id) < at(tab?.id) ? "back" : "forward";
        loadCount++; // answers for the old tab are dropped
        tab = config.folders[at(id)] || null;
        renderTabs(addedId);
        if (tab) return openRoot(motion);
        trail = [];
        items = [];
        $("grid").replaceChildren();
        showScreen("start");
    }

    async function addFolder(folder) {
        // Windows paths ignore case. Drive ids do not.
        const key = (id) => U.isLocal(id) ? id.toLowerCase() : id;
        const found = config.folders.find((f) => key(f.id) === key(folder.id));
        if (!found) api.store.save({ folders: config.folders.concat(folder) });
        else toast("This folder is already added.");
        await openTab((found || folder).id, found ? null : folder.id);
    }

    // Forgets the tab only. The folder and its files stay where they are.
    async function removeTab(id) {
        const index = config.folders.findIndex((f) => f.id === id);
        const next = config.folders[index - 1] || config.folders[index + 1];
        api.store.save({ folders: config.folders.filter((f) => f.id !== id) });
        if (tab && tab.id === id) await openTab(next?.id);
        else renderTabs();
        ($("placeList").querySelector(".on .label") || $("startAdd")).focus();
        toast(U.isLocal(id) ? "Your files are still on this PC." : "Your files are still in Google Drive.");
    }

    // ---- add folder ----
    function addStep(link) {
        $("addKinds").hidden = link;
        $("linkForm").hidden = !link;
        $("addBack").hidden = !link;
        $("addTitle").textContent = link ? "Add a Drive folder" : "Add folder";
        const shown = $(link ? "linkForm" : "addKinds");
        shown.classList.remove("enter-forward", "enter-back");
        void shown.offsetWidth;
        shown.classList.add(link ? "enter-forward" : "enter-back");
        if (link) {
            $("link").value = "";
            $("linkAdd").disabled = true;
            linkNote("");
            $("link").focus();
        } else $("addDrive").focus();
    }

    function linkNote(error) {
        const note = $("linkNote");
        note.className = "fieldnote " + (error ? "error" : "muted");
        note.textContent = error || "Anyone who has the link can see this folder.";
        if (error) note.setAttribute("role", "alert"); else note.removeAttribute("role");
        $("link").setAttribute("aria-invalid", String(!!error));
    }

    function openAdd() {
        addStep(false);
        $("add").showModal();
        $("addDrive").focus();
    }

    async function addLink(event) {
        event.preventDefault();
        const text = $("link").value;
        if (!text.trim() || $("linkAdd").textContent !== "Add") return;
        $("linkAdd").disabled = true;
        $("linkAdd").textContent = "Adding…";
        try {
            const folder = await api.driveFolder(text);
            if ($("add").open) await addFolder(folder); // closing the dialog cancels
        } catch (err) {
            linkNote(err.code === "link" ? err.message
                : err.code === "offline" ? "You are offline. Connect and try again."
                : err.code === "missing" ? "DROP!T cannot open this folder. Set General access to \"Anyone with the link\", then try again."
                : err.message || "Something went wrong");
        } finally {
            $("linkAdd").textContent = "Add";
            $("linkAdd").disabled = !$("link").value.trim();
        }
    }

    async function addLocal() {
        const picked = api.pickFolder();
        if (picked) await addFolder(picked);
    }

    // ---- browser ----
    const current = () => trail[trail.length - 1];

    async function openRoot(motion) {
        showScreen("browser");
        view = "files";
        trail = [tab];
        setFind("");
        await load(motion || "forward");
    }

    async function load(motion, focusId) {
        const turn = ++loadCount;
        const grid = $("grid");
        selected.clear();
        failed.clear();
        for (const b of $("views").children) b.setAttribute("aria-pressed", String(b.dataset.view === view));
        renderCrumbs();
        grid.replaceChildren();
        $("empty").hidden = false;
        $("empty").textContent = "Loading…";
        try {
            let found;
            if (view === "files") {
                found = await api.children(current().id);
            } else {
                const mine = api.store.favorites().filter((f) => f.root === tab.id);
                found = await Promise.all(mine.map((fav) => api.metadata(fav.id).catch((err) => {
                    if (err.code !== "missing") throw err;
                    return Object.assign({ unavailable: true }, fav);
                })));
            }
            if (turn !== loadCount) return;
            items = found;
            render(motion, focusId);
            announce(`${items.length} items`);
        } catch (err) {
            if (turn !== loadCount) return;
            items = [];
            $("empty").textContent = "Could not load this folder. Select Refresh to try again.";
            report(err);
        }
    }

    function renderCrumbs() {
        const path = view === "files" ? trail : [{ name: "Favourites" }];
        $("crumbs").replaceChildren(...path.map((folder, i) => make("button", {
            text: folder.name,
            title: folder.name,
            onclick: () => { if (view === "files") { trail = trail.slice(0, i + 1); setFind(""); load("back"); } },
        })));
        $("crumbs").scrollLeft = $("crumbs").scrollWidth;
        $("up").disabled = view !== "files" || trail.length < 2;
    }

    const columns = () => getComputedStyle($("grid")).gridTemplateColumns.split(" ").length || 1;
    const starred = () => new Set(api.store.favorites().map((f) => f.id));

    function render(motion, focusId) {
        const grid = $("grid");
        const shown = items.filter((i) => i.name.toLowerCase().includes(query));
        const sorted = U.sortItems(shown, config.sortKey, config.sortDir);
        const hadFocus = grid.contains(document.activeElement);
        if (!sorted.some((i) => i.id === focused)) focused = sorted.length ? sorted[0].id : null;
        if (focusId) focused = focusId;
        const stars = starred();
        const perRow = columns();
        const rows = [];
        sorted.forEach((item, n) => {
            if (n % perRow === 0) rows.push(make("div", { class: "row", role: "row" }));
            rows[rows.length - 1].append(tile(item, stars.has(item.id)));
        });
        grid.className = "grid";
        grid.replaceChildren(...rows);
        grid.setAttribute("aria-colcount", perRow);
        grid.setAttribute("aria-rowcount", rows.length);
        if (motion) {
            void grid.offsetWidth; // restart the animation
            grid.classList.add("stagger", motion === "back" ? "enter-back" : "enter-forward");
        }
        $("empty").hidden = sorted.length > 0;
        if (query && items.length) {
            $("empty").textContent = `No names match "${$("find").value.trim()}".`;
            $("empty").append(make("button", { class: "btn", text: "Clear search", onclick: () => { search(""); $("find").focus(); } }));
        } else {
            $("empty").textContent = view === "files" ? "This folder is empty."
                : "No favourites yet. Select the star on a file or folder.";
        }
        for (const item of sorted) paint(item);
        if (focusId || hadFocus) tileOf(focused)?.focus();
        updatePlace();
    }

    const tileOf = (id) => $("grid").querySelector(`[data-id="${CSS.escape(id || "")}"]`);
    const itemOf = (id) => items.find((i) => i.id === id);
    const kind = (item) => item.unavailable ? "unavailable" : U.kindOf(item);

    function tile(item, isStarred) {
        const type = kind(item);
        const ext = item.name.lastIndexOf(".");
        const cut = ext > 0 && type !== "folder" ? Math.max(0, ext - 3) : item.name.length;
        const thumb = make("div", { class: "thumb", "aria-hidden": "true", text: type === "folder" ? "📁" : type === "unavailable" ? "⛓" : "🖼" });
        const star = make("button", {
            class: "star", tabindex: item.id === focused ? "0" : "-1", "aria-pressed": String(isStarred),
            "aria-label": `Favourite ${item.name}`, title: "Favourite (F)", text: isStarred ? "★" : "☆",
            onclick: (e) => { e.stopPropagation(); favourite(item); },
            ondblclick: (e) => e.stopPropagation(),
        });
        const node = make("div", {
            class: `tile ${type}`, role: "gridcell", tabindex: item.id === focused ? "0" : "-1", title: item.name,
            "data-id": item.id, "aria-selected": String(selected.has(item.id)),
            "aria-label": [item.name, type === "image" ? "file" : type, isStarred ? "favourite" : ""].filter(Boolean).join(", "),
            onclick: (e) => { if (!justDragged) select(item, e.shiftKey); },
            ondblclick: (e) => { if (!e.shiftKey) activate(item); },
            onfocus: () => setFocus(item.id),
            onpointerdown: (e) => dragDown(e, item),
        },
        thumb,
        make("div", { class: "name" }, make("span", { class: "stem", text: item.name.slice(0, cut) }), make("span", { class: "tail", text: item.name.slice(cut) })),
        make("div", { class: "status" }),
        make("span", { class: "check", "aria-hidden": "true", text: "✓" }),
        star);
        if (type === "image") watcher.observe(node);
        return node;
    }

    // Updates one tile's status line and drag state without rebuilding the grid.
    function paint(item) {
        const node = tileOf(item.id);
        if (!node) return;
        const type = kind(item);
        const status = node.querySelector(".status");
        const load = downloads.get(item.id);
        const old = node.querySelector(".progress"); // kept while loading, so its transition can run
        if (!load) old?.remove();
        status.className = "status";
        status.textContent = "";
        if (type === "unavailable") status.textContent = "Unavailable";
        else if (type === "unsupported") {
            if (!item.webViewLink) status.textContent = "Not supported";
            else status.append(make("button", { tabindex: "-1", text: "Open in browser", onclick: (e) => { e.stopPropagation(); api.openExternal(item.webViewLink); } }));
        } else if (load) {
            const percent = Math.round(load.progress * 100);
            status.textContent = placing.has(item.id) ? `Placing when ready · ${percent}%` : `Downloading ${percent}%`;
            const bar = old || node.appendChild(make("div", { class: "progress" }));
            bar.style.transform = `scaleX(${load.progress})`;
        } else if (placing.has(item.id)) {
            status.append(make("span", { class: "spin", text: "◌" }), " Placing");
        } else if (failed.has(item.id)) {
            status.className = "status error";
            status.append("⚠ Failed ", make("button", { tabindex: "-1", text: "Retry", onclick: (e) => { e.stopPropagation(); placeAll([item]); } }));
        }
    }

    // Thumbnails load when the tile comes into view.
    const watcher = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            watcher.unobserve(entry.target);
            const item = itemOf(entry.target.dataset.id);
            if (item) thumbnail(item, entry.target.querySelector(".thumb"));
        }
    }, { root: $("scroller"), rootMargin: "100px" });

    async function thumbnail(item, box) {
        const key = `${item.id}:${item.md5Checksum || item.modifiedTime}`; // local files have no checksum
        // a failed thumbnail is forgotten, so the next view of the tile tries again
        if (!thumbs.has(key)) thumbs.set(key, api.thumbnail(item).catch(() => { thumbs.delete(key); return null; }));
        const url = await thumbs.get(key);
        if (url) box.replaceChildren(make("img", { src: url, alt: "" }));
    }

    function setFocus(id) {
        focused = id;
        for (const node of $("grid").querySelectorAll(".tile")) {
            const on = node.dataset.id === id ? "0" : "-1";
            node.tabIndex = on;
            node.querySelector(".star").tabIndex = on;
        }
    }

    function updatePlace() {
        for (const id of selected) if (!itemOf(id)) selected.delete(id);
        $("placeBtn").disabled = !selected.size;
        $("placeBtn").textContent = selected.size > 1 ? `Place ${selected.size}` : "Place";
        $("placeHint").hidden = selected.size > 0;
    }

    // With Shift (or Space) a picture joins or leaves the selection. A plain click clears it.
    function select(item, add) {
        if (!add) selected.clear();
        else if (kind(item) === "image" && !selected.delete(item.id)) selected.add(item.id);
        for (const node of $("grid").querySelectorAll(".tile")) node.setAttribute("aria-selected", String(selected.has(node.dataset.id)));
        setFocus(item.id);
        updatePlace();
    }

    // Selected pictures in screen order.
    const picked = () => Array.from($("grid").querySelectorAll(".tile"), (n) => n.dataset.id).filter((id) => selected.has(id)).map(itemOf);

    // One at a time, all into the document that is active now. Errors are told at the end.
    async function placeAll(list) {
        list = list.filter((item) => !placing.has(item.id));
        if (!list.length) return;
        const bad = [];
        let done = 0;
        let doc;
        try {
            doc = await api.docInfo();
        } catch (err) {
            return report(err);
        }
        for (const item of list) {
            try {
                const result = await place(item, doc, list.length === 1);
                if (!result) continue; // the user said no
                done++;
                if (result[0] === "opened" && !doc) doc = await api.docInfo(); // the rest goes into it
                if (list.length === 1) toast(`${result[0] === "placed" ? "Placed in" : "Opened"} ${result[1]}`, "success");
            } catch (err) {
                if (err.code === "cancelled") return void ($("toast").hidden = true); // Cancel stops the rest too
                failed.add(item.id);
                paint(item);
                bad.push({ item, err });
            }
        }
        if (list.length === 1) {
            if (bad.length) report(bad[0].err);
        } else if (bad.length) {
            toast(`Placed ${done} of ${list.length}. Failed: ${bad.map((b) => b.item.name).join(", ")}. ${bad[0].err.message}`, "error");
        } else {
            toast(`Placed ${done} files`, "success");
        }
    }

    async function activate(item) {
        const type = kind(item);
        if (type === "folder") {
            if (view === "favs") { view = "files"; trail = [tab]; if (item.id !== tab.id) trail.push(item); }
            else trail.push(item);
            setFind("");
            await load("forward");
            tileOf(focused)?.focus();
        } else if (type === "image") {
            placeAll([item]);
        }
    }

    // Download to a temp folder, place (Photoshop embeds the file), delete the temp file.
    // Returns [word, document name], or null when the user refuses.
    async function place(item, doc, mayAsk) {
        placing.add(item.id);
        failed.delete(item.id);
        let file = null;
        let kept = false;
        try {
            const load = { progress: 0, controller: new AbortController() };
            if (!U.isLocal(item.id)) {
                downloads.set(item.id, load);
                toast(`Downloading ${item.name}…`, "", "Cancel", () => load.controller.abort());
            }
            paint(item);
            try {
                file = await api.download(item, (p) => { load.progress = p; paint(item); }, load.controller.signal);
            } finally {
                downloads.delete(item.id);
                paint(item);
            }
            let word = "closed";
            let detail;
            if (doc) [word, detail] = await api.place(file, doc.id);
            if (word === "closed") {
                if (doc && !mayAsk) throw new Error("That document is closed.");
                if (doc && !await ask("That document is closed. Open the file as a new document?", "Open")) {
                    $("toast").hidden = true;
                    return null;
                }
                file = api.keep(file, item.id);
                kept = true;
                [word, detail] = await api.open(file);
            }
            if (word === "error") throw new Error(detail);
            return [word, detail];
        } finally {
            if (file && !kept) api.discard(file);
            placing.delete(item.id);
            paint(item);
        }
    }

    // ---- drag to canvas ----
    // The panel tracks the mouse itself, so Photoshop does not have to accept a file drag.
    // A release outside the panel places the file in the active document.
    let justDragged = false; // the click that ends a drag must not change the selection
    function dragDown(e, item) {
        if (e.button !== 0 || kind(item) !== "image" || e.target.closest("button")) return;
        drag = { item, node: e.currentTarget, pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
        drag.node.setPointerCapture(e.pointerId); // events keep coming when the mouse leaves the panel
    }

    function dragDone() {
        if (!drag) return;
        const { node, pointer, moved } = drag;
        drag = null;
        document.body.classList.remove("dragging");
        if (node.hasPointerCapture(pointer)) node.releasePointerCapture(pointer);
        if (moved) $("toast").hidden = true;
    }

    document.addEventListener("pointermove", (e) => {
        if (!drag || drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        drag.moved = true;
        document.body.classList.add("dragging");
        toast("Release over your document. Press Escape to cancel.", "", "Cancel", dragDone);
    });
    document.addEventListener("pointerup", (e) => {
        if (!drag) return;
        const { item, moved } = drag;
        const list = selected.has(item.id) ? picked() : [item];
        const outside = e.clientX < 0 || e.clientY < 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight;
        dragDone();
        if (moved) { justDragged = true; setTimeout(() => { justDragged = false; }, 0); }
        if (moved && outside) placeAll(list);
    });
    document.addEventListener("pointercancel", dragDone);
    document.addEventListener("lostpointercapture", () => setTimeout(dragDone, 0)); // pointerup, if any, goes first
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && drag) { e.preventDefault(); dragDone(); } });

    // ---- favourites, sort ----
    function favourite(item) {
        const added = api.store.toggleFavorite(item, tab.id);
        announce(added ? `${item.name} added to favourites` : `${item.name} removed from favourites`);
        if (view === "favs" && !added) {
            items = items.filter((i) => i.id !== item.id);
            render();
            return;
        }
        const node = tileOf(item.id);
        const star = node.querySelector(".star");
        star.setAttribute("aria-pressed", String(added));
        star.textContent = added ? "★" : "☆";
        star.classList.remove("pop");
        if (added) { void star.offsetWidth; star.classList.add("pop"); }
    }

    function applySort() {
        $("sortKey").value = config.sortKey;
        const up = config.sortDir === 1;
        $("sortDir").textContent = up ? "↑" : "↓";
        $("sortDir").setAttribute("aria-label", up ? "Ascending. Switch to descending" : "Descending. Switch to ascending");
    }

    // ---- search (names in the open folder) ----
    function setFind(text) {
        $("find").value = text;
        query = text.trim().toLowerCase();
        $("findClear").hidden = !text;
    }

    function search(text) {
        setFind(text);
        selected.clear(); // Place must not take pictures that are hidden
        render();
        announce(`${$("grid").querySelectorAll(".tile").length} items match`);
    }

    // a file dropped on the panel must not replace the panel
    document.addEventListener("dragover", (e) => e.preventDefault());
    document.addEventListener("drop", (e) => e.preventDefault());

    // ---- update notice ----
    let latest = null;
    function showUpdate() {
        $("update").hidden = !latest || latest === config.dismissed;
        $("updateText").textContent = `Update ${latest} available`;
    }

    // ---- settings ----
    function showOpened() {
        const { count, bytes } = api.openedInfo();
        $("openedInfo").textContent = count ? `${count} ${count === 1 ? "file" : "files"}, ${Math.ceil(bytes / 1048576)} MB` : "No files";
        $("openedDelete").disabled = !count;
        return count;
    }

    function openSettings() {
        $("theme").value = config.theme;
        $("version").textContent = `DROP!T ${api.version}`;
        $("versionGet").hidden = !latest;
        showOpened();
        $("settings").showModal();
    }

    async function deleteOpened() {
        const count = showOpened();
        const files = count === 1 ? "file" : "files";
        if (!count || !await ask(`Delete ${count} opened ${files} from this PC? Changes you saved in them will be lost. Files in Google Drive do not change.`, `Delete ${count} ${files}`)) return;
        const result = await api.deleteOpened();
        showOpened();
        toast(`Deleted ${result.deleted}.`
            + (result.kept ? ` Kept ${result.kept} open in ${api.appName}.` : "")
            + (result.failed ? ` Could not delete ${result.failed}. Try again.` : ""), result.failed ? "error" : "success");
    }

    // ---- keyboard ----
    // Focus a tile, then glide it into view. The native focus scroll jumps.
    function reveal(node) {
        if (!node) return;
        node.focus({ preventScroll: true });
        const box = $("scroller");
        const frame = box.getBoundingClientRect();
        const rect = node.getBoundingClientRect();
        glideGrid(box.scrollTop + Math.min(0, rect.top - frame.top - 8) + Math.max(0, rect.bottom - frame.bottom + 8));
    }

    $("grid").addEventListener("keydown", (e) => {
        const node = e.target.closest(".tile");
        if (!node || e.target !== node) return;
        const list = Array.from($("grid").querySelectorAll(".tile"));
        const at = list.indexOf(node);
        const item = itemOf(node.dataset.id);
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns(), ArrowDown: columns(), Home: -at, End: list.length - 1 - at }[e.key];
        if (step !== undefined) reveal(list[at + step]);
        else if (e.key === " ") select(item, true);
        else if (e.key === "Enter") { if (selected.has(item.id)) placeAll(picked()); else activate(item); }
        else if (e.key.toLowerCase() === "f" && !e.ctrlKey) favourite(item);
        else return;
        e.preventDefault();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && e.target.tagName !== "INPUT" && !$("browser").hidden && !document.querySelector("dialog[open]") && !$("up").disabled) {
            e.preventDefault();
            $("up").click();
        }
    });

    function smoothWheel(box) {
        const still = window.matchMedia("(prefers-reduced-motion: reduce)");
        let target = 0;
        let frame = 0;
        const glide = () => {
            const left = target - box.scrollTop;
            const before = box.scrollTop;
            box.scrollTop += Math.sign(left) * Math.max(1, Math.abs(left) * 0.18);
            frame = Math.abs(target - box.scrollTop) >= 1 && box.scrollTop !== before ? requestAnimationFrame(glide) : 0;
        };
        const glideTo = (top) => {
            target = Math.min(box.scrollHeight - box.clientHeight, Math.max(0, top));
            if (still.matches) box.scrollTop = target;
            else if (!frame) frame = requestAnimationFrame(glide);
        };
        box.addEventListener("wheel", (e) => {
            if (still.matches || e.ctrlKey || !e.deltaY) return;
            e.preventDefault();
            const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
            glideTo((frame ? target : box.scrollTop) + delta);
        }, { passive: false });
        return glideTo;
    }

    // ---- wiring ----
    $("startAdd").onclick = openAdd;
    $("addFolder").onclick = openAdd;
    $("addClose").onclick = () => $("add").close();
    $("addBack").onclick = () => addStep(false);
    $("addDrive").onclick = () => addStep(true);
    $("addLocal").onclick = () => addLocal().catch(report);
    $("link").oninput = () => { $("linkAdd").disabled = !$("link").value.trim(); linkNote(""); };
    $("linkForm").onsubmit = addLink;
    for (const b of $("views").children) b.onclick = () => { view = b.dataset.view; load("forward"); };
    $("up").onclick = async () => {
        const left = trail.pop();
        setFind("");
        await load("back", left.id);
    };
    $("refresh").onclick = () => load();
    $("sortKey").onchange = () => { api.store.save({ sortKey: $("sortKey").value }); render(); };
    $("sortDir").onclick = () => { api.store.save({ sortDir: -config.sortDir }); applySort(); render(); };
    $("placeBtn").onclick = () => placeAll(picked());
    $("settingsBtn").onclick = openSettings;
    $("startSettings").onclick = openSettings;
    $("placeList").addEventListener("wheel", (e) => { $("placeList").scrollLeft += e.deltaY; }, { passive: true });
    $("theme").onchange = () => { api.store.save({ theme: $("theme").value }); applyTheme(); };
    $("openedDelete").onclick = () => deleteOpened().catch(report);
    $("find").oninput = () => search($("find").value);
    $("findClear").onclick = () => { search(""); $("find").focus(); };
    $("find").onkeydown = (e) => {
        if (e.key === "Escape" && $("find").value) search("");
        else if (["Escape", "Enter", "ArrowDown"].includes(e.key)) tileOf(focused)?.focus();
        else return;
        e.preventDefault();
    };
    $("updateGet").onclick = $("versionGet").onclick = () => api.openSite();
    $("updateClose").onclick = () => { api.store.save({ dismissed: latest }); showUpdate(); };

    new ResizeObserver(() => {
        const grid = $("grid");
        if (!$("browser").hidden && grid.childElementCount && Number(grid.getAttribute("aria-colcount")) !== columns()) render();
    }).observe($("scroller"));
    new ResizeObserver(() => $("placeList").querySelector(".on")?.scrollIntoView({ block: "nearest", inline: "nearest" })).observe($("placeList"));
    const glideGrid = smoothWheel($("scroller"));

    if (inHost) {
        // keys that the host application would otherwise take while the panel has focus
        // Backspace, Enter, Escape, Space, End, Home, arrows, F. A Mac uses its own key codes.
        const keys = navigator.platform.startsWith("Mac") ? [51, 36, 53, 49, 119, 115, 123, 126, 124, 125, 3] : [8, 13, 27, 32, 35, 36, 37, 38, 39, 40, 70];
        cs.registerKeyEventsInterest(JSON.stringify(keys.map((keyCode) => ({ keyCode }))));
    }
    document.querySelector('option[value="auto"]').textContent = `Match ${api.appName}`;
    api.onThemeChange(applyTheme);
    applyTheme();
    applySort();

    if (config.folders.length) openTab(config.folders[0].id).catch(report);
    else { showScreen("start"); renderTabs(); }
    api.latestVersion().then((found) => { latest = found; showUpdate(); });
})();
