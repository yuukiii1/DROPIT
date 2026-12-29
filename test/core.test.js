const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const js = (name) => require("../com.driveshop.cep/js/" + name);
const U = js("util");
const { createStore } = js("store");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ds-"));

test("safeName blocks traversal, reserved names and long names", () => {
    assert.ok(!/[\\/]/.test(U.safeName("..\\..\\evil.png")));
    assert.notStrictEqual(U.safeName(".."), "..");
    assert.strictEqual(U.safeName(""), "file");
    assert.strictEqual(U.safeName("CON.png"), "_CON.png");
    assert.strictEqual(U.safeName("a. "), "a");
    assert.strictEqual(U.safeName("a<b>:c|?*.psd"), "a_b__c___.psd");
    const long = U.safeName("x".repeat(400) + ".psd");
    assert.ok(long.length <= 120 && long.endsWith(".psd"));
});

test("jsxString survives quotes, backslashes and line separators", () => {
    const raw = "C:\\a \"b\"\n\u2028\u2029'";
    const literal = U.jsxString(raw);
    assert.ok(!/[\u2028\u2029\n]/.test(literal));
    assert.strictEqual(eval(literal), raw);
});

test("sortItems keeps folders first and sorts names naturally", () => {
    const f = (name, extra) => Object.assign({ name, mimeType: "image/png" }, extra);
    const items = [f("a10.png", { size: "5" }), f("a2.png"), f("z", { mimeType: U.FOLDER })];
    assert.deepStrictEqual(U.sortItems(items, "name", 1).map((i) => i.name), ["z", "a2.png", "a10.png"]);
    assert.deepStrictEqual(U.sortItems(items, "name", -1).map((i) => i.name), ["z", "a10.png", "a2.png"]);
    assert.deepStrictEqual(U.sortItems(items, "size", -1).map((i) => i.name), ["z", "a10.png", "a2.png"]);
});

test("kindOf separates folders, placeable files and the rest", () => {
    assert.strictEqual(U.kindOf({ name: "x", mimeType: U.FOLDER }), "folder");
    assert.strictEqual(U.kindOf({ name: "x.PSD", mimeType: "application/octet-stream" }), "image");
    assert.strictEqual(U.kindOf({ name: "x.png", mimeType: "application/vnd.google-apps.document" }), "unsupported");
    assert.strictEqual(U.kindOf({ name: "x.exe", mimeType: "application/x-msdownload" }), "unsupported");
});

test("uniqueName never reuses a name", () => {
    assert.strictEqual(U.uniqueName("a.png", ["b.png"]), "a.png");
    assert.strictEqual(U.uniqueName("a.png", ["A.PNG", "a (2).png"]), "a (3).png");
});

test("driveLink takes Drive folder links only", () => {
    assert.deepStrictEqual(U.driveLink(" https://drive.google.com/drive/folders/1a-B_c?usp=sharing "), { id: "1a-B_c", resourceKey: undefined });
    assert.deepStrictEqual(U.driveLink("https://drive.google.com/drive/u/1/folders/abc?resourcekey=0-xy"), { id: "abc", resourceKey: "0-xy" });
    assert.strictEqual(U.driveLink("https://drive.google.com/open?id=abc").id, "abc");
    for (const bad of ["hello", "", "http://drive.google.com/drive/folders/abc", "https://drive.google.com.evil.com/drive/folders/abc",
        "https://evil.com/drive/folders/abc", "https://drive.google.com/drive/folders/a'b", "https://drive.google.com/drive/folders/abc?resourcekey=a%0Ab"]) {
        assert.throws(() => U.driveLink(bad), { code: "link" }, bad);
    }
    assert.throws(() => U.driveLink("https://drive.google.com/file/d/abc/view"), /for a file/);
    assert.ok(U.isLocal("D:\\Art") && U.isLocal("\\\\nas\\art") && !U.isLocal("1a-B_c"));
});

test("store moves a 1.1 config to one folder list, once", () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({
        theme: "dark", root: { id: "r", name: "Art", account: "me" }, locals: [{ id: "D:\\T", name: "T" }],
        favorites: { me: { a: { id: "a" } }, local: { b: { id: "b" } } },
    }));
    const store = createStore(dir);
    assert.deepStrictEqual(store.config.folders, [{ id: "r", name: "Art" }, { id: "D:\\T", name: "T" }]);
    assert.deepStrictEqual(store.favorites().map((f) => f.id).sort(), ["a", "b"]);
    store.save({ theme: "light" });
    const again = createStore(dir);
    assert.deepStrictEqual(again.config.folders, store.config.folders);
    assert.strictEqual(again.favorites().length, 2);
    assert.ok(!("root" in again.config) && !("locals" in again.config));
});

test("store recovers from a corrupt config and keeps favourites", () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, "config.json"), "{oops");
    const store = createStore(dir);
    assert.strictEqual(store.config.theme, "auto");
    assert.ok(fs.existsSync(path.join(dir, "config.json.bad")));
    const item = { id: "1", name: "a.png", mimeType: "image/png", resourceKey: "0-k", thumbnailLink: "secret" };
    assert.strictEqual(store.toggleFavorite(item, "r"), true);
    const [saved] = createStore(dir).favorites();
    assert.deepStrictEqual(saved, { id: "1", name: "a.png", mimeType: "image/png", resourceKey: "0-k", root: "r" });
    assert.strictEqual(store.toggleFavorite(item, "r"), false);
});

test("Match Photoshop passes WCAG AA on every host grey", () => {
    for (const bg of ["#323232", "#535353", "#757575", "#b8b8b8", "#f0f0f0"]) {
        const t = U.deriveTheme(bg);
        for (const back of [t.bg, t.surface, t.hover]) {
            assert.ok(U.contrast(t.text, back) >= 4.5, `text on ${bg}`);
            for (const key of ["muted", "danger", "success"]) assert.ok(U.contrast(t[key], back) >= 4.5, `${key} on ${bg}`);
            assert.ok(U.contrast(t.border, back) >= 3, `border on ${bg}`);
        }
    }
});

test("newer compares version numbers, not text", () => {
    assert.ok(U.newer("1.10.0", "1.9.0") && U.newer("2.0.0", "1.3.0"));
    assert.ok(!U.newer("1.3.0", "1.3.0") && !U.newer("1.2.9", "1.3.0"));
});
