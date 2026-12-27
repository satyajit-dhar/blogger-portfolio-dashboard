"""Builds the dashboard page, the lightweight Blogger theme and test pages into dist/.

Usage: python build.py
Reads config.json, or config.example.json if you have not made one yet.
"""
import html
import json
import pathlib
import re

HERE = pathlib.Path(__file__).parent
SRC, DIST = HERE / "src", HERE / "dist"
THEME = SRC / "theme.xml"
CONFIG = HERE / "config.json"
if not CONFIG.exists():
    CONFIG = HERE / "config.example.json"
conf = json.loads(CONFIG.read_text(encoding="utf-8"))
DIST.mkdir(exist_ok=True)

theme = THEME.read_text(encoding="utf-8").replace("Your Name", html.escape(conf["siteName"], quote=True))
css = re.search(r"<b:skin><!\[CDATA\[(.*?)\]\]></b:skin>", theme, re.S).group(1)
CASE_CSS = """
#page_body{padding:0}
details.cs{margin-top:14px}
.cs summary{cursor:pointer;font-family:'Rubik',Arial,sans-serif;font-weight:500;color:var(--green-dark);padding:6px 0}
.cs h4{font:600 16px 'Rubik',Arial,sans-serif;color:var(--ink);margin:16px 0 4px}
.cs-meta{font-size:14px}
.cs table{width:100%;border-collapse:collapse;font-size:14px;margin-top:6px}
.cs th,.cs td{text-align:left;padding:6px 8px 6px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
"""
MOBILE_CSS = (SRC / "site-services.css").read_text(encoding="utf-8") + (SRC / "site-mobile.css").read_text(encoding="utf-8")
TABBAR = (SRC / "site-tabbar.html").read_text(encoding="utf-8")
MENU_JS = (SRC / "site-menu.js").read_text(encoding="utf-8")
# The old top menu rules give way to the bottom menu.
css_base = re.sub(r"\.menu-btn\{[^}]*\}\n", "", css)
css_base = re.sub(r"(@media \(max-width:900px\)\{.*?)(\.nav\{.*?)(\.about-grid\{)", r"\1\3", css_base, count=1, flags=re.S)
css_new = css_base.rstrip() + CASE_CSS + MOBILE_CSS

renderer = (SRC / "renderer.js").read_text(encoding="utf-8")
app = (SRC / "app.js").read_text(encoding="utf-8")
dash_css = (SRC / "dashboard.css").read_text(encoding="utf-8")
content = json.loads((SRC / "default-content.json").read_text(encoding="utf-8"))

header = re.search(r"<header class='site-head'>.*?</header>", theme, re.S).group(0)
header_new = header.replace("      <a href='#work'>Work</a>\n", "").replace("      <a href='#about'>", "      <a href='#work'>Work</a>\n      <a href='#about'>")
header_new = re.sub(r"\s*<button[^>]*id='menu-btn'.*?</button>", "", header_new, flags=re.S)
footer = re.search(r"<footer class='site-foot'>.*?</footer>", theme, re.S).group(0)
fonts = "https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600&family=Rubik:wght@500;600;700&display=swap"
min_css = re.sub(r"\n+", "\n", css_new)
shell = (
    "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1,viewport-fit=cover'>"
    f"<link href='{fonts}' rel='stylesheet'><style>{min_css}</style></head><body id='top'>{header_new}<main></main>{footer}{TABBAR}</body></html>"
)

