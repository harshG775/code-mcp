# code-mcp — plan to get closer to Claude Code

**Goal:** make a web AI (Claude web, Gemini web, etc.) connected to `code-mcp` perform as close as possible to Claude Code with the same model.

**Why there is a gap:** the model is the same, the harness is not. A web AI only brings the model and its tool loop. Claude Code's edge comes from everything around the tools: project context loaded up front, a strong system prompt, a sane task lifecycle, auto-approved safe commands, and checkpoints. We cannot change Claude web's system prompt, so we improve those four things on our side.

**Already good:** 8 tools (`read_file`, `write_file`, `edit_file`, `glob`, `grep`, `bash`, `bash_output`, `kill_task`), path jail with symlink checks, read-before-edit with mtime freshness, CRLF-safe edits, output spill files, ReDoS guard, OAuth access tiers, bash approval queue, audit log.

---

## Order of work

| Phase | What | Why it matters | Effort |
|---|---|---|---|
| 1 | Context + guidance (instructions, tool descriptions, `get_project_context`) | Stops the model wasting calls discovering the repo; biggest quality jump | S |
| 2 | Bash task lifecycle | Long tests/builds survive web-client timeouts instead of being killed | M |
| 3 | Bash permission rules | Removes one dashboard click per command | M |
| 4 | Safety + output budget (snapshots, atomic writes, read cap, delete/move/list, todo) | Makes write access safe and stops context blow-ups | M |
| 5 | MCP protocol upgrade: `createMcpHandler` + Skills over MCP | Spec-compliant HTTP, ships playbooks and repo skills to Claude web | M |
| 6 | Git/search polish | Fewer approval clicks, better search on larger repos | S–M |
| 7 | Tests + before/after eval | Proves the changes actually helped | L |

Do 1–3 first. They close most of the quality and speed gap. Phases 4–6 are follow-ups.

---

## Phase 1 — Make the model know the repo and how to work in it

**Where:** `src/routes/mcp/index.tsx`, `src/packages/workspace/*-tools.ts`

1. **Dynamic `instructions`** (computed per request, since we already build a server per request):
   - active workspace name and path, platform
   - git branch + short status
   - contents of `CLAUDE.md` / `AGENTS.md` at the workspace root (capped, e.g. 8–16 KB)
   - top-level directory entries
   - working rules: read before edit, prefer `edit_file` over `write_file`, use `glob`/`grep` not shell `find`/`grep`, batch independent calls, use `run_in_background` for slow commands, workspace can switch mid-conversation.
2. **Richer tool descriptions** for all 8 tools: when to use vs alternatives, limits (glob cap 100, grep 2 MB/file + 20 s, 30k inline bash output), what failure looks like. Descriptions are the fallback when a client ignores `instructions`.
3. **New read tools:**
   - `get_project_context` — returns the same info as `instructions` on demand; the model also uses it to notice a workspace switch.
   - `list_dir` — `read_file` refuses folders and glob stops at 100.

**Done when:** a fresh chat asks "what is this project?" and answers without a discovery spree of 5+ tool calls.

## Phase 2 — Long-running commands survive web timeouts

**Where:** `src/packages/workspace/shell-tools.ts`

1. Register **every** bash run in `tasks` (foreground too), not only `run_in_background`.
2. On timeout **move to background**, don't kill: return head/tail + task id. Killing a 120 s build loses all work.
3. Honour client abort (`ctx.mcpReq.signal`) after start: stop or detach, but keep the task visible and killable.
4. Emit `notifications/progress` (throttled ~1/s: elapsed, last output line) when the client sends a `progressToken`.
5. Move `tasks` to `globalThis` so dev reload doesn't orphan processes; kill children on shutdown; add `list_tasks`.

**Done when:** a 5-minute test run started from Claude web either finishes or is still running in the background and can be polled with `bash_output`.

## Phase 3 — Cut approval friction

**Where:** `approvals.ts`, `protected-paths.ts`, approval UI, `shell-tools.ts`

