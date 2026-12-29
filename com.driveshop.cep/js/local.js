// Folders on this PC. An item has the Drive item shape; its id is its absolute path.
// Read only: nothing here writes to a user folder.
const fs = require("fs");
const path = require("path");
const U = require("./util");

const SKIP = new Set(["$recycle.bin", "system volume information", "desktop.ini", "thumbs.db"]);
const PICTURES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif" };
const PICTURE_LIMIT = 60 * 1024 * 1024;
const RESOURCE_LIMIT = 16 * 1024 * 1024;

const missing = () => Object.assign(new Error("This folder is not available. Connect its drive, then select Refresh."), { code: "missing" });

function itemOf(full, stat) {
    const folder = stat.isDirectory();
    return { id: full, name: path.basename(full), mimeType: folder ? U.FOLDER : "application/octet-stream",
        size: folder ? undefined : String(stat.size), modifiedTime: stat.mtime.toISOString() };
}

// Photoshop stores a JPEG preview in image resource 1036 of a PSD or PSB.
async function psdPreview(file) {
    const handle = await fs.promises.open(file, "r");
    try {
        const read = async (at, length) => {
            const buffer = Buffer.alloc(length);
            const { bytesRead } = await handle.read(buffer, 0, length, at);
            return bytesRead === length ? buffer : null;
        };
        const head = await read(0, 30);
        if (!head || head.toString("latin1", 0, 4) !== "8BPS") return null;
        const start = 30 + head.readUInt32BE(26); // after the colour mode data
        const size = await read(start, 4);
        if (!size || size.readUInt32BE(0) > RESOURCE_LIMIT) return null;
        const data = await read(start + 4, size.readUInt32BE(0));
        for (let at = 0; data && at + 12 <= data.length && data.toString("latin1", at, at + 4) === "8BIM";) {
            const id = data.readUInt16BE(at + 4);
            const name = data[at + 6] + 1;
            const length = at + 6 + name + (name % 2);
            if (length + 4 > data.length) return null;
            const bytes = data.readUInt32BE(length);
            const body = length + 4;
            if (body + bytes > data.length) return null;
            if (id === 1036 && bytes > 28) return { type: "image/jpeg", data: data.subarray(body + 28, body + bytes) };
            at = body + bytes + (bytes % 2);
        }
        return null;
    } finally {
        await handle.close();
    }
}

// roots() -> [{id, name}] : the folders the user added. Nothing outside them is read.
function createLocal(roots) {
    function allowed(target) {
        const full = path.resolve(target);
        const inside = roots().some((root) => {
            const rest = path.relative(root.id, full);
            return rest !== ".." && !rest.startsWith(".." + path.sep) && !path.isAbsolute(rest);
        });
        if (!inside) throw missing();
        return full;
    }

    return {
        async children(id) {
            const dir = allowed(id);
            const names = await fs.promises.readdir(dir).catch(() => { throw missing(); });
            // shortcut: Node cannot read the Windows "hidden" attribute, so only known names are skipped
            const wanted = names.filter((n) => !n.startsWith(".") && !SKIP.has(n.toLowerCase()));
            const found = await Promise.all(wanted.map((name) => {
                const full = path.join(dir, name);
                // lstat: a link or junction could lead outside the folder. A locked entry is left out.
                return fs.promises.lstat(full).then((stat) => stat.isSymbolicLink() ? null : itemOf(full, stat), () => null);
            }));
            return found.filter(Boolean);
        },

        async metadata(id) {
            const full = allowed(id);
            return itemOf(full, await fs.promises.stat(full).catch(() => { throw missing(); }));
        },

        // {type, data} for a thumbnail, or null.
        async preview(item) {
            const full = allowed(item.id);
            const ext = U.extOf(item.name);
            if (ext === "psd" || ext === "psb") return psdPreview(full);
            if (!PICTURES[ext] || Number(item.size) > PICTURE_LIMIT) return null;
            return { type: PICTURES[ext], data: await fs.promises.readFile(full) };
        },
    };
}

module.exports = { createLocal };
