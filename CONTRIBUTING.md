# Contributing

Thanks for your interest. This is a small project, so the process is simple.

## Ground rules

- **The list never leaves the browser.** No analytics, no remote fonts or images, no CDN scripts. The app makes one kind of request: a link to the lookup service, when the visitor presses **Fill in from link**. Pull requests that add any other network request will not be merged. The production build's Content Security Policy blocks them anyway.
- **The lookup service returns a name and a price, nothing more.** It must never hand back a page's content, fetch anything but public web pages, or keep a record of what it was asked. See [lookup/README.md](lookup/README.md).
- **One list, one screen.** New features should fit that shape. Open an issue before starting on anything bigger, such as several lists or sharing.
- **The rules live in one place.** What an item may contain is decided in `src/lib/items.js` and nowhere else. The form, storage and import all go through it.
- **Keep it small.** Prefer a few readable lines over a new dependency. Vue is the only one the app ships, and the lookup service has none.

## Setup

Requires Node.js 22.13+, 24, or 26+.

```sh
npm install
npm run dev
```

This also answers **Fill in from link**, with the code in `lookup/`. Restart it after a change there.

## Before you open a pull request

```sh
npm run lint            # ESLint
npm run test:coverage   # unit tests (Vitest), for the app and the lookup service
npm run build           # production build
```

All three also run on every pull request.

Add or update the unit tests next to the module you change (`*.test.js`). The tests reach every statement and branch of `src/` and `lookup/`, and `npm run test:coverage` fails when they stop doing so; it prints the lines that were missed, and `coverage/index.html` shows them in the source. Components are tested with Vue Test Utils in happy-dom: start the file with `// @vitest-environment happy-dom`. If you change what is stored, keep reading the lists that people already have: `my-wishlist.v1` must stay readable, or the change needs a new key and a migration.

## Changing the item's fields

1. Add the rule to `FIELDS` in `src/lib/items.js`, with a default for items saved before the field existed.
2. Add the input to `src/components/ItemForm.vue` and show the value in `src/components/ItemRow.vue`.
3. Describe the field in the README's item table.
