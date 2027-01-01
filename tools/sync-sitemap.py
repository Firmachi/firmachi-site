#!/usr/bin/env python3
"""Сводит <lastmod> в sitemap.xml с настоящей датой правки страницы.

Источник правды — "dateModified" у узла WebPage в JSON-LD самой страницы.
Его проставляет tools/update-dates.py по git-истории, пропуская коммиты,
где менялись только ключи кэша. Sitemap эту работу не подхватывал, и
19 адресов из 49 стояли с 14 октября, хотя страницы правились в декабре.

    python3 sync-sitemap.py          # показать расхождения
    python3 sync-sitemap.py --write  # проставить
"""
import argparse, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://firmachi.kz/"

def page_file(loc: str, root: Path) -> Path | None:
    path = loc[len(BASE):] if loc.startswith(BASE) else loc
    path = path.strip("/")
    for cand in ([root / "index.html"] if not path else
                 [root / f"{path}.html", root / path / "index.html"]):
        if cand.is_file():
            return cand
    return None

def page_date(f: Path) -> str | None:
    """dateModified узла WebPage. Чужие Article в subjectOf не трогаем."""
    for blob in re.findall(
            r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', f.read_text(), re.S):
        try:
            data = json.loads(blob)
        except json.JSONDecodeError:
            continue
        stack = [data]
        while stack:
            node = stack.pop()
            if isinstance(node, dict):
                if node.get("@type") == "WebPage" and "dateModified" in node:
                    return str(node["dateModified"])[:10]
                stack.extend(v for v in node.values() if isinstance(v, (dict, list)))
            elif isinstance(node, list):
                stack.extend(node)
    return None

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--root", default=".")
    args = ap.parse_args()
    root = Path(args.root).resolve()
    sm = root / "sitemap.xml"
    text = sm.read_text()

    drift, missing, out = [], [], []
    pos = 0
    for m in re.finditer(r'<loc>(.*?)</loc>(\s*)<lastmod>(.*?)</lastmod>', text, re.S):
        loc, gap, old = m.group(1).strip(), m.group(2), m.group(3).strip()
        f = page_file(loc, root)
        new = page_date(f) if f else None
        if f is None:
            missing.append(f"{loc} — файла нет")
        elif new is None:
            missing.append(f"{loc} — нет dateModified в JSON-LD")
        elif new != old:
            drift.append((loc, old, new))
        if new and new != old:
            out.append(text[pos:m.start()] + f"<loc>{loc}</loc>{gap}<lastmod>{new}</lastmod>")
            pos = m.end()
    out.append(text[pos:])

    for loc, old, new in drift:
        print(f"  {old} -> {new}  {loc}")
    for line in missing:
        print(f"  пропущено  {line}")
    if not drift:
        print("Все даты в sitemap на месте.")
        return 0
    print(f"\nРасхождений: {len(drift)} из 49.")
    if args.write:
        sm.write_text("".join(out))
        print("Записано в sitemap.xml")
    return 0 if args.write else 1

sys.exit(main())
