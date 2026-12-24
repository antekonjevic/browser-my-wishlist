# My Wishlist lookup service

The small server behind **Fill in from link**. The app sends it a product's address; it fetches that page and answers with the product's name and price.

It exists because a page in a browser can't read another site's pages. It is a Node server with no dependencies, and it keeps nothing: no database, no files, no log of what it was asked.

## What it answers

```
POST /lookup
Origin: https://my-wishlist.konjevicante.com
Content-Type: text/plain

https://www.example.com/products/walking-boots
```

```json
{ "name": "Walking boots", "price": 189.9, "currency": "EUR" }
```

Each field is `null` when the page doesn't say. The address goes in the body, not in the query string, so that a reverse proxy's access log doesn't record which links people look up.

When it can't answer, the status says why and the body is `{ "error": "<code>" }`:

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `bad-url` | Not an `http://` or `https://` address, or one with a port or a login |
| 400 | `blocked-host` | The address is not on the public internet |
| 403 | `forbidden-origin` | The request doesn't come from an allowed site |
| 422 | `not-a-page` | The address is not an HTML page |
| 429 | `rate-limited` | Too many lookups from one visitor; `Retry-After` says when to try again |
| 502 | `refused` | The shop doesn't let programs read the page (it answered 401, 403 or 429) |
| 502 | `not-found` | The shop has no such page |
| 502 | `fetch-failed` | The shop couldn't be reached or answered with another error |
| 503 | `busy` | Too many lookups are running at once |
| 504 | `timeout` | The shop took more than 8 seconds |

`GET /health` answers `ok`, for a monitor.

## What it can and can't read

It reads what shops publish for search engines and link previews, in this order: a schema.org `Product` in JSON-LD, Open Graph and `itemprop` meta tags, and the page's `<title>` for the name. It does not run the page's scripts.

Some shops can't be read:

- Shops that turn automated readers away answer with an error or an empty page. In December 2026, IKEA, Apple, Steam and GOG gave a name and a price; Amazon, LEGO, eBay, Etsy, Decathlon, Zara and H&M refused.
- Shops that add the price with scripts, or publish no structured data, give a name from the title and no price.

The service says who it is (`MyWishlistLookup/1.0`) and does not pretend to be a browser. A shop's price may differ by country: the shop sees the server's location, not the visitor's.

## Limits that keep it safe to run

The service fetches addresses that strangers send it, so it is strict about what it fetches and what it hands back:

- **Public web pages only.** `http` and `https`, default ports, no login in the address. Every address a host name resolves to must be public: loopback, private, link-local (cloud metadata) and similar ranges are refused, for IPv4 and IPv6 alike. The connection then goes to the address that was checked, so a name can't resolve differently between the check and the fetch.
- **Redirects are checked like the first address**, at most four of them.
- **HTML only**, up to 3 MB, within 8 seconds in total.
- **A name and a price come back, never the page.** The service is of no use for reading other sites through it.
- **Allowed sites only.** A request needs an `Origin` from `ALLOWED_ORIGINS`. Browsers can't fake that header, so other websites can't use the service. Other programs can, which is what the next limit is for.
- **30 lookups per visitor per 10 minutes**, and 8 at a time in all.

## Run it on its own

`npm run dev` in the repository root already answers lookups with this code. To run the service by itself:

Requires Node.js 22.13+, 24, or 26+.

```sh
npm run lookup          # from the repository root
node server.js          # from this folder
```

It listens on `http://127.0.0.1:8787` and accepts the app's dev and preview servers. Settings come from the environment:

| Variable | Default | Meaning |
| --- | --- | --- |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:4173` | Sites whose pages may use the service, comma-separated |
| `PORT` | `8787` | |
| `HOST` | `127.0.0.1` | The image sets `0.0.0.0` |
| `TRUST_PROXY` | off | Set to `1` behind a reverse proxy, so the rate limit counts the visitor's address from `X-Forwarded-For` and not the proxy's. Leave it off when the service is reached directly: visitors could then fake the header |
| `RATE_LIMIT` | `30` | Lookups per visitor in 10 minutes |
| `USER_AGENT` | `MyWishlistLookup/1.0 (link preview)` | What the service calls itself to shops |

## Host it

Only needed for a copy of the app that should have **Fill in from link**. Any host that runs a container or Node will do. The service needs outgoing internet access, an HTTPS address of its own, and nothing else: no disk, no secrets.

```sh
docker build -t my-wishlist-lookup lookup/

docker run -d --name my-wishlist-lookup --restart unless-stopped \
  -p 127.0.0.1:8787:8787 \
  -e ALLOWED_ORIGINS=https://wishlist.example.com \
  -e TRUST_PROXY=1 \
  --read-only --cap-drop ALL --security-opt no-new-privileges \
  my-wishlist-lookup
```

`ALLOWED_ORIGINS` is the address of your copy of the app. Put a reverse proxy in front for HTTPS. With Caddy:

```
lookup.example.com {
	reverse_proxy 127.0.0.1:8787
}
```

Then build the app with `VITE_LOOKUP_URL=https://lookup.example.com/lookup`. Its Content Security Policy is built from that address.

Before you put it online:

- Pin the base image in the `Dockerfile` to a digest.
- Have the proxy put the visitor's address last in `X-Forwarded-For`, for the rate limit. Caddy does; in nginx it is `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for`.
- Keep the proxy from logging request bodies. Caddy and nginx don't by default. Their access logs do record visitors' IP addresses, so say so in your privacy policy.
- If the host has a private network, the address checks above already refuse it. Running the container on a network with no route to it is a second line of defence.

## Tests

`npm test` in the repository root runs them with the app's, and `npm run test:coverage` checks that they reach every statement and branch. They cover the page parsing, the address rules, redirects, the size and time limits, the HTTP side and starting the server. The requests in them go to servers the tests start on this machine; none leave it.
