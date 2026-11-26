import json
from pathlib import Path

root = Path(__file__).parent
files = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/studio.css": ("studio.css", "text/css; charset=utf-8"),
    "/studio.js": ("studio.js", "text/javascript; charset=utf-8"),
    "/jspdf.umd.min.js": ("jspdf.umd.min.js", "text/javascript; charset=utf-8"),
    "/jspdf-LICENSE.txt": ("jspdf-LICENSE.txt", "text/plain; charset=utf-8"),
}
assets = {route: dict(body=(root / "dist" / name).read_text(), type=kind)
          for route, (name, kind) in files.items()}
source = (root / "source-worker.mjs").read_text()
target = root / "dist" / "server" / "index.js"
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text(source.replace("import {assets} from './site-assets.mjs';",
                                 "const assets = " + json.dumps(assets) + ";"))
