# Security

## Reporting a vulnerability

Please do not report security problems in public issues. Use GitHub's private reporting instead: on the project's page, open **Security → Report a vulnerability** ([direct link](https://github.com/antekonjevic/browser-my-wishlist/security/advisories/new)).

Include what an attacker could do, and the steps, the backup file or the request that shows it. You will get a reply within a week.

## What matters most here

The project has two parts with different risks.

### The app

A static page with no account or database. The list never leaves the browser, so the risks are in what the page does with text it is given: what you type, what is in storage, what a backup file holds and what the lookup service answers. For example:

- an item, from any of those sources, that runs script on the page or turns into a link that isn't a plain `http://` or `https://` address,
- a backup file that changes the list without the confirmation, or changes only part of it,
- anything that makes the page contact an address other than its own and the lookup service's, or weakens its Content Security Policy.

### The lookup service

A server that fetches addresses strangers send it (see [lookup/README.md](lookup/README.md)). The serious problems are the ones that turn that against the machine it runs on or against other sites:

- making it connect to anything that isn't a public web page: the machine itself, its private network, a cloud provider's metadata address, another port. This includes getting there through a redirect, an unusual way of writing an address, or a host name that resolves differently the second time;
- getting anything back other than a product's name, price and currency, such as a page's content;
- making it use far more time, memory or connections than its limits allow;
- getting past the per-visitor limit, or using the service from a website that isn't on its list;
- finding that it records the links it is asked about.

Fixes go into the latest version, which is the one deployed.

## Known limits

- The list is stored unencrypted in the browser's `localStorage`. Anyone who can use your browser profile can read it, and so can a browser extension you have given access to the site.
- `frame-ancestors` has no effect in a `<meta>` tag, and the live site sends no header in its place, so nothing stops another site from showing the app in a frame. Browsers give a framed copy its own empty storage, so it can't reach your list.
- The lookup service's check of where a request comes from stops other websites, not other programs: a program can claim to be the app. The rate limit and the name-and-price-only answer are what hold against those.
- Whoever runs the lookup service could change it to record links. The code in this repository doesn't, but a visitor has to take the operator's word that this code is what runs.
