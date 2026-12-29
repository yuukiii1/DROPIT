// Photoshop side. Every call returns "word|detail" so the panel never parses JSON from ExtendScript.
function dsDocInfo() {
    if (!app.documents.length) return "none|";
    return "doc|" + app.activeDocument.id + "|" + app.activeDocument.name;
}

function dsFile(path) {
    return new File(path.replace(/%/g, "%25")); // File() decodes %xx in a name
}

function dsOpen(path) {
    try {
        app.open(dsFile(path));
        return "opened|" + app.activeDocument.name;
    } catch (e) {
        return "error|" + e.message;
    }
}

// Places into the document that was active when the user asked; "closed" if it is gone.
function dsPlace(path, docId) {
    try {
        if (!docId) return dsOpen(path);
        var target = null;
        for (var i = 0; i < app.documents.length; i++) {
            if (String(app.documents[i].id) === docId) target = app.documents[i];
        }
        if (!target) return "closed|";
        app.activeDocument = target;
        var desc = new ActionDescriptor();
        desc.putPath(charIDToTypeID("null"), dsFile(path));
        executeAction(charIDToTypeID("Plc "), desc, DialogModes.NO);
        return "placed|" + target.name;
    } catch (e) {
        return "error|" + e.message;
    }
}

// The files of all open documents, so that DriveShop never deletes one of them.
function dsOpenPaths() {
    var paths = ["ok"];
    for (var i = 0; i < app.documents.length; i++) {
        try { paths.push(app.documents[i].fullName.fsName); } catch (e) {} // never saved: no file
    }
    return paths.join("|");
}
