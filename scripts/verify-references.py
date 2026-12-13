#!/usr/bin/env python3
"""Checks every entry of archive/references.json against the file it names.

  verify-references.py                 fetches each file from raw.githubusercontent.com at the named commit
  verify-references.py --clones DIR    reads each file from the clone DIR/<repository name>, at the named commit

An entry holds: one file of one Verifrax repository at one commit, with its SHA-256 and size.
The archive holds references, never copies. This script is how anyone can tell a reference still holds.
"""
import hashlib
import json
import subprocess
import sys
import urllib.request
from pathlib import Path

root = Path(__file__).resolve().parent.parent
doc = json.loads((root / "archive" / "references.json").read_text(encoding="utf-8"))
clones = Path(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[1] == "--clones" else None


def read(ref):
    if clones:
        clone = clones / ref["repository"].split("/")[1]
        shown = subprocess.run(["git", "-C", str(clone), "cat-file", "-p", f'{ref["commit"]}:{ref["path"]}'], capture_output=True)
        return shown.stdout if shown.returncode == 0 else None
    try:
        with urllib.request.urlopen(f'https://raw.githubusercontent.com/{ref["repository"]}/{ref["commit"]}/{ref["path"]}', timeout=30) as answer:
            return answer.read()
    except Exception:
        return None


failed = 0
for ref in doc["references"]:
    data = read(ref)
    holds = data is not None and hashlib.sha256(data).hexdigest() == ref["sha256"] and len(data) == ref["bytes"]
    print(("ok    " if holds else "FAIL  ") + ref["id"])
    failed += 0 if holds else 1
print(f'{len(doc["references"]) - failed} of {len(doc["references"])} references hold')
sys.exit(1 if failed else 0)
