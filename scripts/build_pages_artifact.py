#!/usr/bin/env python3
"""Assemble the public Pages output, including the pinned public discovery catalog.
No network, secrets, database, or member data needed.
"""
import hashlib, json, pathlib, shutil, sys, tarfile, tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
BUILD = ROOT / "pages-build"
MANIFEST = json.loads((BUILD / "manifest.json").read_text(encoding="utf-8"))
OUTPUT = ROOT / "dist"
def digest(data): return hashlib.sha256(data).hexdigest()
def safe_name(name):
    if not isinstance(name, str) or not name or "\\" in name: raise ValueError("invalid path")
    p=pathlib.PurePosixPath(name)
    if p.is_absolute() or ".." in p.parts or "." in p.parts or str(p)!=name: raise ValueError("invalid path")
    return p
def write_output(name, data):
    rel=safe_name(name)
    target=OUTPUT.joinpath(*rel.parts)
    target.parent.mkdir(parents=True,exist_ok=True)
    with target.open("xb") as f:f.write(data)
def main():
    if OUTPUT.exists() and any(OUTPUT.iterdir()): raise RuntimeError("dist is not empty; use a clean checkout")
    OUTPUT.mkdir(exist_ok=True)
    seen=set()
    with tempfile.TemporaryDirectory(prefix="diamond-pages-build-") as tmp:
        archive=pathlib.Path(tmp)/"catalog.tar.gz"; h=hashlib.sha256()
        with archive.open("xb") as f:
            for chunk in MANIFEST["chunks"]:
                name=chunk["name"]; safe_name(name)
                if "/" in name: raise RuntimeError("invalid chunk name")
                blob=(BUILD/"catalog"/name).read_bytes()
                if len(blob)!=chunk["size"] or digest(blob)!=chunk["sha256"]:raise RuntimeError("catalog chunk integrity failure")
                h.update(blob);f.write(blob)
        if h.hexdigest()!=MANIFEST["archiveSha256"]:raise RuntimeError("catalog archive integrity failure")
        with tarfile.open(archive,"r|gz") as tar:
            for item in tar:
                n=item.name;safe_name(n)
                if n in seen or n not in MANIFEST["catalog"] or not item.isfile() or not n.startswith(("assets/discovery-v2/","assets/discovery-v3/","assets/discovery-v4/")):raise RuntimeError("unexpected catalog entry")
                content=tar.extractfile(item).read()
                if digest(content)!=MANIFEST["catalog"][n]:raise RuntimeError("catalog entry integrity failure")
                write_output(n,content);seen.add(n)
        if seen!=set(MANIFEST["catalog"]):raise RuntimeError("catalog incomplete")
    tracked=set(MANIFEST["trackedStatic"])
    # New public assets under these explicit directories are included in later builds;
    # source tests/private data outside the public list are never copied.
    for public_dir in ["assets","icons"]:
        for asset in (ROOT/public_dir).rglob("*"):
            if not asset.is_file() or asset.is_symlink():continue
            name=asset.relative_to(ROOT).as_posix()
            if name.startswith(("assets/discovery-v2/","assets/discovery-v3/","assets/discovery-v4/")):raise RuntimeError("catalog path overlaps repository assets")
            if any(part.startswith(".") for part in path_parts(name)):continue
            if asset.suffix.lower() in {".html",".css",".js",".mjs",".json",".svg",".png",".gif",".webp",".jpg",".jpeg",".ico",".mp3",".wav",".mp4",".webm",".woff",".woff2",".txt",".gz"}:tracked.add(name)
    for n in sorted(tracked):
        rel=safe_name(n);src=ROOT.joinpath(*rel.parts)
        if n in seen or not src.is_file() or src.is_symlink() or ROOT not in src.resolve().parents:raise RuntimeError("missing or unsafe public file: "+n)
        write_output(n,src.read_bytes());seen.add(n)
    if not set(MANIFEST["trackedStatic"]).issubset(seen):raise RuntimeError("public files missing")
    # These are Pages routing directives, not public assets.
    write_output("_headers",(ROOT/"_headers").read_bytes())
    write_output("googleaa5b7beea7108e44.html",(ROOT/"googleaa5b7beea7108e44.html").read_bytes())
    write_output("_routes.json",(BUILD/"routes.json").read_bytes())
    if (ROOT/"_redirects").is_file():write_output("_redirects",(ROOT/"_redirects").read_bytes())
    print(f"DIAMOND Pages build: {len(seen)} verified public paths, including {len(MANIFEST['catalog'])} pinned discovery files")
def path_parts(name):return pathlib.PurePosixPath(name).parts
if __name__=="__main__": main()
