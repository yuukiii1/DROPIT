// Creates test.png and test.psd once, then closes the temporary document.
function makeTestFiles(dir) {
    var folder = new Folder(dir);
    if (!folder.exists) folder.create();
    var png = new File(dir + "/test.png"), psd = new File(dir + "/test.psd");
    var doc = app.documents.add(400, 300, 72, "driveshop-test", NewDocumentMode.RGB, DocumentFill.TRANSPARENT);
    var color = new SolidColor();
    color.rgb.red = 20; color.rgb.green = 115; color.rgb.blue = 230;
    doc.selection.select([[50, 50], [350, 50], [350, 250], [50, 250]]);
    doc.selection.fill(color);
    doc.selection.deselect();
    doc.saveAs(psd, new PhotoshopSaveOptions(), true);
    doc.saveAs(png, new PNGSaveOptions(), true);
    doc.close(SaveOptions.DONOTSAVECHANGES);
    return png.exists && psd.exists ? "ok" : "failed";
}

// One line that describes the active document and its active layer.
function describeDoc() {
    if (!app.documents.length) return "no document";
    var doc = app.activeDocument;
    var where = "unsaved";
    try { where = doc.fullName.fsName; } catch (e) {}
    var out = "doc=" + doc.name + " | path=" + where + " | layers=" + doc.layers.length +
        " | active=" + doc.activeLayer.name + " | kind=" + doc.activeLayer.kind;
    try {
        var ref = new ActionReference();
        ref.putEnumerated(charIDToTypeID("Lyr "), charIDToTypeID("Ordn"), charIDToTypeID("Trgt"));
        var desc = executeActionGet(ref);
        var key = stringIDToTypeID("smartObject");
        if (desc.hasKey(key)) out += " | linked=" + desc.getObjectValue(key).getBoolean(stringIDToTypeID("linked"));
    } catch (e2) { out += " | linked=?"; }
    return out;
}
