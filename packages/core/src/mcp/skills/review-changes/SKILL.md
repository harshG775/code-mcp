---
name: review-changes
description: Review uncommitted work and write a commit message. Use when asked to review changes, summarise them or commit.
---

# Review changes

1. `git_status` shows what changed, including new files.
2. `git_diff` with `ref` set to `HEAD` shows staged and unstaged changes together. New untracked files are not in a
   diff, so read them with `read_file`.
3. Look for bugs first, then leftover debugging code, secrets and files that should not be committed.
4. Report findings with the file and line. Say what you did not check.

## Commit message

- Match the style of recent commits (`git log --oneline -10`).
- The first line says what changed. Add a body only to explain why.
- Commit only when the user asks, and push only when the user asks.
