// Small request helper on Node core; Photoshop's Node has no fetch.
const http = require("http");
const https = require("https");

function request(url, options = {}) {
    const { method = "GET", headers = {}, body, onResponse, signal, timeout = 60000 } = options;
    return new Promise((resolve, reject) => {
        if (signal && signal.aborted) return reject(Object.assign(new Error("Cancelled"), { code: "cancelled" }));
        const lib = url.startsWith("https:") ? https : http;
        const all = body ? Object.assign({ "Content-Length": Buffer.byteLength(body) }, headers) : headers;
        const req = lib.request(url, { method, headers: all }, (res) => {
            if (onResponse && res.statusCode >= 200 && res.statusCode < 300) {
                return onResponse(res).then(() => resolve({ status: res.statusCode, headers: res.headers }), reject);
            }
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("error", reject);
            res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
        });
        const abort = () => req.destroy(Object.assign(new Error("Cancelled"), { code: "cancelled" }));
        if (signal) signal.addEventListener("abort", abort, { once: true });
        req.setTimeout(timeout, () => req.destroy(Object.assign(new Error("Timed out"), { code: "offline" })));
        req.on("error", (err) => reject(err.code === "cancelled" ? err : Object.assign(err, { code: "offline" })));
        req.end(body);
    });
}

function parseJson(res) {
    try { return JSON.parse(res.body.toString("utf8")); } catch (err) { return {}; }
}

module.exports = { request, parseJson };
