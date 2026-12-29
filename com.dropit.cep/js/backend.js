// Node side of the panel: joins Drive, local folders, settings and Photoshop or Illustrator.
const fs = require("fs");
const path = require("path");
const os = require("os");
const U = require("./util");
const { request, parseJson } = require("./http");
const { createDrive } = require("./drive");
const { createStore, readJson } = require("./store");
const { createLocal } = require("./local");

const TEMP = "DROPIT-"; // start of the name of a download folder
const SITE = "https://driveshop-panel.vercel.app";
const { isLocal } = U;

// Temp folders that a crash left behind. A day of grace keeps running downloads safe.
function sweepTemp(now = Date.now()) {
    for (const name of fs.readdirSync(os.tmpdir())) {
        if (!name.startsWith(TEMP)) continue;
        const folder = path.join(os.tmpdir(), name);
        try {
            const stat = fs.lstatSync(folder);
            if (stat.isDirectory() && now - stat.mtimeMs > 86400000) fs.rmSync(folder, { recursive: true, force: true });
        } catch (err) { /* in use: the next start takes it */ }
    }
}

function dataRoot(platform = process.platform) {
    if (platform === "darwin") return path.join(os.homedir(), "Library", "Application Support");
    return process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
}

function createBackend(cs) {
    let illustrator = false;
    try { illustrator = cs.getHostEnvironment().appId === "ILST"; } catch (err) { /* tests: Photoshop */ }
    const appName = illustrator ? "Illustrator" : "Photoshop";
    const appData = dataRoot();
    const shared = path.join(appData, "DROPIT");
    // Settings from the old name (DriveShop) move across once. If the move fails, the old folder stays as it is.
    const old = path.join(appData, "DriveShop");
    if (!fs.existsSync(shared) && fs.existsSync(old)) { try { fs.renameSync(old, shared); } catch (e) { } }
    // Each application has its own folder: "Delete opened files" only knows what its own application has open.
    const dir = illustrator ? path.join(shared, "illustrator") : shared;
    const first = path.join(dir, "config.json"), photoshops = path.join(shared, "config.json");
    if (illustrator && !fs.existsSync(first) && fs.existsSync(photoshops)) { // starts with the same folders
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(photoshops, first);
    }
    const opened = path.join(dir, "opened"); // files that became a document stay here
    const store = createStore(dir);
    fs.rmSync(path.join(dir, "token.bin"), { force: true }); // the sign-in token of versions before 1.3
    sweepTemp();
    const client = readJson(path.join(__dirname, "client.json"), {});
    const drive = createDrive({ apiKey: client.api_key });
    [...store.config.folders, ...store.favorites()].forEach(drive.remember);
    // only real paths: a Drive id would resolve against the current folder and widen the allowed paths
    const local = createLocal(() => store.config.folders.filter((f) => isLocal(f.id)));
    const manifest = fs.readFileSync(path.join(__dirname, "..", "CSXS", "manifest.xml"), "utf8");
    const version = /ExtensionBundleVersion="([\d.]+)"/.exec(manifest)[1];
    let queue = Promise.resolve(); // one full-size picture in memory at a time

    async function localThumbnail(item) {
        const shot = await local.preview(item);
        if (!shot) return null;
        const url = URL.createObjectURL(new Blob([shot.data], { type: shot.type }));
        try {
            const image = new Image();
            image.src = url;
            await image.decode();
            const width = image.naturalWidth || 240;
            const height = image.naturalHeight || 180;
            const scale = Math.min(1, 240 / Math.max(width, height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(width * scale));
            canvas.height = Math.max(1, Math.round(height * scale));
            canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
            const small = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp"));
            return small && URL.createObjectURL(small);
        } finally {
            URL.revokeObjectURL(url);
        }
    }
    const host = (fn, ...args) => new Promise((resolve) => {
        cs.evalScript(`${fn}(${args.map((a) => U.jsxString(a)).join(",")})`, (result) => resolve(String(result).split("|")));
    });
    const openedFiles = () => {
        let names;
        try { names = fs.readdirSync(opened); } catch (err) { return []; }
        return names.map((name) => path.join(opened, name)).filter((file) => fs.statSync(file).isFile());
    };

    return {
        store,
        version,
        appName,
        children: (id) => isLocal(id) ? local.children(id) : drive.children(id),
        metadata: (id) => isLocal(id) ? local.metadata(id) : drive.metadata(id),

        async driveFolder(link) {
            const wanted = U.driveLink(link);
            drive.remember(wanted);
            const found = await drive.metadata(wanted.id);
            if (found.mimeType !== U.FOLDER) throw Object.assign(new Error("This link is for a file. Use a folder link."), { code: "link" });
            return { id: found.id, name: found.name, resourceKey: wanted.resourceKey };
        },

        pickFolder() {
            const result = window.cep.fs.showOpenDialogEx(false, true, "Add folder", "");
            if (result.err) throw new Error("The folder window did not open");
            if (!result.data.length) return null;
            const id = path.resolve(result.data[0]);
            return { id, name: path.basename(id) || id };
        },

        async thumbnail(item) {
            if (isLocal(item.id)) return (queue = queue.catch(() => {}).then(() => localThumbnail(item)));
            if (!item.thumbnailLink) return null;
            return URL.createObjectURL(new Blob([await drive.thumbnail(item.thumbnailLink)]));
        },

        // A Drive file goes to a temp folder of its own. A local file is used where it is.
        async download(item, onProgress, signal) {
            if (isLocal(item.id)) return item.id;
            const folder = fs.mkdtempSync(path.join(os.tmpdir(), TEMP));
            const file = path.join(folder, U.safeName(item.name));
            try {
                await drive.download(item, file + ".part", { onProgress, signal });
                fs.renameSync(file + ".part", file);
            } catch (err) {
                fs.rmSync(folder, { recursive: true, force: true });
                throw err;
            }
            return file;
        },
        // Deletes a temp download. Every other path stays, so a user file is never deleted.
        discard(file) {
            const folder = path.dirname(file);
            if (path.dirname(folder) !== path.resolve(os.tmpdir()) || !path.basename(folder).startsWith(TEMP)) return;
            try { fs.rmSync(folder, { recursive: true, force: true }); } catch (err) { /* Windows still holds it; the next start takes it */ }
        },
        // Moves a temp download somewhere lasting, before Photoshop opens it as a document.
        keep(file, id) {
            if (isLocal(id)) return file;
            fs.mkdirSync(opened, { recursive: true });
            const kept = path.join(opened, U.uniqueName(path.basename(file), fs.readdirSync(opened)));
            fs.copyFileSync(file, kept);
            this.discard(file);
            return kept;
        },

        openedInfo() {
            const files = openedFiles();
            return { count: files.length, bytes: files.reduce((sum, file) => sum + fs.statSync(file).size, 0) };
        },
        // Deletes the opened files, but never one that is open now.
        async deleteOpened() {
            const [word, ...paths] = await host("dsOpenPaths");
            if (word !== "ok") throw new Error(`${appName} did not answer. No file was deleted.`);
            const busy = new Set(paths.filter(Boolean).map((p) => path.resolve(p).toLowerCase()));
            const result = { deleted: 0, kept: 0, failed: 0 };
            for (const file of openedFiles()) {
                if (busy.has(file.toLowerCase())) { result.kept++; continue; }
                try { fs.rmSync(file); result.deleted++; } catch (err) { result.failed++; }
            }
            return result;
        },

        async docInfo() {
            const [kind, id, name] = await host("dsDocInfo");
            return kind === "doc" ? { id, name } : null;
        },
        place: (file, docId) => host("dsPlace", file, docId || ""),
        open: (file) => host("dsOpen", file),

        // The newer version number on the website, or null. A failed check is silent.
        async latestVersion(url = SITE + "/version.json") {
            try {
                const res = await request(url, { timeout: 8000 });
                const latest = String(parseJson(res).version);
                return res.status === 200 && /^\d+\.\d+\.\d+$/.test(latest) && U.newer(latest, version) ? latest : null;
            } catch (err) {
                return null;
            }
        },
        // a fixed address: nothing from a server reaches the browser
        openSite: () => cs.openURLInDefaultBrowser(SITE + "/"),
        openExternal(url) {
            if (/^https:\/\/([\w-]+\.)*google\.com\//.test(url)) cs.openURLInDefaultBrowser(url);
        },
        hostColour() {
            try {
                const c = cs.getHostEnvironment().appSkinInfo.panelBackgroundColor.color;
                return U.toHex([c.red, c.green, c.blue]);
            } catch (err) {
                return "#535353";
            }
        },
        onThemeChange: (callback) => cs.addEventListener("com.adobe.csxs.events.ThemeColorChanged", callback),
    };
}

module.exports = { createBackend, sweepTemp, dataRoot };
