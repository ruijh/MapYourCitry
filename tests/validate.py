"""Validate local navigation, media and the static city dataset without network access."""
import json
import os
from html.parser import HTMLParser
from collections import Counter
from pathlib import Path
from urllib.parse import unquote, urlsplit

root = Path(__file__).absolute().parents[1]
media = Counter()
spots = {}
files = set()
links = []


def check(base, link):
    parsed = urlsplit(link)
    if parsed.scheme in ("http", "https") and parsed.netloc:
        return
    assert not parsed.netloc and not parsed.scheme, (base, link)
    assert not parsed.path.startswith("/"), (base, link)
    target = Path(unquote(parsed.path))
    dest = Path(os.path.abspath(base.parent / target)) if parsed.path else base
    assert dest.is_relative_to(root) and dest.is_file(), (base, link)
    files.add(dest)
    if parsed.fragment and not parsed.path:
        assert f'id="{parsed.fragment}"' in base.read_text("utf-8"), (base, link)
    elif parsed.fragment and dest.parent.name == 'cities':
        links.append((dest.stem, parsed.fragment))


class Links(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path = path

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in ("href", "src") and value:
                check(self.path, value)


for path in root.rglob("*.html"):
    Links(path).feed(path.read_text("utf-8"))

for city in sorted((root / "cities").glob("*.html")):
    raw = (root / "data" / (city.stem + ".js")).read_text("utf-8")
    obj = json.loads(raw.strip().removeprefix("window.cityGuide = ").removesuffix(";"))
    keys = {str(s["id"]) for s in obj["spots"]}
    assert len(keys) == len(obj["spots"])
    spots[city.stem] = keys
    assert {m["id"] for m in obj["maps"]} == {"A", "B", "C"}
    for m in obj["maps"]:
        check(city, m["image"])
    for s in obj["spots"]:
        assert s["map"] in ("A", "B", "C") and s["description"].strip() and s["name"]
        assert 0 <= s["x"] <= 1 and 0 <= s["y"] <= 1
        for id_, distance in s.get("near", []):
            assert str(id_) in keys and distance
        for attr in ("image", "thumb"):
            if s.get(attr):
                check(city, s[attr])
        if not s.get("image"):
            assert s["external"]["url"].startswith("https://travel.qunar.com/")
            media["linked"] += 1
        else:
            media["local"] += 1
    for name, route in obj.get("paths", []):
        assert name and all(str(item) in keys for item in route)

assert len(spots) == 50 and sum(media.values()) == 1236, media
invalid = [(city, id_) for city, id_ in links if id_ not in spots[city]]
assert not invalid, invalid[:10]
print(f"OK: {len(spots)} cities, {len(links)} deep links, {dict(media)}")
