# Example: TCP and UDP endpoints

[![Deploy on Containify](https://containify.cloud/deploy-button.svg)](https://containify.cloud/templates/example-tcp-udp)

One app with a TCP and a UDP endpoint that greet you with your own IP address, plus a web page with the commands to try. A [Containify](https://containify.cloud) example of [TCP and UDP endpoints](https://containify.cloud/docs/networking/endpoints).

- **TCP** on port 7000: greets you with your address and port as the app saw them, then echoes each line you type, reversed.
- **UDP** on port 7000: answers each datagram with your address.
- **HTTP** on port 3000: a page with the `nc` commands for this deploy's public host and ports.

Containify gives each TCP or UDP endpoint a public port and forwards it to the app's port. Connections arrive from the client's real address, so the app can see who's connecting, for bans, rate limits and logs. The app reads its public ports from `CONTAINIFY_ENDPOINT_TCP_PUBLIC_PORT` and `CONTAINIFY_ENDPOINT_UDP_PUBLIC_PORT`.

```bash
nc <host> <tcp port>
echo hello | nc -u -w1 <host> <udp port>
```

## Notes

- A socket on `::` takes IPv4 connections too, and sees them as `::ffff:203.0.113.7`. The app strips the prefix. An IPv6-only socket (`IPV6_V6ONLY`) wouldn't get them.
- Each TCP connection and UDP datagram is logged with the client's address: see the app's **Logs**.

## Run locally

Node.js 24, no dependencies:

```bash
npm start
nc localhost 7000
echo hello | nc -u -w1 localhost 7000
```

## Deploy on Containify

[![Deploy on Containify](https://containify.cloud/deploy-button.svg)](https://containify.cloud/templates/example-tcp-udp)

Deploy the **Example: TCP and UDP endpoints** template from the [catalogue](https://containify.cloud/templates/example-tcp-udp), or with `containify templates deploy example-tcp-udp`. To make it your own, fork this repository and point the apps' source at your fork.

## License

MIT

---

Made by [Containify](https://containify.cloud): deploy apps, databases and workers from a Git repo or an image, with per-second billing. [Docs](https://containify.cloud/docs) · [Templates](https://containify.cloud/templates)
