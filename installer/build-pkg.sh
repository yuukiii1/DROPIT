#!/bin/bash
# Builds DROPIT-macOS.pkg with Photoshop and Illustrator choices. Run on a Mac: bash build-pkg.sh
set -e
export COPYFILE_DISABLE=1 # no "._" files in the package

HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
OUT="$HERE/DROPIT-macOS.pkg"
EXT="Library/Application Support/Adobe/CEP/extensions"
VERSION="$(sed -n 's/.*ExtensionBundleVersion="\([0-9.]*\)".*/\1/p' "$HERE/com.dropit.cep/CSXS/manifest.xml")"
[ -n "$VERSION" ] || { echo "No version in the manifest."; exit 1; }
[ -f "$HERE/com.dropit.cep/js/client.json" ] || { echo "com.dropit.cep/js/client.json is missing."; exit 1; }

# component <choice> <panel folder> <application shown in the Rosetta note, or empty>
component() {
    local choice="$1" name="$2" rosetta="$3"
    mkdir -p "$WORK/root_$choice/$EXT" "$WORK/scripts_$choice"
    cp -R "$HERE/com.dropit.cep" "$WORK/root_$choice/$EXT/$name"
    [ "$choice" = "illustrator" ] && cp "$HERE/manifest.illustrator.xml" "$WORK/root_$choice/$EXT/$name/CSXS/manifest.xml"
    # a zip made on Windows carries no Mac permissions
    find "$WORK/root_$choice" -type d -exec chmod 755 {} +
    find "$WORK/root_$choice" -type f -exec chmod 644 {} +

    cat > "$WORK/scripts_$choice/postinstall" <<POST
#!/bin/bash
CONSOLE_USER="\$(stat -f%Su /dev/console)"
USER_HOME="\$(eval echo ~\$CONSOLE_USER)"
# the panel is not signed, so CEP needs debug mode
for v in 11 12 13; do
    sudo -u "\$CONSOLE_USER" defaults write "com.adobe.CSXS.\$v" PlayerDebugMode 1
done
# a per-user copy would win over this one
rm -rf "\$USER_HOME/$EXT/$name"
POST
    if [ -n "$rosetta" ]; then
        cat >> "$WORK/scripts_$choice/postinstall" <<POST
if [ "\$(sysctl -n hw.optional.arm64 2>/dev/null)" = "1" ]; then
    launchctl asuser "\$(id -u "\$CONSOLE_USER")" sudo -u "\$CONSOLE_USER" osascript -e 'display dialog "On this Apple Silicon Mac, $rosetta must be opened with Rosetta or DROP!T will not load.\\n\\n1. Quit $rosetta.\\n2. In Finder, open Applications, then the Adobe $rosetta folder.\\n3. Right-click the $rosetta app and choose Get Info.\\n4. Tick Open using Rosetta.\\n5. Open $rosetta again." with title "DROP!T" buttons {"OK"} default button "OK" with icon caution' >/dev/null 2>&1
fi
POST
    fi
    echo "exit 0" >> "$WORK/scripts_$choice/postinstall"
    chmod 755 "$WORK/scripts_$choice/postinstall"

    pkgbuild --root "$WORK/root_$choice" --scripts "$WORK/scripts_$choice" \
        --identifier "com.dropit.$choice" --version "$VERSION" --install-location "/" "$WORK/$choice.pkg"
}

# Photoshop loads this kind of panel only under Rosetta on Apple Silicon. Illustrator loads it natively.
component photoshop com.dropit.cep Photoshop
component illustrator com.dropit.ai ""

mkdir -p "$WORK/resources"
cp "$HERE/pkg-background.png" "$WORK/resources/background.png"
cat > "$WORK/resources/welcome.txt" <<'TXT'
Welcome to DROP!T: your Google Drive and local pictures inside Photoshop and Illustrator, by Dheeman.

Click "Customize" to choose Photoshop, Illustrator or both.
Close the applications before you install.
TXT
cat > "$WORK/resources/conclusion.txt" <<'TXT'
DROP!T is installed.

1. Start Adobe Photoshop or Illustrator.
2. Open Window > Extensions (legacy) > DROP!T.

Apple Silicon Mac: open Photoshop with Rosetta (right-click the app, Get Info).
TXT
cat > "$WORK/distribution.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<installer-gui-script minSpecVersion="1">
    <title>DROP!T</title>
    <background file="background.png" alignment="bottomleft" scaling="proportional"/>
    <background-darkAqua file="background.png" alignment="bottomleft" scaling="proportional"/>
    <welcome file="welcome.txt"/>
    <conclusion file="conclusion.txt"/>
    <options customize="always" require-scripts="false"/>
    <choices-outline>
        <line choice="photoshop"/>
        <line choice="illustrator"/>
    </choices-outline>
    <choice id="photoshop" title="Adobe Photoshop" description="DROP!T panel for Photoshop 2022 or later." start_selected="true">
        <pkg-ref id="com.dropit.photoshop"/>
    </choice>
    <choice id="illustrator" title="Adobe Illustrator" description="DROP!T panel for Illustrator 2022 or later." start_selected="true">
        <pkg-ref id="com.dropit.illustrator"/>
    </choice>
    <pkg-ref id="com.dropit.photoshop" version="$VERSION">photoshop.pkg</pkg-ref>
    <pkg-ref id="com.dropit.illustrator" version="$VERSION">illustrator.pkg</pkg-ref>
</installer-gui-script>
XML

productbuild --distribution "$WORK/distribution.xml" --resources "$WORK/resources" --package-path "$WORK" "$OUT"
echo ""
echo "SUCCESS! Built: $OUT"
