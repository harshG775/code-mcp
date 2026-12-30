# Remote Harness

Lets web AI apps such as Claude, ChatGPT and Gemini work in a folder on your own computer. The AI app runs the loop; this server gives it tools for files, search, git and commands, with your permission.

## Architecture

```mermaid
flowchart LR
    ai["<b>AI app</b><br/>Claude, OpenCode"]
    gui["<b>Web app</b><br/>apps/web"]

    subgraph server["apps/server"]
        mcp["/mcp: tools"]
        api["/api: typed API"]
    end

    core["<b>packages/core</b><br/>tools and permissions"]

    ai -- MCP --> mcp
    gui -- HTTP --> api
    server --> core
```

Under `pnpm dev` both run in one Vite process: the web app reloads in the browser, and a change to the server applies to the next request without a restart. Either way, the browser gets only the web app's own files, and reaches the workspace through `/api`.

| Folder            | Holds                                                                   |
| ----------------- | ----------------------------------------------------------------------- |
| `apps/server`     | The Hono server: `/mcp`, the API for the web app, and the built web app |
| `apps/web`        | The web app: React, Vite and TanStack Router                            |
| `packages/core`   | The MCP tools, permissions, settings, tool call records and `purge`     |
| `packages/db`     | The database, its tables and migrations                                 |
| `packages/tunnel` | The public address: one file per tunnel provider                        |

So far the web app only shows the workspace and permission mode. There is no login yet, so the server answers this computer only, and web AI apps cannot reach it.

## Getting started

```bash
pnpm install
pnpm dev                # the web app and the server on http://127.0.0.1:3000
pnpm dev --mode plan    # the same, starting in a permission mode
```

```bash
pnpm build
pnpm start      # the server and the built web app on http://127.0.0.1:3000
pnpm start C:/path/to/project --mode plan
pnpm start tunnel   # also a public address, see Tunnel
```

The AI works in one folder, the workspace. Name it when starting the built server, or leave it out to use the folder you start from. `pnpm dev` always uses this project. To change the port, set `PORT` for the built server, or use `pnpm dev --port <n>`.

`vp test` runs the tests, and `vp check` formats, lints and type checks.

## Tunnel

`pnpm start tunnel` also opens a public address, through OpenTunnel unless you choose otherwise, and prints two links:

- `MCP:` the address to add to your AI app, which then asks you to sign in.
- `Login:` opens the dashboard.

Both ask for the access code, which is part of the `Login:` link. It is new on every start, unless you set `LOGIN_CODE` (at least 16 characters). Whoever has the code can connect an app, and through it work in your folder as your permission mode allows. Changing the address means connecting your apps again.

Apps that cannot use Client ID Metadata Documents need `OAUTH_ALLOW_DCR=1`. This lets anyone register a client, though they still need your code to get a token.

