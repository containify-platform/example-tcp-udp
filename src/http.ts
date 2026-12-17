import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

// A few helpers over node:http, so the example has no framework to learn.

export type Handler = (req: IncomingMessage, res: ServerResponse, url: URL) => unknown;

/** Escapes text for HTML. */
export const esc = (value: unknown) =>
	String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
	const json = typeof body !== "string";
	res.writeHead(status, { "content-type": json ? "application/json" : "text/plain; charset=utf-8", ...headers });
	res.end(json ? JSON.stringify(body) : body);
}

export function html(res: ServerResponse, status: number, body: string) {
	res.writeHead(status, { "content-type": "text/html; charset=utf-8" });
	res.end(body);
}

export function redirect(res: ServerResponse, to: string) {
	res.writeHead(303, { location: to });
	res.end();
}

/** A whole page: the example's title, its content, and a little CSS that follows the system theme. */
export function page(title: string, content: string): string {
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
	:root { color-scheme: light dark; --fg: #1c1c1e; --muted: #6b6b70; --bg: #fafaf9; --card: #fff; --line: #e4e4e7; --accent: #2563eb; --ok: #15803d; --bad: #b91c1c; }
	@media (prefers-color-scheme: dark) { :root { --fg: #ececee; --muted: #9a9aa2; --bg: #111113; --card: #1a1a1d; --line: #2c2c31; --accent: #60a5fa; --ok: #4ade80; --bad: #f87171; } }
	* { box-sizing: border-box; }
	body { margin: 0; font: 15px/1.55 system-ui, sans-serif; color: var(--fg); background: var(--bg); }
	main { max-width: 760px; margin: 0 auto; padding: 32px 16px 64px; }
	h1 { font-size: 22px; margin: 0 0 4px; }
	h2 { font-size: 16px; margin: 28px 0 8px; }
	p { margin: 8px 0; }
	.muted { color: var(--muted); }
	.ok { color: var(--ok); } .bad { color: var(--bad); }
	.card { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 14px 16px; margin: 12px 0; }
	code, pre { font: 13px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }
	pre { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 12px 14px; overflow-x: auto; }
	table { width: 100%; border-collapse: collapse; }
	th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
	th { font-weight: 600; color: var(--muted); font-size: 13px; }
	a { color: var(--accent); }
	button, input[type=text] { font: inherit; padding: 6px 12px; border-radius: 6px; border: 1px solid var(--line); background: var(--card); color: var(--fg); }
	button { cursor: pointer; } button:hover { border-color: var(--accent); }
	form { display: inline; }
	footer { margin-top: 40px; font-size: 13px; }
</style>
</head>
<body><main>
${content}
<footer class="muted">A <a href="https://containify.cloud/templates?category=examples">Containify example</a>.</footer>
</main></body>
</html>`;
}

export async function readBody(req: IncomingMessage): Promise<string> {
	let raw = "";
	for await (const chunk of req) {
		raw += chunk;
		if (raw.length > 100_000) throw new Error("body too large");
	}
	return raw;
}

/**
 * Serves `handler` on PORT, on HOST (Containify sets HOST=::, IPv6 and IPv4).
 * On SIGTERM, a deploy or a scale down, it stops taking connections, lets the
 * requests in flight finish, runs `onStop`, and exits.
 */
export function serve(handler: Handler, { port = 3000, onStop }: { port?: number; onStop?: () => Promise<unknown> } = {}) {
	const server = createServer(async (req, res) => {
		const url = new URL(req.url ?? "/", "http://localhost");
		try {
			await handler(req, res, url);
		} catch (err) {
			console.error(`${req.method} ${url.pathname} failed:`, err);
			if (!res.headersSent) send(res, 500, "Something went wrong. See the app's logs.");
			else res.end();
		}
	});
	const listenPort = Number(process.env.PORT ?? port);
	server.listen(listenPort, process.env.HOST ?? "::", () => console.log(`listening on port ${listenPort}`));
	process.once("SIGTERM", () => {
		console.log("SIGTERM: finishing requests in flight");
		server.close(async () => {
			await onStop?.();
			process.exit(0);
		});
		server.closeIdleConnections();
	});
	return server;
}
