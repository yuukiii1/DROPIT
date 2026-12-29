// Drive v3 reads with an API key. Only folders that are shared with anyone with the link work.
const fs = require("fs");
const crypto = require("crypto");
const { request, parseJson } = require("./http");
const { SHORTCUT } = require("./util");

const FIELDS = "id,name,mimeType,size,modifiedTime,md5Checksum,thumbnailLink,webViewLink,resourceKey,shortcutDetails";
const fail = (code, message) => Object.assign(new Error(message), { code });

function createDrive({ apiKey, base = "https://www.googleapis.com", sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
    const keys = new Map(); // id -> resource key; old shared links need it
    const remember = ({ id, resourceKey }) => { if (id && resourceKey) keys.set(id, resourceKey); };
    const keyed = (id) => keys.has(id) ? { "X-Goog-Drive-Resource-Keys": `${id}/${keys.get(id)}` } : {};

    // Adds the API key for the API only, and backs off on rate limits and server errors.
    async function call(url, options = {}) {
        const api = url.startsWith(base + "/");
        if (api && !apiKey) throw fail("drive", "This copy of DriveShop has no API key.");
        const headers = Object.assign(api ? { "X-Goog-Api-Key": apiKey } : {}, options.headers);
        for (let attempt = 0; ; attempt++) {
            const res = await request(url, Object.assign({}, options, { headers }));
            const limited = res.status === 429 || res.status >= 500 ||
                (res.status === 403 && /rateLimit/i.test(String(res.body)));
            if (!limited || attempt >= 4) return res;
            await sleep(500 * 2 ** attempt);
        }
    }

    function check(res) {
        if (res.status >= 200 && res.status < 300) return res;
        if (res.status === 404) throw fail("missing", "DriveShop cannot open this. Set General access to \"Anyone with the link\".");
        if (res.status === 403 || res.status === 429) throw fail("drive", "Google refused the request. It limits downloads at times. Try again later.");
        throw fail("drive", ((parseJson(res).error || {}).message) || `Drive error ${res.status}`);
    }

    const getJson = async (path, params, headers) => parseJson(check(await call(`${base}/drive/v3/${path}?${new URLSearchParams(params)}`, { headers })));

    async function metadata(id) {
        const item = await getJson(`files/${encodeURIComponent(id)}`, { fields: FIELDS, supportsAllDrives: "true" }, keyed(id));
        remember(item);
        return item;
    }

    // A shortcut takes the target's id and content facts but keeps its own name.
    async function follow(item) {
        if (item.mimeType !== SHORTCUT) return item;
        try {
            const { targetId, targetResourceKey } = item.shortcutDetails;
            remember({ id: targetId, resourceKey: targetResourceKey });
            const target = await metadata(targetId);
            const name = target.name.includes(".") && !item.name.includes(".") ? target.name : item.name;
            return Object.assign(target, { name });
        } catch (err) {
            if (err.code !== "missing" && err.code !== "drive") throw err;
            return item; // broken or private shortcut: shown as unsupported
        }
    }

    const quoted = (id) => `'${String(id).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

    async function children(folderId) {
        const files = [];
        let pageToken = "";
        do {
            const data = await getJson("files", Object.assign({
                q: `${quoted(folderId)} in parents and trashed = false`,
                fields: `nextPageToken,files(${FIELDS})`, pageSize: "1000",
                supportsAllDrives: "true", includeItemsFromAllDrives: "true",
            }, pageToken ? { pageToken } : {}), keyed(folderId));
            files.push(...(data.files || []));
            pageToken = data.nextPageToken;
        } while (pageToken);
        files.forEach(remember);
        return Promise.all(files.map(follow));
    }

    return {
        metadata,
        remember,
        children,

        async thumbnail(link) {
            const host = new URL(link).hostname;
            if (!link.startsWith("https://") || !/(^|\.)(google|googleusercontent)\.com$/.test(host)) throw fail("drive", "Bad thumbnail link");
            return check(await call(link)).body;
        },

        async download(file, part, { onProgress, signal } = {}) {
            const hash = crypto.createHash("md5");
            let done = 0;
            try {
                check(await call(`${base}/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`, {
                    signal,
                    headers: keyed(file.id),
                    onResponse: (res) => new Promise((resolve, reject) => {
                        const out = fs.createWriteStream(part);
                        const stop = (err) => { out.destroy(); reject(err); };
                        res.on("data", (chunk) => {
                            hash.update(chunk);
                            done += chunk.length;
                            if (onProgress && file.size) onProgress(Math.min(1, done / file.size));
                        });
                        res.on("error", stop);
                        res.on("aborted", () => stop(fail("offline", "The download stopped")));
                        out.on("error", stop);
                        out.on("finish", resolve);
                        res.pipe(out);
                    }),
                }));
                if (file.md5Checksum && hash.digest("hex") !== file.md5Checksum) throw fail("checksum", "The download was damaged. Try again.");
            } catch (err) {
                fs.rmSync(part, { force: true });
                throw err;
            }
        },
    };
}

module.exports = { createDrive };
