/** @jsxImportSource hono/jsx */
import { html, raw } from "hono/html";
import type { Child } from "hono/jsx";

const css = `
* { box-sizing: border-box; }
body { margin: 0; background: #0a0b0d; color: #e6e8eb; font: 16px/1.5 system-ui, sans-serif; }
h1 { font-size: 1.5rem; }
main { max-width: 24rem; margin: 0 auto; padding: 4rem 1rem; overflow-wrap: anywhere; }
label { display: block; margin-bottom: 1rem; }
input { width: 100%; margin-top: .25rem; padding: .6rem; border: 1px solid #25282d; border-radius: .5rem; background: #121418; color: inherit; font: inherit; }
button { margin-right: .5rem; padding: .55rem 1.2rem; border: 1px solid #25282d; border-radius: .75rem; background: #f8f9fa; color: #0a0b0d; font: inherit; cursor: pointer; }
button.secondary { background: none; color: #9aa1ab; }
[role=alert] { color: #f5c26b; }
`;

const helpers = `
function oauthQuery() {
    const params = new URLSearchParams(location.search)
    if (!params.has('sig')) return undefined
    const signed = new Set(['sig', 'ba_param', ...params.getAll('ba_param')])
    return new URLSearchParams([...params].filter(([key]) => signed.has(key))).toString()
}

async function send(path, body) {
    const message = document.querySelector('[role=alert]')
    message.textContent = ''
    const response = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, oauth_query: oauthQuery() }),
    })
    const data = await response.json().catch(() => ({}))
    const next = data.url || data.redirect_uri

    if (!response.ok) message.textContent = data.message || data.error_description || 'Something went wrong'
    else if (next) location.assign(next)
    else message.textContent = 'Signed in. You can close this page.'
}
`;

const page = (title: string, script: string, children: Child) =>
    html`<!doctype html>${(
            <html lang="en">
                <head>
                    <meta charset="utf-8" />
                    <meta name="viewport" content="width=device-width, initial-scale=1" />
                    <title>{title}</title>
                    <style>{raw(css)}</style>
                </head>
                <body>
                    <main>
                        <h1>{title}</h1>
                        {children}
                        <p role="alert"></p>
                    </main>
                    <script>{raw(helpers + script)}</script>
                </body>
            </html>
        )}`;

const signInScript = `
document.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault()
    send('/api/auth/sign-in/owner', Object.fromEntries(new FormData(event.target)))
})
`;

export const signInPage = (hasCode: boolean) =>
    page(
        "Connect an app",
        signInScript,
        <form method="post">
            {!hasCode && (
                <label>
                    Access code
                    <input type="password" name="code" autocomplete="current-password" required />
                </label>
            )}
            <button type="submit">Continue</button>
        </form>,
    );

const consentScript = `
document.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-accept]')
    if (button) send('/api/auth/oauth2/consent', { accept: button.dataset.accept === 'true' })
})
`;

type Request = { clientId: string; redirectUri: string; scopes: string[] };

export const consentPage = ({ clientId, redirectUri, scopes }: Request) =>
    page(
        "Allow access?",
        consentScript,
        <>
            <p>
                App: <strong>{clientId}</strong>
            </p>
            <p>
                It will send you back to: <strong>{redirectUri}</strong>
            </p>
            <p>It asks for: {scopes.join(", ")}</p>
            <p>Only allow this if you started connecting this app yourself.</p>
            <button type="button" data-accept="true">
                Allow
            </button>
            <button type="button" class="secondary" data-accept="false">
                Deny
            </button>
        </>,
    );
