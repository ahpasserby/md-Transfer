#!/usr/bin/env bash
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
export XDG_DATA_HOME="$work/data"
mkdir -p "$XDG_DATA_HOME"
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
image = check_output(["pdftoppm", "-f", "1", "-l", "1", "-singlefile", "-scale-to", "160", pdf])
assert image.count(bytes((1, 22, 39))) > 5000, "missing Night Owl canvas"
print("OK: two PPT slides, one A4 Night Owl PDF, Unicode paths and code highlighting")
PY
