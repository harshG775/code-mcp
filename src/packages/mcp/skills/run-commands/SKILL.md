---
name: run-commands
description: Run builds, tests, dev servers and other shell commands. Use before running anything slow or anything that does not end by itself.
---

# Run commands

- Every `bash` call starts a new shell in the workspace root. Chain with `&&` instead of relying on an earlier `cd`.
- Nothing can be typed into a command, so pass flags such as `--yes`.
- Check `package.json` or the project instructions for the right test and build commands before guessing.

## Slow commands

A command still running after `timeout` is not killed. It continues in the background and you get a task id. Wait for
it with `bash_output` and `wait_seconds`; do not start it again. Every command is stopped after 60 minutes.

## Commands that do not end

Start dev servers and watchers with `run_in_background`, not with `&`. Read their output with `bash_output`, and stop
them with `kill_task` once you no longer need them.

## Lost a task id

`list_tasks` shows what is running and what ended recently.

## Refused commands

If the machine refuses to run a command, for example because security software blocked it, stop and tell the user. Do
not reword it, split it or put it in a script to get past the block.
