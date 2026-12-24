# My Wishlist

A simple wishlist that lives in your browser. Write down what you'd like, with a link, a price and a note, and tick things off when you get them. Paste a shop's link and the name and price fill in for you. There is no account, and your list stays on your device.

**[Try it in your browser →](https://my-wishlist.konjevicante.com/)**

![My Wishlist: five items with prices, links and notes, one of them ticked off, and the total of what is still wanted](docs/screenshot.png)

- **One list, kept simple.** Each item has a name and, if you like, a link, a price, a note and a priority.
- **Fill in from a link.** Paste a product's address and press **Fill in from link**: the name and price come from the shop's page.
- **See what it adds up to.** The list shows the total of everything you still want.
- **Tick things off.** Items you got move out of the way and stay on record under **Got**.
- **Sort it your way.** Newest first, by priority, by price or by name.
- **Private.** No account and no tracking. The list is saved in your browser's storage and never leaves it. The one thing the app sends is a link, when you ask it to fill in from that link.
- **Yours to keep.** Export the list as a JSON file and import it in another browser.

## Before you rely on it

- Your list stays in one browser on one device. It does not sync, and clearing the browser's site data deletes it. An exported backup is the only other copy, so export one now and then.
- Importing a backup replaces the whole list. You are asked to confirm first.
- A private or incognito window forgets the list when you close it.
- **Fill in from link** sends the link to this project's lookup service, which fetches the shop's page. Nothing else from your list goes with it, and the link is not recorded anywhere. If you'd rather send nothing, type the details in yourself. See [PRIVACY.md](PRIVACY.md).
- Not every shop can be read. Some publish no name or price in a form a program can find, and some turn automated readers away. The app then says so, and you fill in the details by hand.

## Usage

- **Add:** press **Add item**. Only the name is required. A link typed without `https://` gets it added. A price is a plain number, with a dot or a comma for the decimals: `1299.50` or `1299,50`.
- **Fill in from link:** paste the product's address into **Link** and press the button. The name and price are filled in for you to check; nothing is saved until you press **Add to list**. If the shop's price is in a currency other than the one you chose, the form says so, and the number is taken as it is.
- **Got it:** tick the circle next to an item. Untick it to want it again.
- **Show:** **Wanted**, **Got** or **All**. The numbers next to them count the items.
- **Sort by:** newest first, priority, price (either way) or name. Items without a price go last when sorting by price.
- **Total:** the line above the list adds up the prices of what you still want and says how many items have no price.
- **Currency:** changes the symbol only. No amount is converted.
- **Backup:** **Export backup** downloads `my-wishlist-<date>.json`. **Import backup** reads such a file, checks all of it, and then replaces your list.

A list holds up to 1,000 items.

## Development

Requires Node.js 22.13+, 24, or 26+.

```sh
npm install
npm run dev             # dev server
npm test                # unit tests (Vitest)
npm run test:coverage   # the same, failing if any line or branch is left untested
npm run lint            # ESLint
npm run build           # production build in dist/
npm run preview         # serve the build locally
```

`npm run dev` is all you need: it also answers **Fill in from link**, with the code in `lookup/`.

Pushes to `main` are published to [my-wishlist.konjevicante.com](https://my-wishlist.konjevicante.com/).

### Host your own copy

`npm run build` writes a static site to `dist/`. Its paths are relative, so any web host and any folder will do. Built like this, the app has no **Fill in from link** button and contacts nothing.

To have the button too, run the [lookup service](lookup/README.md#host-it) somewhere and build with its address:

```sh
VITE_LOOKUP_URL=https://lookup.example.com/lookup npm run build
```

### Project layout

```
src/
  lib/items.js                   The rules for an item: fields, limits, messages
  lib/list.js                    Filtering, sorting, counts and the total
  lib/storage.js                 Reading and writing the list in localStorage
  lib/backup.js                  The export file, and checking a file before import
  lib/format.js                  Prices, currencies and site names for display
  lib/lookup.js                  Asking the lookup service about a link
  lib/fakeStorage.js             A stand-in for localStorage, for the tests
  composables/useWishlist.js     The list and every change to it
  composables/useStoredChoice.js A remembered choice (sort order, currency)
  components/ItemForm.vue        The dialog for adding and editing
  components/ItemRow.vue         One item in the list
  components/ListToolbar.vue     The Wanted / Got / All switch and the sort order
  components/ConfirmDialog.vue   "Delete?" and "Replace your list?"
  App.vue                        Layout, notices, export and import
  **/*.test.js                   Unit tests, next to the module they cover
lookup/                          The lookup service: a small Node server, no dependencies
  server.js                      Starts it and stops it on SIGINT/SIGTERM
  src/start.js                   Settings from the environment, and the server they make
  src/app.js                     The HTTP side: who may ask, how often, what comes back
  src/fetchPage.js               Fetching a shop's page within safe limits
  src/address.js                 The addresses it refuses to connect to
  src/extract.js                 Finding the name and price in a page
  Dockerfile                     The service as a container image
```

## How it works

### Where the list is kept

The list is one JSON array in `localStorage`:

| Key | Holds |
| --- | --- |
| `my-wishlist.v1` | The items |
| `my-wishlist.sort` | The chosen sort order |
| `my-wishlist.currency` | The chosen currency |
| `my-wishlist.v1.unreadable` | A copy of the stored list, kept if part of it couldn't be read |

Every change writes the whole list. If you have the app open in two tabs, a change in one shows up in the other.

The list belongs to the address it was made at: the same app at another address starts empty, and an exported backup is the way to move a list. The app reads and writes only the keys above.

### An item

| Field | Type | Rule |
| --- | --- | --- |
| `id` | string | Random; unique in the list |
| `name` | string | 1 to 120 characters |
| `url` | string | Empty, or an `http://` or `https://` address of up to 2,000 characters |
| `price` | number or `null` | 0 to 1,000,000,000, rounded to 2 decimals; `null` when unknown |
| `note` | string | Up to 500 characters |
| `priority` | string | `high`, `medium` or `low` |
| `got` | boolean | `true` once you have it |
| `createdAt` | string | ISO 8601 date and time |

The rules exist in one place, `src/lib/items.js`. The form, the stored list and an imported file all pass through it, so a link that isn't a web address never reaches the page, wherever it came from.

### The backup file

```json
{
  "app": "my-wishlist",
  "version": 1,
  "exportedAt": "2026-12-20T10:00:00.000Z",
  "items": [
    { "name": "Walking boots", "url": "https://example.com/boots", "price": 189.9, "priority": "high" }
  ]
}
```

Only `name` is required in an item, so a file written by hand works. Import checks the whole file before it touches the list: one item that breaks a rule rejects the file, and the message says which item and why. The file must be UTF-8.

### Fill in from link

A page in a browser can't read another site's pages, so the app asks a small server to do it: the lookup service in [`lookup/`](lookup/README.md). The app sends it the link, the service fetches the shop's page and answers with three fields, `name`, `price` and `currency`, and nothing else from the page.

It finds them where shops publish them for search engines and link previews: a schema.org `Product` in JSON-LD, Open Graph and `itemprop` meta tags, and the page's title for the name.

- The link is sent only when you press the button, with no cookies and no referrer.
- The answer is treated like any other outside text: it goes into the form's fields, where the same rules apply as to what you type, and you decide whether to save it.
- The currency is used only to tell you when it differs from yours. Prices are never converted.
- Pictures are not fetched. Showing a shop's picture would have your browser contact that shop each time you open the list.

### If something goes wrong

- **Storage is blocked** (some private modes): the app still works, says that nothing can be saved, and loses the list when the tab closes.
- **Storage is full:** the app says the last change wasn't saved and suggests an export.
- **The stored list is damaged:** the items that can still be read are shown, and the stored text is copied to `my-wishlist.v1.unreadable` before anything overwrites it.

### Content Security Policy

Production builds carry `default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'` as a `<meta>` tag, added by a small plugin in `vite.config.js`. A build with a lookup service adds `connect-src 'self' <the service's address>`, the only other address the app may contact. Anything else that loads from another address is blocked, by design. The dev server runs without the policy, because hot reload needs inline scripts and styles.

`frame-ancestors` has no effect in a `<meta>` tag, so unless the web host sends it as a header, another site could show the app in a frame. Browsers give a framed copy its own empty storage, so it can't reach your list.

## License

[MIT](LICENSE) © Ante Konjevic
