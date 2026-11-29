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
# 第一节

SQL 示例

~~~sql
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
# PPTX stores slide images. Print the same Marp slides to inspect the fonts used to render them.
"$project/md2ppt/node_modules/.bin/marp" --config-file "$project/md2ppt/marp.config.mjs" \
  --pdf '课堂 Notes/示例.md' -o slides.pdf
python3 - <<'PY'
from pathlib import Path
from subprocess import check_output
from zipfile import ZipFile
import re

with ZipFile("演示.pptx") as slides:
    assert slides.testzip() is None
    assert len([n for n in slides.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)]) == 2
pdf = Path("课堂 Notes/示例.pdf")
info = check_output(["pdfinfo", pdf], text=True)
assert re.search(r"^Pages:\s+1$", info, re.MULTILINE) and "(A4)" in info
text = check_output(["pdftotext", "-layout", pdf, "-"], text=True)
assert "SELECT 25;" in text and "night owl" in text
assert not re.search(r"^\s*(SQL|Python)\s*$", text, re.MULTILINE)
installed_times = check_output(["fc-list", "-f", "%{family}", ":family=Times New Roman"])
for rendered in (pdf, "slides.pdf"):
    fonts = check_output(["pdffonts", rendered], text=True).replace("-", "").lower()
    assert ("timesnewroman" if installed_times else "texgyretermes") in fonts, (rendered, fonts)
    assert "jetbrainsmono" in fonts, (rendered, fonts)
image = check_output(["pdftoppm", "-f", "1", "-l", "1", "-singlefile", "-scale-to", "160", pdf])
assert image.count(bytes((1, 22, 39))) > 5000, "missing Night Owl canvas"
print("OK: two PPT slides, one A4 Night Owl PDF, Unicode paths and code highlighting")
PY
