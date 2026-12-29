const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

test("backend talks to the host script safely and reports its errors", async () => {
    process.env.APPDATA = fs.mkdtempSync(path.join(os.tmpdir(), "ds-"));
    const { createBackend } = require("../com.dropit.cep/js/backend");
    const calls = [];
    let answer = "doc|12|My \"Poster\".psd";
    const backend = createBackend({ evalScript: (code, done) => { calls.push(code); done(answer); } });

    assert.deepStrictEqual(await backend.docInfo(), { id: "12", name: "My \"Poster\".psd" });
    answer = "placed|x";
    await backend.place('C:\\a "b".png', "12");
    assert.strictEqual(calls.at(-1), 'dsPlace("C:\\\\a \\"b\\".png","12")');
    answer = "none|";
    assert.strictEqual(await backend.docInfo(), null);
});

test("host.jsx has every function the panel calls", () => {
    const jsx = fs.readFileSync(path.join(__dirname, "../com.dropit.cep/host.jsx"), "utf8");
    const js = fs.readFileSync(path.join(__dirname, "../com.dropit.cep/js/backend.js"), "utf8");
    for (const name of js.match(/"ds[A-Z]\w+"/g)) assert.ok(jsx.includes(`function ${name.slice(1, -1)}(`), name);
});

test("a local folder is used where it is, and old sign-in tokens go", async () => {
    process.env.APPDATA = fs.mkdtempSync(path.join(os.tmpdir(), "ds-"));
    fs.mkdirSync(path.join(process.env.APPDATA, "DROPIT"));
    const token = path.join(process.env.APPDATA, "DROPIT", "token.bin");
    fs.writeFileSync(token, "x");
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "ds-folder-"));
    fs.writeFileSync(path.join(root, "a.png"), "mine");
    const { createBackend } = require("../com.dropit.cep/js/backend");
    const backend = createBackend({ evalScript: (code, done) => done("") });
    assert.ok(!fs.existsSync(token));
    backend.store.save({ folders: [{ id: "driveFolderId", name: "d" }, { id: root, name: "f" }] });

    const [item] = await backend.children(root);
    assert.strictEqual(await backend.download(item), item.id);
    backend.discard(item.id);
    assert.strictEqual(backend.keep(item.id, item.id), item.id);
    assert.strictEqual(fs.readFileSync(item.id, "utf8"), "mine");
    await assert.rejects(async () => backend.metadata(path.join(process.cwd(), "package.json")), { code: "missing" });
});

test("discard deletes a temp download and nothing else", () => {
    process.env.APPDATA = fs.mkdtempSync(path.join(os.tmpdir(), "ds-"));
    const { createBackend } = require("../com.dropit.cep/js/backend");
    const backend = createBackend({ evalScript: (code, done) => done("") });
    const make = (prefix) => {
        const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), prefix)), "a.png");
        fs.writeFileSync(file, "x");
        return file;
    };
    const temp = make("DROPIT-"), other = make("photos-");
    backend.discard(other);
    assert.ok(fs.existsSync(other));
    backend.discard(temp);
    assert.ok(!fs.existsSync(path.dirname(temp)));
    const kept = backend.keep(make("DROPIT-"), "driveId");
    assert.ok(kept.startsWith(process.env.APPDATA) && fs.existsSync(kept));
});

test("delete opened files keeps the ones Photoshop has open, and needs its answer", async () => {
    process.env.APPDATA = fs.mkdtempSync(path.join(os.tmpdir(), "ds-"));
    const { createBackend } = require("../com.dropit.cep/js/backend");
    const folder = path.join(process.env.APPDATA, "DROPIT", "opened");
    fs.mkdirSync(folder, { recursive: true });
    const busy = path.join(folder, "a.psd"), idle = path.join(folder, "b.png");
    fs.writeFileSync(busy, "12");
    fs.writeFileSync(idle, "123");
    let answer = "EvalScript error.";
    const backend = createBackend({ evalScript: (code, done) => done(answer) });
    assert.deepStrictEqual(backend.openedInfo(), { count: 2, bytes: 5 });
    await assert.rejects(backend.deleteOpened(), /No file was deleted/);
    assert.ok(fs.existsSync(idle));
    answer = "ok|" + busy.toUpperCase();
    assert.deepStrictEqual(await backend.deleteOpened(), { deleted: 1, kept: 1, failed: 0 });
    assert.ok(fs.existsSync(busy) && !fs.existsSync(idle));
});

