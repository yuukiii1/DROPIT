// Photoshop and Illustrator side. Every call returns "word|detail" so the panel never parses JSON from ExtendScript.
var dsIllustrator = app.name.indexOf("Illustrator") >= 0;

// Illustrator documents have no id, so the file path (or the name of an unsaved one) stands in.
function dsKey(doc) {
    return dsIllustrator ? encodeURIComponent(doc.fullName.fsName) : String(doc.id);
}

function dsDocInfo() {
    if (!app.documents.length) return "none|";
    return "doc|" + dsKey(app.activeDocument) + "|" + app.activeDocument.name;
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
            if (dsKey(app.documents[i]) === docId) target = app.documents[i];
        }
        if (!target) return "closed|";
        app.activeDocument = target;
        if (dsIllustrator) {
            dsPlaceArt(target, dsFile(path));
            return "placed|" + target.name;
        }
        var desc = new ActionDescriptor();
        desc.putPath(charIDToTypeID("null"), dsFile(path));
        executeAction(charIDToTypeID("Plc "), desc, DialogModes.NO);
        return "placed|" + target.name;
    } catch (e) {
        return "error|" + e.message;
    }
}

// Embeds the file in the middle of the view, scaled down if it is larger than the artboard.
function dsPlaceArt(doc, file) {
    var item = doc.placedItems.add();
    try {
        item.file = file;
        var board = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect; // left, top, right, bottom
        var scale = Math.min(1, (board[2] - board[0]) / item.width, (board[1] - board[3]) / item.height);
        if (scale < 1) item.resize(scale * 100, scale * 100);
        var centre = doc.views[0].centerPoint;
        item.position = [centre[0] - item.width / 2, centre[1] + item.height / 2];
        item.embed();
    } catch (e) {
        try { item.remove(); } catch (gone) {} // no empty frame stays behind
        throw e;
    }
}

// The files of all open documents, so that DROP!T never deletes one of them.
function dsOpenPaths() {
    var paths = ["ok"];
    for (var i = 0; i < app.documents.length; i++) {
        try { paths.push(app.documents[i].fullName.fsName); } catch (e) {} // never saved: no file
    }
    return paths.join("|");
}
