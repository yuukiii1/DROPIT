// Sample data for a normal browser, to design and test the UI without Photoshop or Google.
(function () {
    if (window.__adobe_cep__) return;
    const U = window.DSUtil;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const item = (id, name, extra) => Object.assign({ id, name, mimeType: "image/png", size: "204800",
        modifiedTime: "2026-12-01T10:00:00Z", md5Checksum: id, webViewLink: "https://drive.google.com/" }, extra);
    const folder = (id, name) => item(id, name, { mimeType: U.FOLDER, size: undefined });
    const tree = {
        root: [folder("tex", "Textures"), folder("brush", "Brushes"),
            item("1", "rust-metal-wall-04.psd", { size: "48000000", modifiedTime: "2026-12-20T10:00:00Z" }),
            item("2", "logo.png"), item("3", "poster background final v2.jpg", { size: "3100000" }),
            item("4", "brief", { mimeType: "application/vnd.google-apps.document" }), item("5", "huge-scan.tif", { size: "900000000" })],
        tex: [item("6", "paper.png"), item("7", "grain.jpg")],
        brush: [],
        "D:\\Textures": [item("D:\\Textures\\stone.png", "stone.png", { webViewLink: undefined }), item("D:\\Textures\\wood.jpg", "wood.jpg", { webViewLink: undefined })],
        "D:\\Client work": [],
    };
    let picks = 0;
    const config = { theme: "auto", sortKey: "name", sortDir: 1, folders: [] };
    let favorites = [];
    let opened = 2;
    const colour = (id) => ["#a5552f", "#2f6fa5", "#5a8f4e", "#8a5aa0", "#b08a2e"][id.charCodeAt(0) % 5];

    window.DSMock = {
        store: {
            config,
            save: (patch) => Object.assign(config, patch),
            favorites: () => favorites.slice(),
            toggleFavorite(it, root) {
                const had = favorites.some((f) => f.id === it.id);
                favorites = had ? favorites.filter((f) => f.id !== it.id)
                    : favorites.concat({ id: it.id, name: it.name, mimeType: it.mimeType, root });
                return !had;
            },
        },
        version: "1.3.0",
        // a link with the id "private" fails
        driveFolder: async (link) => {
            const { id } = U.driveLink(link);
            await wait(400);
            if (id === "private") throw Object.assign(new Error("private"), { code: "missing" });
            return { id: tree[id] ? id : "root", name: "Shared art" };
        },
        children: async (id) => { await wait(250); return (tree[id] || []).slice(); },
        metadata: async (id) => {
            const found = Object.values(tree).flat().find((f) => f.id === id);
            if (!found) throw Object.assign(new Error("gone"), { code: "missing" });
            return found;
        },
        thumbnail: async (it) => "data:image/svg+xml," + encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180"><rect width="240" height="180" fill="${colour(it.id)}"/><circle cx="170" cy="60" r="40" fill="#fff" opacity=".35"/></svg>`),
        pickFolder: () => { const name = ["Textures", "Client work"][picks++ % 2]; return { id: "D:\\" + name, name }; },
        async download(it, onProgress, signal) {
            for (let p = 0.1; p <= 1; p += 0.1) {
                await wait(120);
                if (signal && signal.aborted) throw Object.assign(new Error("Cancelled"), { code: "cancelled" });
                onProgress(p);
            }
            return "C:/mock/" + it.name;
        },
        discard: () => {},
        keep: (file) => file,
        docInfo: async () => ({ id: "7", name: "Poster.psd" }),
        place: async () => ["placed", "Poster.psd"],
        open: async () => ["opened", "file"],
        openedInfo: () => ({ count: opened, bytes: opened * 16000000 }),
        deleteOpened: async () => { const deleted = opened; opened = 0; return { deleted, kept: 0, failed: 0 }; },
        // add ?update to the address to see the update notice
        latestVersion: async () => location.search.includes("update") ? "1.4.0" : null,
        openSite: () => {},
        openExternal: () => {},
        appName: "Photoshop",
        hostColour: () => "#535353",
        onThemeChange: () => {},
    };
})();
