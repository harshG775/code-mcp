---
name: edit-files
description: Change files in the workspace safely and undo mistakes. Use before editing, creating, moving or deleting files.
---

# Edit files

1. Find the place with `grep` or `glob`, then read the file with `read_file`.
2. To change part of a file, use `edit_file`. `old_string` must match exactly, including indentation, without the
   line numbers `read_file` adds. If it occurs more than once, add surrounding lines.
3. Use `write_file` for new files, or to replace a whole file after reading all of it.
4. Use `move_file` to rename and `delete_file` to delete. Both refuse cases that `mv` and `rm` would not.
5. If a call says the file changed since it was read, read it again and redo the edit against the new content.

## Undo

`restore_file` takes back a change made by `write_file`, `edit_file` or `delete_file`. Changes made through `bash`
have no snapshot, so change files with the file tools.

## Refused files

Secrets, git internals, agent settings, shell start-up files and editor task files are refused on purpose. Say which
file needs the change and let the user make it. Do not write it through `bash`.
