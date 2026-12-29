# Local preview of module data in the theme CSS, without HubSpot (Python 3 + jinja2).
# python render.py <theme dir> <out dir> <module>[:<data.json>] ...   then: node shot.js <out>/index.html <out>/shot 1440 390
# "menu": ["Services", {"label": "About", "children": ["Team"]}] in the header data shows the site's own menu items.
# "@file" in the data is a picture from ./assets (or PREVIEW_ASSETS). Fonts are not loaded: the browser fallback shows.
# Local HubL-ish preview (outside the theme). python render.py <theme dir> <out dir> module:path/to/data.json ...
import json, re, sys, os, datetime
from jinja2 import Environment, ChainableUndefined, nodes, FileSystemLoader
from jinja2.ext import Extension, do as _do

class Css(Extension):
    tags = {"scope_css", "require_css"}
    def parse(self, parser):
        tag = next(parser.stream).value
        body = parser.parse_statements(["name:end_" + tag], drop_needle=True)
        return nodes.CallBlock(self.call_method("_wrap", [nodes.Const(tag)]), [], [], body).set_lineno(1)
    def _wrap(self, tag, caller):
        return caller()

class Skip(Extension):  # {% form ... %} -> placeholder
    tags = {"form"}
    def parse(self, parser):
        next(parser.stream)
        while parser.stream.current.type != "block_end": next(parser.stream)
        return nodes.Output([nodes.Const("<div class='hs-form-placeholder'></div>")])

PENDING = []
def defaults(fields):
    out = {}
    for f in fields:
        n = f.get("name")
        if not n: continue
        if f.get("type") == "group" or "children" in f:
            g = defaults(f.get("children", []))
            if f.get("occurrence"):
                cnt = f["occurrence"].get("default", 0)
                d = f.get("default")
                out[n] = d if isinstance(d, list) else [dict(g) for _ in range(int(cnt or 0))]
            else:
                out[n] = g
                if isinstance(f.get("default"), dict): out[n].update(f["default"])
        else:
            out[n] = f.get("default")
            iv = (f.get("inherited_value") or {}).get("property_value_paths")
            if iv: PENDING.append((out, n, iv))
    return out

def lookup(root, path):
    cur = root
    for part in path.replace("theme.", "", 1).split("."):
        cur = cur.get(part) if isinstance(cur, dict) else None
        if cur is None: return None
    return cur

def resolve(theme):
    for _ in range(4):
        for holder, name, paths in PENDING:
            val = holder.get(name)
            val = dict(val) if isinstance(val, dict) else {}
            for prop, path in paths.items():
                if "." in prop:  # border sides: the inherited color wins, as on HubSpot
                    side, key = prop.split(".", 1)
                    got = lookup(theme, path)
                    if got is not None and isinstance(val.get(side), dict): val[side] = {**val[side], key: got}
                elif val.get(prop) in (None, ""):
                    got = lookup(theme, path)
                    if got is not None: val[prop] = got
            if name and ("color" in val or val): holder[name] = val
            if isinstance(holder.get(name), dict) and "color" in holder[name] and "opacity" not in holder[name]: holder[name]["opacity"] = 100

def merge(a, b):
    for k, v in (b or {}).items():
        if isinstance(v, dict) and isinstance(a.get(k), dict): merge(a[k], v)
        else: a[k] = v
    return a

