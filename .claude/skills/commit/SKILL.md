---
name: commit
description: Commit finished work on the local dev branch - checks, diff review, secret scan, message format. Never pushes.
argument-hint: [commit summary]
---

# commit

Summary: `$ARGUMENTS`. Commit when the owner asks. The owner pushes and opens PRs (`AGENTS.md`, section 1).

1. The branch must be `dev/<topic>`, never `main`.
2. Code or config changed: run `check-app` first. Only `*.md` or comments changed: skip it and say so.
3. Read the whole diff for bugs, accidental edits and secrets; run `git diff --check`.
4. Stage by path, never `git add -A`. Leave out `.DS_Store`, `.env`, keys, build output and changes you did not make.
   Check with `git diff --cached --stat`.
5. One logical change per commit. Subject: short, imperative, no type prefix ("Fix Tamil translation"). Body: a few `- ` bullets on what changes
   for the reader of the app.
6. Report the hash, subject, files, checks with results, and what stays uncommitted.
