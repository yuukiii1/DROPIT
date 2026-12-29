const fs = require("fs");
const path = require("path");

const DEFAULTS = { theme: "auto", sortKey: "name", sortDir: 1, favorites: {}, folders: [] };

function writeJson(file, value) {
    const temp = file + ".tmp";
    fs.writeFileSync(temp, JSON.stringify(value, null, 2));
    fs.renameSync(temp, file);
}

function readJson(file, fallback) {
    let text;
    try {
        text = fs.readFileSync(file, "utf8");
    } catch (err) {
        if (err.code === "ENOENT") return fallback;
        throw err;
    }
    try {
        const value = JSON.parse(text);
        if (value && typeof value === "object") return value;
    } catch (err) { /* handled below */ }
    fs.renameSync(file, file + ".bad"); // keep the broken file for recovery
    return fallback;
}

function createStore(dir) {
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, "config.json");
    const saved = readJson(file, {});
    const config = Object.assign({}, DEFAULTS, { favorites: {}, folders: [] }, saved);
    if (!saved.folders) { // 1.1: one Drive root, local tabs, favourites per account
        const root = config.root ? [{ id: config.root.id, name: config.root.name }] : [];
        config.folders = root.concat(config.locals || []);
        config.favorites = Object.assign({}, ...Object.values(config.favorites));
    }
    delete config.root;
    delete config.locals;
    const save = (patch) => {
        Object.assign(config, patch);
        writeJson(file, config);
    };
    return {
        config,
        save,
        favorites: () => Object.values(config.favorites),
        toggleFavorite(item, root) {
            const list = config.favorites;
            const added = !list[item.id];
            if (added) list[item.id] = { id: item.id, name: item.name, mimeType: item.mimeType, resourceKey: item.resourceKey, root };
            else delete list[item.id];
            save();
            return added;
        },
    };
}

module.exports = { createStore, readJson, writeJson };
