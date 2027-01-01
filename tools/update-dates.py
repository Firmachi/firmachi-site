#!/usr/bin/env python3
"""Приводит "dateModified" в разметке страниц к дате их последней правки.

Зачем. Дата в JSON-LD проставлялась вручную и отставала на месяцы: 1 января
2027 расходились 48 страниц из 49. Свежесть — один из немногих подтверждённых
факторов цитирования в ИИ-ответах, и отставшая дата работает против страницы.
ИИ-ответ Brave по запросу "production service company Kazakhstan" 1 января
дословно приписал к карточке студии "(updated Nov 2026)", хотя страницу
правили 28 декабря.

Как считается дата. Берётся git-история файла, сверху вниз, и ищется первый
коммит, который менял содержимое. Коммиты, где у файла поменялись только
ключи кэша (?v=20261206) или сама строка dateModified, пропускаются: они
ничего не говорят читателю страницы и поднимать из-за них дату нечестно.

Что меняется. Только ключ "dateModified" у узла WebPage в JSON-LD, и только
если он там уже есть. Узлы Article внутри subjectOf — это чужие публикации,
их даты скрипт не трогает. Страницы, где есть несохранённые правки,
пропускаются: их настоящая дата ещё не наступила.

    python3 tools/update-dates.py          # показать расхождения, ничего не менять
    python3 tools/update-dates.py --write  # проставить даты

Код возврата 1 в режиме проверки означает, что расхождения есть. Это нужно,
чтобы скрипт можно было повесить в pre-push.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

LD_BLOCK = re.compile(
    r'(<script type="application/ld\+json">\n)(.*?)(\n</script>)', re.S
)
CACHE_KEY = re.compile(r"\?v=\d{8}[a-z]?")
DATE_MODIFIED = re.compile(r'"dateModified":\s*"[\d-]+"')


def git(*args: str) -> str:
    out = subprocess.run(
        ["git", *args], capture_output=True, text=True, check=True
    )
    return out.stdout


def tracked_pages() -> list[Path]:
    return [Path(p) for p in git("ls-files", "*.html").split()]


def dirty_files() -> set[str]:
    """Файлы с несохранёнными правками — и в индексе, и в рабочем дереве."""
    lines = git("status", "--porcelain", "--", "*.html").splitlines()
    return {line[3:].strip().strip('"') for line in lines if line[:2] != "??"}


def normalize(line: str) -> str:
    """Убирает из строки диффа всё, что не является содержанием страницы."""
    line = CACHE_KEY.sub("?v=X", line)
    line = DATE_MODIFIED.sub('"dateModified": "X"', line)
    return line.strip()


def is_trivial(diff: str) -> bool:
    """True, если коммит не менял в файле ничего, кроме дат и ключей кэша."""
    added, removed = [], []
    for line in diff.splitlines():
        if line.startswith("+++") or line.startswith("---"):
            continue
        if line.startswith("+"):
            added.append(normalize(line[1:]))
        elif line.startswith("-"):
            removed.append(normalize(line[1:]))
    if not added and not removed:
        return True
    return sorted(added) == sorted(removed)


def last_content_date(path: Path) -> str | None:
    """Дата последнего коммита, который менял содержимое файла."""
    log = git(
        "log", "--follow", "--format=%H %ad", "--date=short", "--", str(path)
    ).splitlines()
    oldest = None
    for entry in log:
        sha, date = entry.split(" ", 1)
        oldest = date.strip()
        diff = git(
            "show", sha, "--format=", "--unified=0", "--", str(path)
        )
        if not is_trivial(diff):
            return date.strip()
    # У файла вся история — правки дат и ключей кэша. Тогда честная дата —
    # та, когда он появился.
    return oldest


def webpage_nodes(graph: list) -> list[dict]:
    out = []
    for node in graph:
        types = node.get("@type")
        types = types if isinstance(types, list) else [types]
        if "WebPage" in types:
            out.append(node)
    return out


def page_date(text: str) -> tuple[str | None, str | None]:
    """Текущая dateModified узла WebPage и причина, если прочитать не вышло."""
    block = LD_BLOCK.search(text)
    if not block:
        return None, "нет блока JSON-LD"
    try:
        data = json.loads(block.group(2))
    except json.JSONDecodeError as exc:
        return None, f"JSON-LD не разбирается: {exc}"
    nodes = webpage_nodes(data.get("@graph", []))
    if not nodes:
        return None, "нет узла WebPage"
    if "dateModified" not in nodes[0]:
        return None, "у WebPage нет dateModified"
    return nodes[0]["dateModified"], None


def rewrite(text: str, new_date: str) -> tuple[str | None, str | None]:
    """Возвращает (причина отказа, новый текст файла)."""
    block = LD_BLOCK.search(text)
    data = json.loads(block.group(2))

    # Защита от переформатирования: меняем блок только там, где повторная
    # сборка даёт ровно тот же текст, что лежит в файле.
    if json.dumps(data, indent=2, ensure_ascii=False) != block.group(2):
        return "разметка свёрнута иначе, правка вручную", None

    for node in webpage_nodes(data["@graph"]):
        if "dateModified" in node:
            node["dateModified"] = new_date
    rebuilt = json.dumps(data, indent=2, ensure_ascii=False)
    return None, text[: block.start(2)] + rebuilt + text[block.end(2) :]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--write", action="store_true", help="проставить даты, а не только показать"
    )
    args = parser.parse_args()

    root = Path(git("rev-parse", "--show-toplevel").strip())
    dirty = dirty_files()

    stale: list[tuple[Path, str, str]] = []
    skipped: list[tuple[Path, str]] = []

    for path in tracked_pages():
        full = root / path
        text = full.read_text(encoding="utf-8")
        current, problem = page_date(text)
        if problem:
            skipped.append((path, problem))
            continue
        if str(path) in dirty:
            skipped.append((path, "есть несохранённые правки"))
            continue
        actual = last_content_date(path)
        if actual and actual != current:
            stale.append((path, current, actual))

    for path, reason in skipped:
        print(f"пропущено  {path} — {reason}")

    if not stale:
        print(f"\nВсе даты на месте: проверено {len(tracked_pages())} страниц.")
        return 0

    for path, current, actual in stale:
        print(f"{'правлю' if args.write else 'отстаёт'}   {path}: {current} → {actual}")
        if not args.write:
            continue
        full = root / path
        text = full.read_text(encoding="utf-8")
        problem, new_text = rewrite(text, actual)
        if problem:
            print(f"           не тронул — {problem}")
            continue
        full.write_text(new_text, encoding="utf-8")

    print(f"\nСтраниц с расхождением: {len(stale)}.")
    if not args.write:
        print("Чтобы проставить: python3 tools/update-dates.py --write")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