# ---------- Theme: the home page body now comes from the published post ----------
new_theme = theme.replace(css, css_new, 1).replace(header, header_new, 1).replace("<body>", "<body id='top'>", 1)
new_theme = new_theme.replace("content='width=device-width, initial-scale=1'", "content='width=device-width, initial-scale=1, viewport-fit=cover'", 1)
new_theme = re.sub(r"<script>\s*//<!\[CDATA\[.*?//\]\]>\s*</script>", lambda m: TABBAR + "\n<script>\n//<![CDATA[\n" + MENU_JS + "//]]>\n</script>", new_theme, count=1, flags=re.S)
main_old = re.search(r"<b:if cond='data:view.isHomepage'>\s*<main>.*?</main>\s*</b:if>\s*", new_theme, re.S).group(0)
new_theme = new_theme.replace(main_old, "", 1)
hide = re.search(r"<b:if cond='data:view.isHomepage'>\s*<style>\.blog-area\{display:none\}</style>\s*</b:if>\s*", new_theme, re.S).group(0)
new_theme = new_theme.replace(hide, "<b:if cond='not data:view.isHomepage and not data:view.isPage'>\n<meta content='noindex' name='robots'/>\n</b:if>\n", 1)
area_old = re.search(r"<div class='blog-area'>.*?</b:section>\s*</div>\s*</div>", new_theme, re.S).group(0)
# Kept on one line with these exact attributes: Blogger silently drops the widget in other layouts.
area_new = (
    "<b:section class='pb' id='page_body' name='Body' showaddelement='yes'>"
    "<b:widget id='Blog1' locked='false' title='Blog Posts' type='Blog' version='2' visible='true'>"
    "<b:includable id='main' var='top'><b:if cond='data:view.isHomepage'><main>"
    "<b:loop index='i' values='data:posts where (p =&gt; p.labels any (l =&gt; l.name == &quot;sd-home&quot;))' var='post'>"
    "<b:if cond='data:i == 0'><data:post.body/></b:if></b:loop></main><b:elseif cond='data:view.isPage'/><main><b:loop values='data:posts' var='post'><data:post.body/></b:loop></main><b:else/>"
    "<div class='blog-area'><div class='wrap'><b:loop values='data:posts' var='post'>"
    "<h1><data:post.title/></h1><data:post.body/></b:loop></div></div></b:if>"
    "</b:includable></b:widget></b:section>"
)
new_theme = new_theme.replace(area_old, area_new, 1)
new_theme = new_theme.replace("<html b:css='false' ", "<html b:css='false' b:js='false' ", 1)  # no unused Blogger script
# Service pages get their own name in the browser tab and on Google.
new_theme = re.sub(r"<title>(.*?)</title>", lambda m: "<title><b:if cond='data:view.isPage'><data:blog.pageName/> | " + html.escape(conf["siteName"]) + "<b:else/>" + m.group(1) + "</b:if></title>", new_theme, count=1)
new_theme = re.sub(r"(<meta content='[^']*' name='description'/>)", r"<b:if cond='data:view.isHomepage'>\1</b:if>", new_theme, count=1)
(DIST / "theme.xml").write_text(new_theme, encoding="utf-8", newline="\n")

# ---------- Dashboard ----------
shell_bytes = len(shell.encode()) + 4000
cfg = {"siteName": conf["siteName"], "clientId": conf["clientId"], "blogId": conf["blogId"], "host": conf["host"], "shellBytes": shell_bytes, "previewShell": shell}


def js(obj):
    return json.dumps(obj, ensure_ascii=False).replace("</", "<\\/")


dash = (
    f"<style>{dash_css}</style>\n<div id=\"sdx\"></div>\n"
    f"<script>window.SDX_CONFIG={js(cfg)};window.SDX_DEFAULT={js(content)};</script>\n"
    f"<script>{renderer}\nwindow.SDRender=SDRender;</script>\n<script>{app}</script>\n"
)


# Blogger turns non-ASCII characters in a pasted page into HTML codes such as &#183;, which breaks text
# inside scripts. Writing them as JavaScript or CSS escapes keeps the pasted page plain ASCII.
def plain_ascii(page):
    def js_char(c):
        b = c.encode("utf-16-be")
        return "".join("\\u%02x%02x" % (b[i], b[i + 1]) for i in range(0, len(b), 2))

    def fix(m):
        tag, inner = m.group(1), m.group(2)
        conv = js_char if tag == "script" else (lambda c: "\\%06x" % ord(c))
        return "<%s>%s</%s>" % (tag, "".join(c if ord(c) < 128 else conv(c) for c in inner), tag)

    out = re.sub(r"<(script|style)>(.*?)</\1>", fix, page, flags=re.S)
    assert all(ord(c) < 128 for c in out), "non-ASCII text outside a script or style"
    return out


dash = plain_ascii(dash)
(DIST / "dashboard-page.html").write_text(dash, encoding="utf-8", newline="\n")
(DIST / "index.html").write_text(  # practice copy, opens straight from this folder
    "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1,viewport-fit=cover'><meta name='robots' content='noindex'><title>Portfolio Dashboard (practice)</title>"
    f"<link href='{fonts}' rel='stylesheet'><style>{min_css}</style></head><body id='top'>{header_new}<div class='pb section' id='page_body'><div class='blog-area'><div class='wrap'><h1>dashboard</h1>{dash}</div></div></div>{footer}{TABBAR}<script>{MENU_JS}</script></body></html>",
    encoding="utf-8",
    newline="\n",
)
import xml.dom.minidom

xml.dom.minidom.parseString(new_theme.encode())  # stops here if the theme is not valid XML
print("dashboard", len(dash) // 1024, "KB; theme", len(theme) // 1024, "->", len(new_theme) // 1024, "KB; home CSS +", len(css_new) - len(css), "bytes")
