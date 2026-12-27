Welcome to your new TanStack Start app!

# Architecture

```mermaid
flowchart LR
    ai["<b>AI app</b><br/>Claude, OpenCode"]
    gui["<b>Your GUI</b><br/>Watch and approve"]

    subgraph server["Your server"]
        mcp["/mcp: tools"]
        api["/api: control"]
    end

    ai -- MCP --> mcp
    gui <-- "HTTP + events" --> api

    classDef client fill:#1a1a1a,stroke:#555,color:#eee
    classDef route fill:#3c3489,stroke:#afa9ec,color:#cecbf6
    class ai,gui client
    class mcp,api route
    style server fill:#085041,stroke:#5dcaa5,color:#9fe1cb
```

This is the planned design. Today `/mcp` has file, search, git and shell tools (no login yet); `/api`, the GUI and events are not built yet.

# Getting Started

To run this application:

```bash
pnpm install
pnpm dev
```

# Building For Production

To build this application for production:

```bash
pnpm build
```

The AI works in one folder, the workspace. Name it when starting the built server, or leave it out to use the folder you start from. `pnpm dev` always uses this project.

```bash
pnpm start C:/path/to/project --mode plan
```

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
- Under `pnpm dev` the workspace is this server's own code, so a change the AI makes there reloads at once, permission checks included.
- This is approval, not a sandbox: a command that runs has your full access, including to these settings.

## Styling

This project uses [Tailwind CSS](https://tailwindcss.com/) for styling.

### Removing Tailwind CSS

If you prefer not to use Tailwind CSS:

1. Remove the demo pages in `src/routes/demo/`
2. Replace the Tailwind import in `src/styles.css` with your own styles
3. Remove `tailwindcss()` from the plugins array in `vite.config.ts`
4. Remove `@tailwindcss/vite` and `tailwindcss` from `package.json`

## Deploy with Nitro

This project uses Nitro as a generic server adapter, so it can run on any Node-compatible host.

```bash
npm run build
node .output/server/index.mjs
```

The build output is a self-contained Node server. To deploy, push the `.output/` directory to your host (Render, Fly.io, your own VPS, etc.) and run the server command above.

For host-specific presets (Vercel, Netlify, Cloudflare, AWS Lambda, etc.) and tuning, see https://v3.nitro.build/deploy.

## Routing

This project uses [TanStack Router](https://tanstack.com/router) with file-based routing. Routes are managed as files in `src/routes`.

### Adding A Route

To add a new route to your application just add a new file in the `./src/routes` directory.

TanStack will automatically generate the content of the route file for you.

Now that you have two routes you can use a `Link` component to navigate between them.

### Adding Links

To use SPA (Single Page Application) navigation you will need to import the `Link` component from `@tanstack/react-router`.

```tsx
import { Link } from "@tanstack/react-router";
```

Then anywhere in your JSX you can use it like so:

```tsx
<Link to="/about">About</Link>
```

This will create a link that will navigate to the `/about` route.

More information on the `Link` component can be found in the [Link documentation](https://tanstack.com/router/v1/docs/framework/react/api/router/linkComponent).

### Using A Layout

In the File Based Routing setup the layout is located in `src/routes/__root.tsx`. Anything you add to the root route will appear in all the routes. The route content will appear in the JSX where you render `{children}` in the `shellComponent`.

Here is an example layout that includes a header:

```tsx
import { HeadContent, Scripts, createRootRoute } from "@tanstack/react-router";

export const Route = createRootRoute({
    head: () => ({
        meta: [
            { charSet: "utf-8" },
            { name: "viewport", content: "width=device-width, initial-scale=1" },
            { title: "My App" },
        ],
    }),
    shellComponent: ({ children }) => (
        <html lang="en">
            <head>
                <HeadContent />
            </head>
            <body>
                <header>
                    <nav>
                        <Link to="/">Home</Link>
                        <Link to="/about">About</Link>
                    </nav>
                </header>
                {children}
                <Scripts />
            </body>
        </html>
    ),
});
```

More information on layouts can be found in the [Layouts documentation](https://tanstack.com/router/latest/docs/framework/react/guide/routing-concepts#layouts).

## Server Functions

TanStack Start provides server functions that allow you to write server-side code that seamlessly integrates with your client components.

```tsx
import { createServerFn } from "@tanstack/react-start";

const getServerTime = createServerFn({
    method: "GET",
}).handler(async () => {
    return new Date().toISOString();
});

// Use in a component
function MyComponent() {
    const [time, setTime] = useState("");

    useEffect(() => {
        getServerTime().then(setTime);
    }, []);

    return <div>Server time: {time}</div>;
}
```

## API Routes

You can create API routes by using the `server` property in your route definitions:

```tsx
import { createFileRoute } from "@tanstack/react-router";
import { json } from "@tanstack/react-start";

export const Route = createFileRoute("/api/hello")({
    server: {
        handlers: {
            GET: () => json({ message: "Hello, World!" }),
        },
    },
});
```

## Data Fetching

There are multiple ways to fetch data in your application. You can use TanStack Query to fetch data from a server. But you can also use the `loader` functionality built into TanStack Router to load the data for a route before it's rendered.

For example:

```tsx
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/people")({
    loader: async () => {
        const response = await fetch("https://swapi.dev/api/people");
        return response.json();
    },
    component: PeopleComponent,
});

function PeopleComponent() {
    const data = Route.useLoaderData();
    return (
        <ul>
            {data.results.map((person) => (
                <li key={person.name}>{person.name}</li>
            ))}
        </ul>
    );
}
```

Loaders simplify your data fetching logic dramatically. Check out more information in the [Loader documentation](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading#loader-parameters).

# Learn More

You can learn more about all of the offerings from TanStack in the [TanStack documentation](https://tanstack.com).

For TanStack Start specific documentation, visit [TanStack Start](https://tanstack.com/start).
