const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createLocal } = require("../com.driveshop.cep/js/local");

function setup() {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), "ds-local-"));
    const root = path.join(base, "a");
    for (const dir of [root, path.join(root, "sub"), path.join(base, "ab")]) fs.mkdirSync(dir);
    for (const name of ["a.png", ".secret", "desktop.ini"]) fs.writeFileSync(path.join(root, name), "old");
    return { base, root, local: createLocal(() => [{ id: root, name: "a" }]) };
}

test("local folders stay inside their root and hide system files", async () => {
    const { base, root, local } = setup();
    fs.symlinkSync(base, path.join(root, "link"), "junction");
    assert.deepStrictEqual((await local.children(root)).map((i) => i.name).sort(), ["a.png", "sub"]);
    for (const outside of [path.join(root, ".."), path.join(base, "ab"), "Z:\\elsewhere"]) {
        await assert.rejects(async () => local.children(outside), { code: "missing" });
    }
    await assert.rejects(local.children(path.join(root, "gone")), { code: "missing" });
});

test("a PSD gives its embedded preview, and a cut-off PSD gives none", async () => {
    const { root, local } = setup();
    const jpeg = Buffer.from("JPEG");
    const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
    const resource = Buffer.concat([Buffer.from("8BIM"), Buffer.from([0x04, 0x0c, 0, 0]), u32(28 + jpeg.length), Buffer.alloc(28), jpeg]);
    const psd = Buffer.concat([Buffer.from("8BPS"), Buffer.alloc(22), u32(0), u32(resource.length), resource]);
    const file = path.join(root, "a.psd");
    fs.writeFileSync(file, psd);
    assert.strictEqual((await local.preview({ id: file, name: "a.psd" })).data.toString(), "JPEG");
    fs.writeFileSync(file, psd.subarray(0, psd.length - 10));
    assert.strictEqual(await local.preview({ id: file, name: "a.psd" }), null);
});