1. Read `permissions.allow / ask / deny` from `.claude/settings.json` and `.claude/settings.local.json` in the workspace and apply them to bash (`Bash(npm run *)` prefix rules).
2. Auto-allow read-only commands (`git status`, `git diff`, `ls`, …) like Claude Code does.
3. Add "Always allow `git status *`" (prefix) to the approval card; store per-workspace allow/deny lists in SQLite.
4. Replace the one-key env blocklist (`BETTER_AUTH_SECRET`) with an allowlist or strip all app secrets.

**Done when:** reading git state and running the project's usual test command needs zero approval clicks, while unknown/dangerous commands still ask.

## Phase 4 — Safety and output budget

1. **Atomic writes:** temp file in same folder + rename for `write_file` / `edit_file` (a crash mid-write currently truncates).
2. **Snapshots / undo:** save old content before each write/edit/delete; add `restore_file` and a diff + Restore button in the Observability feed.
3. **Cap `read_file` output** at ~60–100k chars with "call again with offset=N"; fix UTF-16 text being rejected as binary.
4. **New tools:** `delete_file`, `move_file` (protected-path check + snapshot first), `todo_write` (plan visible to the model and dashboard).
5. **Protected paths:** add `.claude/settings*.json`, `.claude/commands/`, `.mcp.json`; block reading `*.pem`, `.git-credentials`, `.aws/credentials` inside the workspace.

**Done when:** every model edit can be undone from the dashboard, and a single `read_file` can't blow the context window.

## Phase 5 — MCP protocol upgrade and Skills over MCP

**Where:** `src/routes/mcp/index.tsx` + a new `src/packages/workspace/skills.ts`

1. **Migrate the route** from `server.connect(transport)` to `createMcpHandler(factory, { legacy: "stateless" })`. Installed SDK 2.6.0 already has it. This gives:
   - `server/discover` + MCP revision `2026-07-28` (required for skills; the current `connect()` path refuses it)
   - correct GET/DELETE 405 in stateless mode
2. **Serve skills** (SEP-2640: `skills/list`, `skills/get`, `resources/read`):
   - built-in `code-mcp-workflow` skill — the full usage playbook, loaded only when relevant
   - user's `<workspace>/.claude/skills/*` served automatically, so Claude web gets the repo's own workflows
   - use `ext/skills` (`loadSkills` / `SkillsExtension` + `SkillSource` for per-workspace catalogs)
   - keep tools working for clients that don't support skills (Gemini web) and for Claude web chats on Auto model, where skills don't load
3. Optional later: MCP resources (`workspace://context`, git diff) and prompts from `.claude/commands/*`.

**Done when:** `claude mcp add` shows Protocol 2026-07-28 and the skill list, and a web chat can load `code-mcp-workflow`.

## Phase 6 — Git and search polish

- Add read-only `git_status` / `git_diff` tools (no approval).
- `grep`: `type` filter, `multiline`, `offset`, larger file cap, partial-results path on timeout.
- `glob`: raise the 100 cap or add paging; document limits in the description.
- Add `git_commit` if useful.

## Phase 7 — Tests and evaluation

1. Add `vp test` files for the things that must never break: path jail, read-before-edit, CRLF edit, protected paths, approval cancel, timeout → background.
2. Run 15–25 fixed tasks (locate/explain, single-file fix, multi-file feature, build-test-fix loop, refactor) against a test repo **before and after** phases 1–4.
3. Track: tests pass, wall-clock, tool calls, approval waits, "continue" nudges. The before/after delta is the proof.

---

## Not building (low value for a web-AI client)

Subagents (`Agent`/`Workflow`), LSP, notebook editing, web fetch/search (the web AI already has them), Monitor, REPL, cron, plan-mode tools, worktrees until needed.

## Known limits

- Claude web can't be made to behave exactly like Claude Code's system prompt; `instructions` and tool descriptions are our only levers there.
- Skills over MCP is in beta: Claude web shows them on supported models/plans (not usually Auto), other clients ignore them, and connector skill lists can take hours to refresh.
- Claude web controls its own tool timeout and loop budget; we can only make our side robust to both.
