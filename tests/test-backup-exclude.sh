#!/usr/bin/env bash
# What Home Assistant leaves out of a backup of this app (backup_exclude in
# config.yaml, p09), judged the way the Supervisor does it: every pattern
# against the full path with PurePath.match, which matches from the right; a
# folder that matches is skipped with all it holds (supervisor/apps/app.py,
# _is_excluded_by_filter; securetar, _atomic_contents_add).
set -euo pipefail

repo_root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
python=$(command -v python3 || command -v python)

"$python" -I - "$repo_root/claude-workbench/config.yaml" << 'PY'
import re
import sys
from pathlib import PurePosixPath

text = open(sys.argv[1], encoding="utf-8").read()
block = re.search(r"^backup_exclude:\n((?:  .*\n|\s*#.*\n)+)", text, re.M)
if not block:
    sys.exit("FAIL (backup exclude): config.yaml has no backup_exclude list")
patterns = re.findall(r'^  - "([^"]+)"', block.group(1), re.M)


def left_out(data, relative):
    path = PurePosixPath(data)
    for part in PurePosixPath(relative).parts:
        path = path / part
        if any(path.match(pattern) for pattern in patterns):
            return True
    return False


GONE = [
    "npm/bin/claude",
    "npm/lib/node_modules/@anthropic-ai/claude-code/package.json",
    ".local/share/claude/versions/2.1.300",
    "home/.local/share/claude/versions/2.1.300",
    ".cache/pip/http/x",
    "home/.claude/cache/changelog.md",
]
KEPT = [
    "options.json",
    "home/.claude/.credentials.json",
    "home/.claude.json",
    "home/.claude/CLAUDE.md",
    "home/.claude/settings.json",
    "home/.claude/history.jsonl",
    "home/.claude/projects/-config/x.jsonl",
    "home/.claude/skills/a/SKILL.md",
    "home/.claude/plugins/installed_plugins.json",
    "home/.claude/plugins/cache/a/b/plugin.json",
    "home/.local/bin/claude",
    "home/.tmux.conf.local",
    ".config/gh/hosts.yml",
    ".config/claude/x",
    ".local/state/x",
    "packages/bin/ha",
    "packages/lib/libx.so",
    "packages/python/venv/pyvenv.cfg",
    "images/pasted-1.png",
    "migration/state",
]
# Installed from this repository, locally, and any other repository address.
OURS = ["0e003122_claude_workbench", "local_claude_workbench", "a0d7b954_claude_workbench"]
OTHERS = ["789f524e_claude_terminal_pro", "6ef0b4d0_claude_terminal_pro"]

wrong = []
for slug in OURS:
    data = f"/data/addons/data/{slug}"
    wrong += [f"{slug}: {p} would still be in the backup" for p in GONE if not left_out(data, p)]
    wrong += [f"{slug}: {p} would be missing from the backup" for p in KEPT if left_out(data, p)]
for slug in OTHERS:
    data = f"/data/addons/data/{slug}"
    wrong += [f"{slug}: {p} is not ours to leave out" for p in GONE + KEPT if left_out(data, p)]
if wrong:
    sys.exit("FAIL (backup exclude): " + "\n  ".join(wrong))
PY

echo "Backup exclude suite passed"
