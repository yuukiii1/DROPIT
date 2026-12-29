const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const crypto = require("crypto");

const { createDrive } = require("../com.driveshop.cep/js/drive");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ds-"));
const md5 = (b) => crypto.createHash("md5").update(b).digest("hex");

async function fakeServer(handler) {
    const server = http.createServer(handler);
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}`;
    return { url, close: () => { server.closeAllConnections(); server.close(); } };
}
const json = (res, status, data) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));

test("list follows pages, backs off on 429 and sends only the API key and resource keys", async () => {
    const seen = [];
    const server = await fakeServer((req, res) => {
        seen.push(req.headers);
        const q = new URL(req.url, "http://x").searchParams;
        if (seen.length === 1) return json(res, 429, {});
        if (!q.has("q")) return json(res, 200, { id: "kid", name: "a.png" });
        assert.strictEqual(q.get("q"), "'it\\'s' in parents and trashed = false");
        json(res, 200, q.get("pageToken") ? { files: [{ id: "2", name: "b" }] } : { files: [{ id: "kid", name: "a", resourceKey: "0-kid" }], nextPageToken: "n" });
    });
    const drive = createDrive({ apiKey: "K", base: server.url, sleep: async () => {} });
    drive.remember({ id: "it's", resourceKey: "0-dir" });
    assert.deepStrictEqual((await drive.children("it's")).map((f) => f.id), ["kid", "2"]);
    await drive.metadata("kid");
    assert.ok(seen.every((h) => h["x-goog-api-key"] === "K" && !h.authorization));
    assert.strictEqual(seen[1]["x-goog-drive-resource-keys"], "it's/0-dir");
    assert.strictEqual(seen.at(-1)["x-goog-drive-resource-keys"], "kid/0-kid");
    server.close();
});

test("a private folder and a Google block get clear messages", async () => {
    let status = 404;
    const server = await fakeServer((req, res) => res.writeHead(status).end("<html>blocked</html>"));
    const drive = createDrive({ apiKey: "K", base: server.url });
    await assert.rejects(drive.metadata("x"), { code: "missing", message: /Anyone with the link/ });
    status = 403;
    await assert.rejects(drive.metadata("x"), { code: "drive", message: /Try again later/ });
    await assert.rejects(createDrive({ base: server.url }).metadata("x"), /no API key/);
    server.close();
});

test("download checks the checksum and removes a damaged file", async () => {
    const server = await fakeServer((req, res) => res.end("hello"));
    const drive = createDrive({ apiKey: "K", base: server.url });
    const part = path.join(tmp(), "x.part");
    await drive.download({ id: "1", md5Checksum: md5("hello"), size: "5" }, part);
    assert.strictEqual(fs.readFileSync(part, "utf8"), "hello");
    await assert.rejects(drive.download({ id: "1", md5Checksum: "bad" }, part), { code: "checksum" });
    assert.ok(!fs.existsSync(part));
    server.close();
});

test("thumbnail only goes to Google hosts", async () => {
    const drive = createDrive({ apiKey: "K" });
    await assert.rejects(drive.thumbnail("https://evil.example.com/a.png"), { code: "drive" });
});
