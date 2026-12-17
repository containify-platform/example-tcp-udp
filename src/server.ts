import { createSocket } from "node:dgram";
import { createServer } from "node:net";
import { esc, html, page, send, serve } from "./http.ts";

// One app, three endpoints:
//
// - tcp (TCP 7000): greets you with your own address, then echoes each line back reversed.
// - udp (UDP 7000): answers each datagram with your address.
// - http (HTTP 3000): this page, with the commands to try.
//
// TCP and UDP connections arrive from the client's real IPv4 address, so the
// app sees who's connecting, for bans, rate limits and logs. Each connection
// is logged: see the app's Logs tab.

const PORT = Number(process.env.L4_PORT ?? 7000);
const where = process.env.CONTAINIFY_REPLICA
	? `repl-${process.env.CONTAINIFY_REPLICA} in ${process.env.CONTAINIFY_LOCATION}`
	: "this machine";

/** "::ffff:203.0.113.7" as "203.0.113.7": a socket on :: sees IPv4 peers as mapped addresses. */
const plain = (address: string | undefined) => (address ?? "?").replace(/^::ffff:/, "");
const peer = (address: string | undefined, port: number | undefined) => {
	const a = plain(address);
	return a.includes(":") ? `[${a}]:${port}` : `${a}:${port}`;
};

// TCP. Listening on :: takes IPv4 connections too.
createServer((socket) => {
	const you = peer(socket.remoteAddress, socket.remotePort);
	console.log(`tcp  connect     ${you}`);
	socket.setEncoding("utf8");
	socket.setTimeout(5 * 60_000, () => socket.end("Closing: 5 minutes without a line.\n"));
	socket.write(`Hello ${you}. You're connected to ${where} over TCP.\nType a line and it comes back reversed.\n`);
	let buffer = "";
	socket.on("data", (chunk: string) => {
		buffer += chunk;
		if (buffer.length > 64 * 1024) return socket.destroy();
		let nl: number;
		while ((nl = buffer.indexOf("\n")) >= 0) {
			const line = buffer.slice(0, nl).replace(/\r$/, "");
			buffer = buffer.slice(nl + 1);
			socket.write(`${[...line].reverse().join("")}\n`);
		}
	});
	socket.on("close", () => console.log(`tcp  disconnect  ${you}`));
	socket.on("error", () => {});
}).listen(PORT, process.env.HOST ?? "::", () => console.log(`tcp  listening on ${PORT}`));

// UDP. A udp6 socket on :: takes IPv4 datagrams too, unless it's IPv6-only.
const udp = createSocket({ type: "udp6", ipv6Only: false });
udp.on("message", (msg, rinfo) => {
	const you = peer(rinfo.address, rinfo.port);
	console.log(`udp  ${String(msg.length).padStart(4)} bytes  ${you}`);
	udp.send(`Hello ${you}. Got your ${msg.length} bytes over UDP, on ${where}.\n`, rinfo.port, rinfo.address);
});
udp.bind(PORT, process.env.HOST ?? "::", () => console.log(`udp  listening on ${PORT}`));

// Containify sets these for each public TCP or UDP endpoint: the address
// clients connect to, which differs from the port the app listens on.
const host = process.env.CONTAINIFY_ENDPOINT_TCP_PUBLIC_HOST ?? process.env.CONTAINIFY_ENDPOINT_TCP_PUBLIC_IP ?? "localhost";
const tcpPort = process.env.CONTAINIFY_ENDPOINT_TCP_PUBLIC_PORT ?? String(PORT);
const udpHost = process.env.CONTAINIFY_ENDPOINT_UDP_PUBLIC_HOST ?? process.env.CONTAINIFY_ENDPOINT_UDP_PUBLIC_IP ?? host;
const udpPort = process.env.CONTAINIFY_ENDPOINT_UDP_PUBLIC_PORT ?? String(PORT);

serve(
	(req, res, url) => {
		if (url.pathname === "/health") return send(res, 200, "ok");
		if (url.pathname !== "/") return send(res, 404, "Not found");
		const forwarded = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim();
		html(
			res,
			200,
			page(
				"TCP and UDP example",
				`<h1>TCP and UDP endpoints</h1>
<p class="muted">Besides this page, the app listens on port ${PORT} for TCP and UDP. Containify forwards a public port to it, and connections arrive from your real address${forwarded ? `, which the web ingress saw as <code>${esc(forwarded)}</code>` : ""}.</p>

<h2>TCP</h2>
<pre>nc ${esc(host)} ${esc(tcpPort)}</pre>
<p class="muted">It greets you with your address as the app saw it, then echoes each line you type, reversed.</p>

<h2>UDP</h2>
<pre>echo hello | nc -u -w1 ${esc(udpHost)} ${esc(udpPort)}</pre>
<p class="muted">Each datagram gets an answer with your address and port.</p>

<h2>Things to try</h2>
<ul>
<li>Open the app's <b>Logs</b>: every TCP connection and UDP datagram, with the client's address.</li>
<li>The public ports are on each endpoint's card on the <b>Networking</b> tab. The app reads them from <code>CONTAINIFY_ENDPOINT_TCP_PUBLIC_PORT</code> and <code>CONTAINIFY_ENDPOINT_UDP_PUBLIC_PORT</code> to show the commands above.</li>
<li>Make an endpoint private on its card: it loses its public port, and only your other apps can reach it.</li>
</ul>`,
			),
		);
	},
	{ port: 3000, onStop: async () => udp.close() },
);
