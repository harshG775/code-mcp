# code-mcp

An MCP server that gives Claude on the web the same kind of tools Claude Code has (read, write, edit, search, run shell commands) inside a folder you choose on your own machine.

You run it locally, expose it through a tunnel, add it to Claude as a custom connector, and stay in control from a web dashboard: which folder Claude works in, what it may do, which commands it may run, and a live log of everything it did.

Built with TanStack Start, Better Auth (MCP OAuth), Drizzle with SQLite (libsql), Tailwind and shadcn/ui.

## What Claude can do

| Tool          | What it does                                                                |
| ------------- | --------------------------------------------------------------------------- |
| `read_file`   | Read a file (with line ranges). `.env` files are blocked.                   |
| `write_file`  | Create or overwrite a file. Requires reading an existing file first.        |
| `edit_file`   | Replace exact text in a file. Fails if the file changed since it was read.  |
| `glob`        | Find files by pattern. Respects `.gitignore`.                               |
| `grep`        | Search file contents with a regex. Respects `.gitignore`, has a time limit. |
| `bash`        | Run a shell command, in the foreground or as a background task.             |
| `bash_output` | Read new output from a background task.                                     |
| `kill_task`   | Stop a background task.                                                     |

All of them work only inside the **active workspace**. You can switch the active workspace at any time from the dashboard; Claude does not need to reconnect.

## Getting started

Requires Node.js and [Vite+](https://viteplus.dev) (`vp`).

```bash
pnpm install
cp .env.example .env      # then set BETTER_AUTH_SECRET (a long random string)
pnpm db:migrate
pnpm dev                  # http://localhost:3000
```

### Create the owner account

The first sign-up becomes the owner, and sign-up closes after that. While no owner exists, the server prints a **setup code** to its console. Enter it in the "Setup code" field on the sign-up form. To use a fixed code instead, set `OWNER_SETUP_TOKEN`.

### Connect Claude

Claude needs a public HTTPS URL, so run the dev server behind a Cloudflare quick tunnel:

```bash
pnpm dev:tunnel
```

It prints two URLs and starts the app with `SERVER_URL` set to the tunnel URL. Use the dashboard at `http://localhost:3000` as usual. The tunnel is only for the AI to reach `/mcp`. Then:

1. Open the dashboard at `http://localhost:3000` and add a workspace (a project folder).
2. Choose **Connect Claude** and copy the connector URL (it points at the tunnel).
3. In Claude, open Settings, then Connectors, and add a custom connector with that URL.
4. Claude opens the tunnel URL to authorize. Sign in there if asked, pick what Claude may do, then allow it.

Your dashboard session lives on `localhost`, so it survives restarts. A quick tunnel URL changes on every start, so the connector must be re-added and you sign in once more at the new tunnel URL during step 4. A named tunnel (see Production) has a stable URL and avoids both.

## The dashboard

- **Workspaces**: add project folders (a folder picker starts in your home folder), rename or delete them, and choose which one is active. The header menu switches the active workspace from any page.
- **Claude access**: see every connected app, change what it can do, see when it was last used, and revoke it. Also where you turn shell approval on or off.
- **Observability**: a live timeline of every tool call, across all projects or per project. It groups calls into bursts ("Ran 2 commands, read 1 file"), and you can search, filter by project, tool, status and time range, pause live updates, and expand or collapse everything. Press `/` to jump to search.
- **Approvals**: when Claude wants to run a command, a card appears on any page with a countdown (requests are denied automatically after 2 minutes). The bell in the header lists waiting commands and holds alert settings: a chime and desktop notifications. The tab title also shows how many are waiting.

### Access levels

Chosen when Claude is connected, and changeable later:

- **Read only**: read and search files.
- **Read and write**: also create and edit files.
- **Read, write and shell**: also run shell commands. You approve each command unless you turn that off.

Revoking an app cuts it off immediately and removes its tokens.

## Security model

This server runs commands and edits files on your computer, so it is built defensively. Read this before you expose it.

- **Single owner.** Sign-up is atomic and closes after the first account, gated by the setup code.
- **Folder jail.** Every path is resolved through the real filesystem path and must stay inside the active workspace. Symlinks that point outside are refused.
- **Protected files.** `.env` files cannot be read, and files that could make something run later without your approval, or that hold credentials, cannot be written: `.git/`, `.ssh/`, `.aws/`, `.gnupg/`, shell start-up files (`.bashrc`, `.zshrc`, `.profile` and similar), `.gitconfig`, `.npmrc`, `.netrc`, `.env` files, and `.vscode/tasks.json`, `launch.json` and `settings.json`.
- **Shell approval.** Commands wait for your approval by default. Hidden or control characters in a command are made visible on the card. If the app gives up waiting, the request is cancelled so a late click cannot run it.
- **Secrets.** The server's own secrets are removed from the environment passed to shell commands.
- **Regex safety.** `grep` runs in a worker with a time limit, so a pathological pattern cannot freeze the server.
- **Rate limiting** on authentication endpoints, keyed per client IP.
- **No content logging.** The activity log stores a short summary per call (tool, target, status, duration) and never file contents or command output. Entries older than 30 days are deleted.

Even so, treat the shell as full access to your user account: only connect apps you trust, and keep approval on for projects you do not fully control.

## Configuration

| Variable             | Required | Purpose                                                                                 |
| -------------------- | -------- | --------------------------------------------------------------------------------------- |
| `DB_FILE_NAME`       | yes      | libsql database, for example `file:local.db`                                            |
| `BETTER_AUTH_SECRET` | yes      | Secret used to sign sessions and tokens. Keep it private.                               |
| `SERVER_URL`         | no       | Public base URL AIs connect to (tunnel). `pnpm dev:tunnel` sets it for you.             |
| `PORT`               | no       | Port the server listens on (default 3000). Its localhost origin is trusted for sign-in. |
| `OWNER_SETUP_TOKEN`  | no       | Fixed owner setup code. Otherwise one is printed to the console.                        |

## Scripts

| Command            | What it does                                           |
| ------------------ | ------------------------------------------------------ |
| `pnpm dev`         | Start the dev server on port 3000                      |
| `pnpm dev:tunnel`  | Start a Cloudflare quick tunnel and the dev server     |
| `pnpm build`       | Production build (also regenerates `routeTree.gen.ts`) |
| `pnpm db:generate` | Generate a migration from schema changes               |
| `pnpm db:migrate`  | Apply migrations                                       |
| `pnpm db:studio`   | Open Drizzle Studio                                    |
| `vp check`         | Format, lint and type check                            |
| `vp test`          | Run tests                                              |

## Production

```bash
pnpm build
node .output/server/index.mjs
```

The build is a self-contained Node server. Put it behind HTTPS (a named Cloudflare tunnel, a reverse proxy, or your own host) and set `SERVER_URL` to the public URL. Unlike quick tunnels, a named tunnel or reverse proxy that does not buffer responses lets live updates use server-sent events.

## Project layout

```
src/
  routes/           File-based routes (dashboard, consent, /mcp, /api/events)
  components/       App shell, activity feed, approval card, dialogs, shadcn ui/
  packages/
    auth/           Better Auth setup, owner sign-up, setup code
    oauth/          Known-client handling for the MCP OAuth flow
    db/             Drizzle schema and client
    workspace/      Tools, path jail, approvals, access grants, audit log, live events
drizzle/            Migrations
scripts/            dev-tunnel.ts
```
