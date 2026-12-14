"""queue.json の先頭の記事を1本だけ data.json に移す。

使い方: python3 tools/publish_next.py naze-sekaishi 2026-12-15
        python3 tools/publish_next.py eigo-phrase 2026-12-15
queue が空なら何もせず終了コード 1 を返す。
公開後、tools/build_static.js でページごとのHTMLとサイトマップも作り直す（node が必要）。
"""
import json, re, subprocess, sys
from pathlib import Path

site, date = sys.argv[1], sys.argv[2]
if site not in ("naze-sekaishi", "eigo-phrase") or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
    sys.exit("usage: publish_next.py naze-sekaishi|eigo-phrase YYYY-MM-DD")
root = Path(__file__).resolve().parent.parent / site
qp, dp = root / "queue.json", root / "data.json"
q, d = json.loads(qp.read_text()), json.loads(dp.read_text())
if not q["items"]:
    print("queue is empty"); sys.exit(1)
item = q["items"].pop(0)
if site == "naze-sekaishi":
    have = {e["id"] for e in d["events"]}
    for e in item["events"]:
        if e["id"] in have:
            sys.exit(f"duplicate event id {e['id']}")
    art = dict(item["article"], date=date)
    if any(a["id"] == art["id"] for a in d["articles"]):
        sys.exit(f"duplicate article id {art['id']}")
    d["events"] += item["events"]; d["links"] += item["links"]; d["articles"].append(art)
    title = art["q"]
else:
    page = dict(item, date=date)
    if any(p["id"] == page["id"] for p in d["pages"]):
        sys.exit(f"duplicate page id {page['id']}")
    d["pages"].append(page)
    title = page["q"]
dp.write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n")
qp.write_text(json.dumps(q, ensure_ascii=False, indent=1) + "\n")
print(f"published: {title} ({len(q['items'])} left)")
build = Path(__file__).resolve().parent / "build_static.js"
r = subprocess.run(["node", str(build), site])
if r.returncode != 0:
    sys.exit("build_static.js failed: run it before pushing")