To use your own domain, set `tunnel` in `remote-harness.json` (see [Permissions](#permissions)):

```json
{ "tunnel": "cloudflare", "serverUrl": "https://mcp.example.com" }
```

- `opentunnel` needs no setup: opentunnel.xyz assigns the address, and TLS ends on your computer. It keeps its key in `~/.local/share/opentunnel/remote-harness/`.
- `cloudflare` is for your own domain, and Cloudflare decrypts the traffic on its servers. `cloudflared` is downloaded on first use if it isn't installed. Create a tunnel in the Cloudflare dashboard, route your hostname to `http://127.0.0.1:3001`, and set the tunnel's token as `TUNNEL_TOKEN` when starting the server.

The tunnel leads to port 3001 (`PUBLIC_PORT`), which asks who is calling. Never point it at port 3000: that one has no login.

`pnpm start` and `pnpm dev` open no tunnel. A workspace folder called `tunnel` is started as `./tunnel`.

## Command line

After `pnpm build`, run `cli.ts` in this project by its path, from any folder. Nothing is installed.

```bash
/path/to/remote-harness/cli.ts                  # work in the current folder
/path/to/remote-harness/cli.ts ./project        # work in that folder
/path/to/remote-harness/cli.ts ./project --mode plan
/path/to/remote-harness/cli.ts purge            # see below
/path/to/remote-harness/cli.ts --help
```

That form works in Git Bash, macOS and Linux. In PowerShell or cmd, put `node` in front. It runs what `pnpm build` last made, so build again after changing the code.

## Files and folders

What the server creates, where `~` is your home folder (`C:\Users\<you>` on Windows) and `<temp>` is the system's temporary folder (`%TEMP%` on Windows):

```text
~/.config/remote-harness/
    remote-harness.json          your settings (see Permissions)
    service.json                 the server's secret, keep it private

~/.local/share/remote-harness/
    remote-harness.db            database
    log/                         empty for now
    tmp/                         files being written, before they are swapped into place
    projects/<folder>-<hash>/    one for each workspace
        snapshots/               undo copies for restore_file (up to 200, or 500 MB)
        tasks/                   a record of each running command
        tool-calls.jsonl         a record of every tool call, one line each

<temp>/remote-harness-output/    command output too long for one reply (files over a day old go when the next is saved)
<temp>/remote-harness-<random>/  database migrations, removed once they have run
```

- `XDG_CONFIG_HOME` and `XDG_DATA_HOME`, if set, replace `~/.config` and `~/.local/share`.
- The server keeps nothing of its own in the workspace. Files appear there when the AI writes or moves one, or a command makes one.
- If the workspace is on another drive than your home folder, a file being written has a short-lived `.<name>.<id>.tmp` beside it.

Each line of `tool-calls.jsonl` has the time, tool, arguments, how permission was settled, whether it worked, and how long it took. It is written when the call ends. File contents and command output are left out, but commands are kept as typed, secrets in them included. Nothing deletes old lines.

To free space, delete old undo copies and tool call records, in every workspace:

```bash
cli.ts purge          # show what is kept, deleting nothing
cli.ts purge 30       # delete what is older than 30 days
cli.ts purge '*'      # delete all of it
```

Keep the quotes around `*`. Settings, the database and records of running commands stay. Deleted undo copies cannot be restored. `cli.ts` stands for its full path; `pnpm start purge` does the same. A workspace folder called `purge` is started as `./purge`.

## Permissions

Your settings are in `remote-harness.json`, created on first run:

```json
{
    "permissions": {
        "defaultMode": "manual",
        "allow": ["Bash(git status)", "Bash(git log *)"]
    },
    "trustedFolders": ["C:/path/to/project"],
    "projects": {
        "C:/path/to/project": {
            "permissions": { "defaultMode": "acceptEdits", "allow": ["Bash(pnpm test)"] }
        }
    }
}
```

| `defaultMode`       | File changes | Commands |
| ------------------- | ------------ | -------- |
| `manual` (default)  | ask          | ask      |
| `acceptEdits`       | run          | ask      |
| `plan`              | refused      | refused  |
| `bypassPermissions` | run          | run      |

- Reading and searching inside the workspace never ask. The file tools cannot leave it.
- A folder that is not trusted is read-only. The server asks about it when it starts.
- `permissions` applies in every trusted folder. An entry under `projects` (a full path) adds rules for that folder and the folders inside it: its `defaultMode` replaces the global one, and its `allow` adds to it. If several entries match, only the closest counts. An entry does not trust the folder.
- `allow` lists commands that run without asking: exact, or ending in ` *` for any arguments. A command that chains or redirects (`;`, `&&`, `|`, `>`, `$(...)`) only matches a rule that spells it out.
- You answer questions in the server's terminal, under both `pnpm start` and `pnpm dev`.
- `--mode <mode>` picks the mode for one run, and `m` + Enter goes round `manual`, `acceptEdits` and `plan` while the server runs. Both override `defaultMode` until the server stops.
- Under `pnpm dev` the workspace is this server's own code, so a change the AI makes there applies to the running server, permission checks included.
- This is approval, not a sandbox: a command that runs has your full access, including to these settings.
