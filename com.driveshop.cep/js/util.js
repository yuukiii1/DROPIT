// Pure helpers shared by Node and the panel.
(function () {
    const FOLDER = "application/vnd.google-apps.folder";
    const SHORTCUT = "application/vnd.google-apps.shortcut";
    const EXTENSIONS = ["psd", "psb", "png", "jpg", "jpeg", "gif", "bmp", "tif", "tiff", "webp", "svg", "pdf",
        "ai", "eps", "tga", "heic", "avif", "dng", "cr2", "cr3", "nef", "arw", "exr"];
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

    function extOf(name) {
        const dot = name.lastIndexOf(".");
        return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
    }

    function splitName(name) {
        const dot = name.lastIndexOf(".");
        return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
    }

    // A local id is an absolute path. A Drive id never has a slash.
    const isLocal = (id) => /[\\/]/.test(id);

    // A pasted folder link. The id and resource key go into URLs and a header, so only [\w-] passes.
    function driveLink(text) {
        const bad = (message) => Object.assign(new Error(message), { code: "link" });
        let url;
        try { url = new URL(String(text).trim()); } catch (err) { throw bad("This is not a Drive folder link. Copy it again."); }
        if (url.protocol !== "https:" || url.hostname !== "drive.google.com") throw bad("This is not a Drive folder link. Copy it again.");
        if (url.pathname.includes("/file/")) throw bad("This link is for a file. Use a folder link.");
        const found = /\/folders\/([^/]+)/.exec(url.pathname);
        const id = found ? found[1] : url.searchParams.get("id");
        const resourceKey = url.searchParams.get("resourcekey") || undefined;
        if (!/^[\w-]+$/.test(id || "") || (resourceKey && !/^[\w-]+$/.test(resourceKey))) throw bad("This is not a Drive folder link. Copy it again.");
        return { id, resourceKey };
    }

    // Drive names are untrusted: no separators, no reserved device names, bounded length.
    function safeName(name) {
        let clean = String(name || "").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/[. ]+$/, "").replace(/^\.+/, "_");
        if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(clean)) clean = "_" + clean;
        if (clean.length > 120) {
            const [stem, ext] = splitName(clean);
            const end = ext.slice(0, 16);
            clean = stem.slice(0, 120 - end.length) + end;
        }
        return clean || "file";
    }

    // A string literal that is safe inside an ExtendScript call.
    function jsxString(value) {
        return JSON.stringify(String(value)).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    }

    function kindOf(item) {
        const type = item.mimeType || "";
        if (type === FOLDER) return "folder";
        if (type.startsWith("application/vnd.google-apps.")) return "unsupported";
        return EXTENSIONS.includes(extOf(item.name)) ? "image" : "unsupported";
    }

    function sortItems(items, key, direction) {
        const value = {
            name: () => 0,
            modified: (i) => Date.parse(i.modifiedTime) || 0,
            size: (i) => Number(i.size) || 0,
            type: (i) => extOf(i.name),
        }[key] || (() => 0);
        return items.slice().sort((a, b) => {
            const folders = (b.mimeType === FOLDER) - (a.mimeType === FOLDER);
            if (folders) return folders;
            const x = value(a);
            const y = value(b);
            const order = typeof x === "string" ? collator.compare(x, y) : x - y;
            return (order || collator.compare(a.name, b.name)) * direction;
        });
    }

    function uniqueName(name, taken) {
        const used = new Set(taken.map((n) => n.toLowerCase()));
        if (!used.has(name.toLowerCase())) return name;
        const [stem, ext] = splitName(name);
        let n = 2;
        while (used.has(`${stem} (${n})${ext}`.toLowerCase())) n++;
        return `${stem} (${n})${ext}`;
    }

    const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const toHex = (rgb) => "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
    const mix = (from, to, amount) => toHex(toRgb(from).map((c, i) => c + (toRgb(to)[i] - c) * amount));
    function luminance(hex) {
        const [r, g, b] = toRgb(hex).map((c) => (c /= 255) <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    function contrast(a, b) {
        const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
        return (hi + 0.05) / (lo + 0.05);
    }

    // "Match Photoshop": build every token from the host panel colour.
    function deriveTheme(bg) {
        const dark = luminance(bg) <= 0.179;
        const text = dark ? "#ffffff" : "#000000";
        const surface = mix(bg, dark ? "#000000" : "#ffffff", dark ? 0.16 : 0.4);
        let hover = mix(bg, text, 0.07);
        if (contrast(text, hover) < 4.5) hover = bg;
        // step a colour towards the text colour until it passes on all backgrounds
        const reach = (start, ratio) => {
            for (let amount = 0; amount < 1; amount += 0.05) {
                const colour = mix(start, text, amount);
                if ([bg, surface, hover].every((back) => contrast(colour, back) >= ratio)) return colour;
            }
            return text;
        };
        return {
            bg, surface, hover, text,
            border: reach(mix(bg, text, 0.3), 3),
            muted: reach(mix(bg, text, 0.6), 4.5),
            accent: dark ? "#1473e6" : "#0d66d0",
            "on-accent": "#ffffff",
            danger: reach(dark ? "#ff9a9f" : "#b81d25", 4.5),
            success: reach(dark ? "#6fd6a3" : "#0b6b43", 4.5),
        };
    }

    // "1.10.0" is newer than "1.9.0".
    function newer(a, b) {
        const x = a.split(".").map(Number);
        const y = b.split(".").map(Number);
        const i = x.findIndex((n, k) => n !== (y[k] || 0));
        return i >= 0 && x[i] > (y[i] || 0);
    }

    const api = { isLocal, driveLink, newer, FOLDER, SHORTCUT, EXTENSIONS, extOf, safeName, jsxString, kindOf, sortItems, uniqueName, contrast, deriveTheme, toHex };
    if (typeof module === "object" && module.exports) module.exports = api;
    if (typeof window === "object") window.DSUtil = api;
})();
