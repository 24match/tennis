"""Tennis release helper. Run from project root with Python 3.11+."""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.request import urlopen


def check(ok, message):
    if not ok:
        raise SystemExit(message)


def version(note=None):
    paths = list(map(Path, ["main.go", "frontend/package.json",
                            "frontend/package-lock.json", "deploy/README.md"]))
    texts = [p.read_bytes().decode() for p in paths]
    old = json.loads(texts[1])["version"]
    lock = json.loads(texts[2])
    check(re.fullmatch(r"\d{4}\.\d\d\.\d\d\.[1-9]\d*", old)
          and lock["version"] == lock["packages"][""]["version"] == old, "Invalid versions")
    tags = [f'const appVersion = "v{old}"', f'"version": "{old}"',
            f'"version": "{old}"', f"| 应用版本 | \x60v{old}\x60"]
    heading = f"### 本次发布（v{old}）"
    check(texts[3].count(heading) == 1 and all(
        t.count(tag) == count for t, tag, count in zip(texts, tags, [1, 1, 2, 1])),
        "Version mismatch or layout changed")
    if note is None:
        return "v" + old
    check(note.strip() and len(note.splitlines()) == 1, "Need one-line release note")
    day, seq = old.rsplit(".", 1)
    today = datetime.date.today().strftime("%Y.%m.%d")
    check(today >= day, "Check local date")
    new = today + "." + str(int(seq) + 1 if today == day else 1)
    nl = "\r\n" if "\r\n" in texts[3] else "\n"
    texts[3] = texts[3].replace(heading, nl.join([
        f"### 本次发布（v{new}）", "", "- " + note.strip(), "", f"### 历史发布（v{old}）"]))
    for path, content, tag in zip(paths, texts, tags):
        path.write_bytes(content.replace(tag, tag.replace(old, new)).encode())
    return version()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def assets(html):
    names = set(re.findall(rb'(?:src|href)="(/assets/[\w.-]+\.(?:js|css))"', html))
    check(names and b'id="root"' in html, "Invalid index")
    return sorted(n.decode() for n in names)


root = Path("deploy/bin")
manifest = root / "release.json"


def build(v):
    run = subprocess.check_call
    run(["npm.cmd" if os.name == "nt" else "npm", "run", "build"], cwd="frontend")
    run(["go", "vet", "./..."])
    run(["go", "test", "-count=1", "./..."])
    dist = Path("web/dist")
    refs = assets((dist / "index.html").read_bytes())
    hashes = {n: sha((dist / n[1:]).read_bytes()) for n in refs}
    root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        for arch, machine in [("amd64", 62), ("arm64", 183)]:
            target = Path(tmp) / ("tennis-journal-linux-" + arch)
            run(["go", "build", "-trimpath", "-buildvcs=false", "-ldflags=-s -w",
                 "-o", str(target), "."],
                env={**os.environ, "GOOS": "linux", "GOARCH": arch, "CGO_ENABLED": "0"})
            data = target.read_bytes()
            check(data.startswith(b"\x7fELF\x02\x01") and
                  int.from_bytes(data[18:20], "little") == machine, "Wrong ELF")
        files = sorted(Path(tmp).iterdir())
        bins = {p.name: sha(p.read_bytes()) for p in files}
        for p in files:
            p.replace(root / p.name)
    result = json.dumps(dict(version=v, assets=hashes, binaries=bins), indent=2)
    manifest.write_text(result, encoding="utf8")
    print(result)


def verify(v, base):
    def get(path):
        with urlopen(base.rstrip("/") + path, timeout=10) as response:
            check(response.status == 200, path)
            return response.read()
    expected = json.loads(manifest.read_bytes())
    health = json.loads(get("/api/health"))
    check(health["status"] == "ok" and
          health["app_version"] == expected["version"] == v, "Health/version mismatch")
    refs = assets(get("/"))
    check(refs == sorted(expected["assets"]), "Wrong index")
    for name in refs:
        check(sha(get(name)) == expected["assets"][name], "Hash mismatch " + name)
    print(v, "health and frontend verified")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--bump", metavar="NOTE")
    action.add_argument("--build", action="store_true")
    action.add_argument("--verify", metavar="BASE_URL")
    args = parser.parse_args()
    current = version(args.bump)
    print(current, flush=True)
    if args.build:
        build(current)
    elif args.verify:
        verify(current, args.verify)
