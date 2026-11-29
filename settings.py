"""Read shared defaults and optional machine-specific overrides."""
import json
import os
import shutil
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent


def load_settings():
    defaults = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
    explicit = os.environ.get("MD_TRANSFER_CONFIG")
    local = Path(explicit).expanduser() if explicit else ROOT / "config.local.json"
    settings = defaults.copy()
    if explicit or local.exists():
        try:
            overrides = json.loads(local.read_text(encoding="utf-8"))
            if not isinstance(overrides, dict):
                raise ValueError("expected a JSON object")
            for key, value in overrides.items():
                if key not in defaults or not isinstance(value, type(defaults[key])):
                    raise ValueError(f"unknown field or incorrect type: {key}")
                if isinstance(value, list) and not all(isinstance(v, str) and v for v in value):
                    raise ValueError(f"expected font names in {key}")
                if not value and key != "browserPath":
                    raise ValueError(f"empty field: {key}")
                settings[key] = value
        except (OSError, ValueError) as error:
            raise SystemExit(f"{local}: {error}") from error
    for key in ("binDir", "browserPath", "pandoc", "xelatex"):
        value = settings[key]
        if value and (key in ("binDir", "browserPath") or "/" in value):
            settings[key] = os.path.abspath(local.absolute().parent / Path(value).expanduser())
    # A new MacTeX installation can precede the next login shell's PATH refresh.
    if sys.platform == "darwin" and settings["xelatex"] == "xelatex" and not shutil.which("xelatex"):
        mactex = Path("/Library/TeX/texbin/xelatex")
        if mactex.is_file():
            settings["xelatex"] = str(mactex)
    return settings


if __name__ == "__main__":
    settings = load_settings()
    print(settings[sys.argv[1]] if len(sys.argv) > 1 else json.dumps(settings))