def env(theme_dir):
    class HubEnv(Environment):
        def getattr(self, obj, attribute):
            if isinstance(obj, dict) and attribute in obj: return obj[attribute]
            return super().getattr(obj, attribute)
    global THEME_URL
    THEME_URL = "file:///" + os.path.abspath(theme_dir).replace("\\", "/") + "/"
    e = HubEnv(loader=FileSystemLoader(os.path.join(theme_dir, "css")), extensions=[_do, Css, Skip], undefined=ChainableUndefined, autoescape=False)
    e.filters["regex_replace"] = lambda s, p, r="": re.sub(p.replace("[[:space:]]", r"\s"), re.sub(r"\$(\d)", r"\\\1", r), str(s or ""))
    e.filters["format_datetime"] = lambda d, f="yyyy": str(datetime.date.today().year)
    e.filters["striptags"] = lambda s: re.sub(r"<[^>]*>", "", str(s or ""))
    e.filters["tojson"] = lambda s: json.dumps(s)
    e.filters["split"] = lambda s, sep=" ", n=-1: str(s or "").split(sep, n if n and n > 0 else -1)
    import html as _h
    e.filters["escape_html"] = lambda s: _h.escape(str(s or ""), quote=False)
    e.filters["escape_attr"] = lambda s: _h.escape(str(s or ""), quote=True)
    def _rgb(c):
        c = str(c or "").lstrip("#")
        if len(c) == 3: c = "".join(x * 2 for x in c)
        return ", ".join(str(int(c[i:i + 2], 16)) for i in (0, 2, 4)) if len(c) == 6 else "0, 0, 0"
    e.filters["convert_rgb"] = _rgb
    e.globals.update(
        get_asset_url=lambda p: "file:///" + os.path.abspath(os.path.join(theme_dir, re.sub(r"^(\.\./|\./)+", "", p) if os.path.exists(os.path.join(theme_dir, re.sub(r"^(\.\./|\./)+", "", p))) else os.path.join("css", p))).replace("\\", "/"),
        is_in_editor=False, local_dt=datetime.datetime.now(), menu=lambda *a, **k: {"children": menu_items(MENU)}, resize_image_url=lambda u, *a, **k: u,
        content={"language": "en"}, request={"path": "/"})
    return e

THEME_URL = ""
MENU = ["Menu item one", "Menu item two", "Menu item three"]
def menu_items(items):
    rows = [{"label": i} if isinstance(i, str) else i for i in items]
    return [{"label": r["label"], "url": "#", "link": "#", "children": menu_items(r.get("children", [])), "activeBranch": False, "activeNode": False} for r in rows]

def at_files(o):
    base = "file:///" + os.path.abspath(os.environ.get("PREVIEW_ASSETS") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets")).replace("\\", "/") + "/"
    if isinstance(o, str) and o.startswith("@"):
        return base + o[1:]
    if isinstance(o, str) and 'src="@' in o:
        return o.replace('src="@', 'src="' + base)
    if isinstance(o, list): return [at_files(x) for x in o]
    if isinstance(o, dict): return {k: at_files(v) for k, v in o.items()}
    return o

def main():
    theme_dir, out_dir, *mods = sys.argv[1:]
    os.makedirs(out_dir, exist_ok=True)
    tf = json.load(open(os.path.join(theme_dir, "fields.json"), encoding="utf8"))
    theme = defaults(tf)
    resolve(theme)
    e = env(theme_dir); e.globals["theme"] = theme
    css = e.from_string(open(os.path.join(theme_dir, "css", "main.css"), encoding="utf8").read()).render()
    body = ""
    for spec in mods:
        name, _, data = spec.partition(":")
        mdir = os.path.join(theme_dir, "modules", name + ".module")
        fields = json.load(open(os.path.join(mdir, "fields.json"), encoding="utf8"))
        mod = defaults(fields); resolve(theme)
        if data:
            values = at_files(json.load(open(data, encoding="utf8")))
            if isinstance(values.get("menu"), list): globals()["MENU"] = values.pop("menu")
            merge(mod, values)
        body += e.from_string(open(os.path.join(mdir, "module.html"), encoding="utf8").read()).render(module=mod, theme=theme)
    import re as _re
    for _f in ("swiper.min.js", "main.js"):
        open(os.path.join(out_dir, _f), "w", encoding="utf8").write(_re.sub(r"\{% *(end)?raw *%\}", "", open(os.path.join(theme_dir, "js", _f), encoding="utf8").read()))
    open(os.path.join(out_dir, "index.html"), "w", encoding="utf8").write(
        "<!DOCTYPE html><html><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><link rel=stylesheet href='" + THEME_URL + "css/swiper.min.css'><style>" + css + "</style></head><body>" + body + "<script src='swiper.min.js'></script><script src='main.js'></script></body></html>")
    print("wrote", os.path.join(out_dir, "index.html"), len(css), len(body))
main()
