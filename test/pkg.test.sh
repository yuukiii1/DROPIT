#!/bin/bash
# Checks a DROPIT-macOS.pkg that was built on Linux: bash test/pkg.test.sh <file.pkg>. Needs xar, cpio and python3. Installs nothing.
set -eo pipefail
PKG="$(realpath "$1")"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
fail() { echo "FAILED: $1"; exit 1; }

mkdir "$WORK/pkg"
(cd "$WORK/pkg" && xar -xf "$PKG")
for file in Distribution Resources/background.png Resources/welcome.txt Resources/conclusion.txt; do
    [ -s "$WORK/pkg/$file" ] || fail "$file is missing"
done

# bom <file>: one line for each path. Own reader, because the lsbom of bomutils looks at the wrong table and crashes.
bom() {
    python3 - "$1" <<'PY'
import struct, sys
data = open(sys.argv[1], "rb").read()
u = lambda fmt, at: struct.unpack_from(">" + fmt, data, at)
assert data[:8] == b"BOMStore"
index, _, names = u("III", 16)
block = lambda i: u("I", index + 4 + 8 * i)[0]
at, tables = names + 4, {}
for _ in range(u("I", names)[0]):
    i, size = u("IB", at)
    tables[data[at + 5:at + 5 + size]] = i
    at += 5 + size
page = block(u("I", block(tables[b"Paths"]) + 8)[0])
while not u("H", page)[0]:
    page = block(u("I", page + 12)[0])
paths = {}
while True:
    _, count, following, _ = u("HHII", page)
    for n in range(count):
        info, file = u("II", page + 12 + 8 * n)
        number, detail = u("II", block(info))
        parent = u("I", block(file))[0]
        name = data[block(file) + 4:data.index(b"\0", block(file) + 4)].decode()
        paths[number] = paths[parent] + "/" + name if parent else name
        kind, _, _, mode, user, group, _, size, _, crc = u("BBHHIIIIBI", block(detail))
        print(paths[number], "%o" % (mode & 0o7777), "%d:%d" % (user, group), *([crc, size] if kind == 1 else []))
    if not following:
        break
    page = block(following)
PY
}

# check <choice> <panel folder> <manifest>
check() {
    local choice="$1" name="$2" manifest="$3" part="$WORK/pkg/$1.pkg" out="$WORK/$1"
    grep -q ">#$choice.pkg</pkg-ref>" "$WORK/pkg/Distribution" || fail "$choice is not in the Distribution"
    grep -q 'install-location="/Library/Application Support/Adobe/CEP/extensions"' "$part/PackageInfo" || fail "$choice install location"
    mkdir -p "$out/files" "$out/scripts"
    (cd "$out/files" && gzip -dc "$part/Payload" | cpio -i --quiet)
    (cd "$out/scripts" && gzip -dc "$part/Scripts" | cpio -i --quiet)
    [ "$(ls -A "$out/files")" = "$name" ] || fail "$choice installs something other than $name"
    diff -r -x manifest.xml "$ROOT/com.dropit.cep" "$out/files/$name" || fail "$choice files"
    diff "$ROOT/$manifest" "$out/files/$name/CSXS/manifest.xml" || fail "$choice manifest"
    [ -x "$out/scripts/postinstall" ] && bash -n "$out/scripts/postinstall" || fail "$choice postinstall"
    gzip -dc "$part/Payload" | cpio -itvn --quiet | awk '$3 != 0 || $4 != 80 { exit 1 }' || fail "$choice owner is not root:admin"
    # the Bom must list the same paths, modes, owners, sizes and checksums as the archive
    diff <(bom "$part/Bom" | sort) <(cd "$out/files" && find . | while IFS= read -r f; do
        if [ -d "$f" ]; then echo "$f $(stat -c %a "$f") 0:80"; else echo "$f $(stat -c %a "$f") 0:80 $(cksum < "$f")"; fi
    done | sort) || fail "$choice Bom"
}
check photoshop com.dropit.cep com.dropit.cep/CSXS/manifest.xml
check illustrator com.dropit.ai installer/manifest.illustrator.xml
echo "Package test passed."
