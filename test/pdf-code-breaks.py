"""Check code at a page boundary through the installed md2pdf command."""
from pathlib import Path
import re
from subprocess import check_call, check_output
from tempfile import TemporaryDirectory

# Leave a few lines on the first page. Exercise both Pandoc code environments
# and the two contexts where the template used to push the block forward.
with TemporaryDirectory() as work:
    for language, lead in (("python", "## Section\n\n### Subheading"), ("", "A short introduction.")):
        source = Path(work) / "page-break.md"
        code = "\n".join(f"marker{i:02} = {i}" for i in range(1, 21))
        source.write_text(
            "Start of page.\n\n\\vspace*{0.84\\textheight}\n\n"
            f"{lead}\n\n~~~{language}\n{code}\n~~~\n",
            encoding="utf-8",
        )
        check_call(["md2pdf", source])
        text = check_output(["pdftotext", "-layout", source.with_suffix(".pdf"), "-"], text=True)
        pages = text.rstrip("\f\n").split("\f")
        assert len(pages) == 2 and "marker01" in pages[0] and "marker20" in pages[1], text
        rows = re.findall(r"^\s*(\d+)\s+marker(\d+)\s*=", text, re.MULTILINE)
        assert [(int(n), int(marker)) for n, marker in rows] == [(i, i) for i in range(1, 21)], text
print("OK: highlighted and plain code split across pages with continuous line numbers")
