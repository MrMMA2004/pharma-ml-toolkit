#!/usr/bin/env python3
"""R439 / REQ-15: verify the re-uploaded upload/Design System.svg against
the tracked extraction (canvasTokens.ts). Byte size + sha256 + every one
of the 48 claimed canvasCounts (fill+stroke) + the histogram set parity.
Never prints anything but hexes/counts/verdicts."""
import hashlib, json, re, sys
from pathlib import Path

SVG = Path("/home/z/my-project/upload/Design System.svg")
TS = Path("/home/z/my-project/pharma-ml-toolkit/frontend/src/services/design/canvasTokens.ts")
OUT = Path("/home/z/my-project/scratch/data/r439_svg_provenance.json")

data = SVG.read_text(encoding="utf-8", errors="replace")
raw = SVG.read_bytes()
sha = hashlib.sha256(raw).hexdigest()
size = len(raw)

src = TS.read_text(encoding="utf-8")
claims = re.findall(r'\{ name: "([^"]+)", hex: "(#[0-9A-Fa-f]{6})", canvasCount: (\d+) \}', src)

def painted(hexval: str) -> int:
    h = hexval[1:]
    n = len(re.findall(r'fill="#' + h + '"', data, re.IGNORECASE))
    n += len(re.findall(r'stroke="#' + h + '"', data, re.IGNORECASE))
    if hexval.upper() == "#FFFFFF":
        n += len(re.findall(r'fill="white"', data)) + len(re.findall(r'stroke="white"', data))
    return n

rows, bad = [], []
for name, hexval, count in claims:
    actual = painted(hexval)
    ok = actual == int(count)
    rows.append({"name": name, "hex": hexval, "claimed": int(count), "actual": actual, "ok": ok})
    if not ok:
        bad.append((name, hexval, int(count), actual))

# the histogram set parity: every hex painted on the canvas
found = set(m.upper() for m in re.findall(r'(?:fill|stroke)="#([0-9A-Fa-f]{6})"', data))
hist = set(m.upper() for m in re.findall(r'"(#[0-9A-Fa-f]{6})"', src[re.search(r'CANVAS_HISTOGRAM_HEXES', src).start():re.search(r'\];', src[re.search(r'CANVAS_HISTOGRAM_HEXES', src).start():].start() + re.search(r'CANVAS_HISTOGRAM_HEXES', src).start())].decode() if isinstance(src, bytes) else src[re.search(r'CANVAS_HISTOGRAM_HEXES', src).start():src.find("];", re.search(r'CANVAS_HISTOGRAM_HEXES', src).start())]))
hist = set(h[1:].upper() for h in re.findall(r'"(#[0-9A-Fa-f]{6})"', src[src.find("CANVAS_HISTOGRAM_HEXES"):src.find("];", src.find("CANVAS_HISTOGRAM_HEXES"))]))
set_parity = found == hist

size_ok = size == 19_899_234
verdict = size_ok and not bad and set_parity and len(claims) == 49
out = {"file": str(SVG), "bytes": size, "bytes_expected": 19_899_234, "bytes_ok": size_ok,
       "sha256": sha, "claims_checked": len(claims), "count_mismatches": bad,
       "histogram_hexes_painted": len(found), "histogram_set_parity": set_parity,
       "verdict": "PASS" if verdict else "FAIL"}
OUT.write_text(json.dumps(out, indent=2))
print(f"bytes: {size} (expected 19899234) -> {'OK' if size_ok else 'MISMATCH'}")
print(f"sha256: {sha}")
print(f"claims checked: {len(claims)} / 48; count mismatches: {len(bad)}")
for b in bad: print(f"  MISMATCH {b[0]} {b[1]}: claimed {b[2]}, actual {b[3]}")
print(f"hexes painted on canvas: {len(found)}; histogram set parity: {'OK' if set_parity else 'FAIL'}")
print("VERDICT:", out["verdict"])