test("the start sweep removes only old download folders", () => {
    const { sweepTemp } = require("../com.dropit.cep/js/backend");
    const ours = fs.mkdtempSync(path.join(os.tmpdir(), "DROPIT-"));
    const other = fs.mkdtempSync(path.join(os.tmpdir(), "photos-"));
    sweepTemp();
    assert.ok(fs.existsSync(ours), "a new folder stays");
    sweepTemp(Date.now() + 2 * 86400000);
    assert.ok(!fs.existsSync(ours));
    assert.ok(fs.existsSync(other));
    fs.rmdirSync(other);
});

test("latestVersion gives a newer version only, and stays silent on failure", async () => {
    process.env.APPDATA = fs.mkdtempSync(path.join(os.tmpdir(), "ds-"));
    const { createBackend } = require("../com.dropit.cep/js/backend");
    const backend = createBackend({ evalScript: (code, done) => done("") });
    let body = '{"version":"99.0.0"}';
    const server = require("http").createServer((req, res) => res.end(body));
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}/version.json`;
    assert.strictEqual(await backend.latestVersion(url), "99.0.0");
    for (body of [`{"version":"${backend.version}"}`, '{"version":"<b>99</b>"}', "not json"]) assert.strictEqual(await backend.latestVersion(url), null);
    server.close();
    assert.strictEqual(await backend.latestVersion("http://127.0.0.1:1/version.json"), null);
});

test("settings from the old name move to the new folder", () => {
    const appData = fs.mkdtempSync(path.join(os.tmpdir(), "appdata-"));
    fs.mkdirSync(path.join(appData, "DriveShop"));
    fs.writeFileSync(path.join(appData, "DriveShop", "config.json"), JSON.stringify({ theme: "dark" }));
    process.env.APPDATA = appData;
    const { createBackend } = require("../com.dropit.cep/js/backend");
    assert.strictEqual(createBackend({}).store.config.theme, "dark");
    assert.ok(!fs.existsSync(path.join(appData, "DriveShop")));
    fs.rmSync(appData, { recursive: true, force: true });
});

test("Illustrator keeps its own data and starts with the Photoshop folders", () => {
    const appData = fs.mkdtempSync(path.join(os.tmpdir(), "appdata-"));
    fs.mkdirSync(path.join(appData, "DROPIT"));
    fs.writeFileSync(path.join(appData, "DROPIT", "config.json"), JSON.stringify({ theme: "dark", folders: [] }));
    process.env.APPDATA = appData;
    const { createBackend } = require("../com.dropit.cep/js/backend");
    const backend = createBackend({ getHostEnvironment: () => ({ appId: "ILST" }) });
    assert.strictEqual(backend.appName, "Illustrator");
    assert.strictEqual(backend.store.config.theme, "dark");
    backend.store.save({ theme: "light" });
    assert.strictEqual(createBackend({}).store.config.theme, "dark");
    fs.rmSync(appData, { recursive: true, force: true });
});

test("the Mac keeps its data in Application Support", () => {
    const { dataRoot } = require("../com.dropit.cep/js/backend");
    assert.strictEqual(dataRoot("darwin"), path.join(os.homedir(), "Library", "Application Support"));
});

test("the Illustrator manifest matches the Photoshop one", () => {
    const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
    const version = (text) => text.match(/(BundleVersion|Version)="\d+\.\d+\.\d+"/g).join();
    const ai = read("installer/manifest.illustrator.xml");
    assert.strictEqual(version(ai), version(read("com.dropit.cep/CSXS/manifest.xml")));
    assert.match(ai, /Name="ILST"/);
    assert.doesNotMatch(ai, /PHXS|com\.dropit\.cep/);
});
