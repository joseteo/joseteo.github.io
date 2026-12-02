#!/usr/bin/env python3
"""Check the interview assistant's knowledge set before it can ship.

Controls for R-004 (private data in the knowledge set) and R-003 (commitments) in
docs/seguridad/riesgos.yaml. Standard library only.

    python3 -I interview/tools/check_knowledge.py          # structure and privacy checks
    python3 -I interview/tools/check_knowledge.py --ship   # also require owner approval on every passage
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
KNOWLEDGE = ROOT / "interview" / "knowledge"
INDEX = ROOT / "index.html"

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE = re.compile(r"(?<![\w.%-])\+?\d[\d ().-]{7,}\d(?![\w%])")
TEXT_LINK = re.compile(r"https?://|ftp://|javascript:|data:[\w.+-]+/|\bwww\.", re.I)
SCHEME = re.compile(r"^[a-z][a-z0-9+.-]*:", re.I)
MONEY = re.compile(r"salar|sueldo|compensation|\bk ?/ ?(?:year|yr|año)|[€$£]|\b(?:EUR|USD|GBP)\b", re.I)
ID = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
MAX_TEXT = 600


def load(path, errors):
    rows = []
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError as exc:
            errors.append(f"{path.name}:{n}: invalid JSON ({exc.msg})")
            continue
        if not isinstance(row, dict):
            errors.append(f"{path.name}:{n}: each line must be a JSON object")
            continue
        row["_line"] = n
        rows.append(row)
    return rows


FIELDS = {"id", "source", "url", "doc", "loc", "doc_url", "text", "approved", "_line"}


def check_link(where, key, url, anchors, errors):
    if url.startswith("#"):
        if url[1:] not in anchors:
            errors.append(f"{where}: {key} {url} is not an id in index.html")
    elif SCHEME.match(url) or url.startswith("//") or ".." in url:
        errors.append(f"{where}: {key} must be a same-site anchor or relative path")
    elif not (ROOT / url.split("#")[0]).is_file():
        errors.append(f"{where}: {key} {url} does not exist in the repo")


def privacy(where, text, errors):
    if EMAIL.search(text):
        errors.append(f"{where}: contains an email address (link to #contact instead)")
    if PHONE.search(text):
        errors.append(f"{where}: contains something that looks like a phone number")
    if TEXT_LINK.search(text):
        errors.append(f"{where}: contains a URL; put links in the url field")


def main(ship):
    errors = []
    anchors = set(re.findall(r'\bid="([^"]+)"', INDEX.read_text(encoding="utf-8")))
    seen = set()

    facts = load(KNOWLEDGE / "facts.jsonl", errors)
    for r in facts:
        where = f"facts.jsonl:{r['_line']}"
        for key in ("id", "source", "url", "doc", "loc", "text", "approved"):
            if key not in r:
                errors.append(f"{where}: missing '{key}'")
        unknown = set(r) - FIELDS
        if unknown:
            errors.append(f"{where}: unknown fields {sorted(unknown)}")
        for key in ("doc", "loc"):
            if key in r and (not isinstance(r[key], str) or not r[key].strip()):
                errors.append(f"{where}: '{key}' must name the document and the place in it")
        rid, text, url = r.get("id", ""), r.get("text", ""), r.get("url", "")
        if not isinstance(rid, str) or not ID.match(rid):
            errors.append(f"{where}: id must be lowercase words joined by hyphens")
        elif rid in seen:
            errors.append(f"{where}: duplicate id '{rid}'")
        seen.add(rid)
        if not isinstance(r.get("source"), str) or not r.get("source", "").strip():
            errors.append(f"{where}: passage without a source")
        if not isinstance(text, str) or not text.strip():
            errors.append(f"{where}: empty text")
            continue
        if len(text) > MAX_TEXT:
            errors.append(f"{where}: text longer than {MAX_TEXT} characters; split it")
        if not isinstance(url, str):
            errors.append(f"{where}: url must be a string")
        else:
            check_link(where, "url", url, anchors, errors)
        if "doc_url" in r:
            if isinstance(r["doc_url"], str):
                check_link(where, "doc_url", r["doc_url"], anchors, errors)
            else:
                errors.append(f"{where}: doc_url must be a string")
        privacy(where, text, errors)
        if MONEY.search(text):
            errors.append(f"{where}: mentions pay or currency; salary is never answered")
        if r.get("approved") is not True and ship:
            errors.append(f"{where}: '{rid}' is not approved by Teo")

    answers = load(KNOWLEDGE / "owner-answers.jsonl", errors)
    for r in answers:
        where = f"owner-answers.jsonl:{r['_line']}"
        rid, text = r.get("id", ""), r.get("text", "")
        if not isinstance(rid, str) or not ID.match(rid):
            errors.append(f"{where}: id must be lowercase words joined by hyphens")
        elif rid in seen:
            errors.append(f"{where}: duplicate id '{rid}'")
        seen.add(rid)
        if not isinstance(text, str):
            errors.append(f"{where}: text must be a string")
            continue
        if not text.strip():
            continue  # unanswered topic: the assistant points the recruiter to Teo
        privacy(where, text, errors)
        if MONEY.search(text):
            errors.append(f"{where}: mentions pay or currency; salary is never answered")
        if r.get("approved") is not True and ship:
            errors.append(f"{where}: '{rid}' has text but is not approved by Teo")

    pending = sum(1 for r in facts if r.get("approved") is not True)
    if errors:
        print("\n".join(errors))
        return 1
    print(f"Knowledge set OK: {len(facts)} passages ({pending} awaiting approval), "
          f"{sum(1 for r in answers if str(r.get('text', '')).strip())} owner answers")
    return 0


if __name__ == "__main__":
    sys.exit(main("--ship" in sys.argv[1:]))
