#!/usr/bin/env bash
set -euo pipefail
project=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
export XDG_DATA_HOME="$work/data"
mkdir -p "$XDG_DATA_HOME"
# Exercise the published theme even when the checkout has private overrides.
export MD_TRANSFER_CONFIG="$work/config.json"
printf '{}\n' > "$MD_TRANSFER_CONFIG"
mkdir '课堂 Notes'
cat > '课堂 Notes/示例.md' <<'MD'
# 第一节 Typography

English 示例及 `inlineCode`

~~~sh
mysql> CREATE TABLE t(
    -> age INT);
mysql> SELECT 25;
~~~

***

# 第二节

~~~python
print("night owl")
~~~
MD
md2ppt '课堂 Notes/示例.md' -o '演示.pptx'
md2pdf '课堂 Notes/示例.md'
# Check the fonts used by the Marp browser as well as the exported documents.
chromium=${TEST_CHROMIUM:-$(command -v chromium || true)}
if [[ -n $chromium ]]; then
  "$project/md2ppt/node_modules/.bin/marp" --config-file "$project/md2ppt/marp.config.mjs" \
    '课堂 Notes/示例.md' -o slides.html
  node "$project/test/slide-fonts.cjs" "$chromium" "$work/slides.html"
fi
python3 - <<'PY'
from pathlib import Path
from subprocess import check_output
from xml.etree import ElementTree as ET
from zipfile import ZipFile
from unicodedata import normalize
import re

with ZipFile("演示.pptx") as slides:
    assert slides.testzip() is None
    assert len([n for n in slides.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)]) == 2
    for i, expected in enumerate([("第一节", "Typography", "English", "示例", "SELECT25;"),
                                  ("第二节", 'print("nightowl")')], start=1):
        root = ET.fromstring(slides.read(f"ppt/slides/slide{i}.xml"))
        runs = root.findall(".//{*}sp/{*}txBody/{*}p/{*}r/{*}t")
        editable = "".join(normalize("NFKC", "".join(run.text or "" for run in runs)).split())
        assert all(word in editable for word in expected), (i, editable, expected)
        if i == 1:
            by_color = {}
            for run in root.findall(".//{*}sp/{*}txBody/{*}p/{*}r"):
                rgb = run.find("{*}rPr/{*}solidFill/{*}srgbClr")
                if rgb is not None:
                    by_color.setdefault(rgb.get("val").upper(), []).append(run.findtext("{*}t", ""))
            for color, token in [("C792EA", "CREATETABLE"), ("82AAFF", "INT"), ("7FDBCA", "->")]:
                assert token in "".join("".join(by_color.get(color, [])).split()), (color, token, by_color)
pdf = Path("课堂 Notes/示例.pdf")
info = check_output(["pdfinfo", pdf], text=True)
assert re.search(r"^Pages:\s+1$", info, re.MULTILINE) and "(A4)" in info
text = check_output(["pdftotext", "-layout", pdf, "-"], text=True)
assert "SELECT 25;" in text and "night owl" in text
assert not re.search(r"^\s*(SQL|Python)\s*$", text, re.MULTILINE)
installed_times = check_output(["fc-list", "-f", "%{family}", ":family=Times New Roman"])
fonts = check_output(["pdffonts", pdf], text=True).replace("-", "").lower()
assert ("timesnewroman" if installed_times else "texgyretermes") in fonts, fonts
assert "jetbrainsmono" in fonts, fonts
image = check_output(["pdftoppm", "-f", "1", "-l", "1", "-singlefile", "-scale-to", "160", pdf])
assert image.count(bytes((1, 22, 39))) > 5000, "missing Night Owl canvas"
print("OK: two PPT slides, one A4 Night Owl PDF, Unicode paths and code highlighting")
PY
python3 "$project/test/pdf-code-breaks.py"
