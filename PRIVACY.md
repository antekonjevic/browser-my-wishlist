# Privacy policy

_Last updated: 24 December 2026_

My Wishlist is a web page for keeping a list of things you'd like. **Your list is stored only in your browser. My Wishlist does not collect, sell or share what is on it.** There are no accounts, no analytics, no tracking, no cookies and no ads.

One feature sends something off your device, and only when you use it: **Fill in from link** sends the link you pasted to this project's lookup service. The rest of this page says exactly what that involves.

## What My Wishlist stores, and where

My Wishlist stores the following only in your browser, in its local storage for the site, on your device:

- the items on your list (their names, links, prices, notes and priorities, whether you got them, and when you added them);
- your settings (the sort order and the currency symbol).

This data is not synced to other devices and is not sent to the developer or to anyone else.

## Fill in from link

When you press **Fill in from link**, your browser sends the link in that field to the lookup service, a small server run for this project. The service fetches the shop's page, finds the product's name and price in it, and sends those back to fill in the form.

- **What is sent:** the link, and nothing else from your list. No cookies and no account go with it, because there are none.
- **What the service sees:** the link and, like any server, your IP address.
- **What the service keeps:** nothing. It does not write links or addresses to a log, a file or a database. Your IP address is held in memory for up to 10 minutes to limit how many lookups one visitor can make, and is then forgotten.
- **What the web server in front of it logs:** that your IP address made a lookup, and when, but not which link. See [The web server's log](#the-web-servers-log).
- **What the shop sees:** a request for the page from the lookup service. The shop does not learn your IP address or that the request has anything to do with you.

Nothing is sent until you press the button. If you would rather send nothing, type the name and price in yourself: everything else in My Wishlist works without the lookup.

A copy of My Wishlist that someone else hosts may use their own lookup service, or none. This policy covers the copy at `my-wishlist.konjevicante.com`.

## Other network activity

Apart from the lookup, My Wishlist makes no network requests after the page has loaded. When you click an item's link, your browser opens that website in a new tab, and that website's own privacy policy applies. The website is not told that you came from My Wishlist.

### The web server's log

The page and the lookup service run on this project's own web server, a rented server in the Netherlands. Like most web servers, it writes a line to a log for each request: your IP address, the time, the address requested and the page that led to it, the result, and the name and version your browser gives. For a lookup, the address requested is always the same, `/lookup`; the link you pasted is not in the log.

The log is used only to keep the server running and secure. It is deleted after 14 days and is not shared or used to track anyone.

## Export and import

Export creates a JSON file with the items on your list, saved wherever you choose. Import reads a file you pick. My Wishlist never sends these files anywhere.

## Deleting your data

Delete individual items in My Wishlist, or clear the site's data in your browser's settings to remove everything it has stored. Export a backup first if you want to keep your list. The lookup service holds nothing of yours to delete, and the web server's log deletes itself after 14 days.

## Children

My Wishlist never asks anyone, including children, for personal information.

## Changes

If this policy changes, the new version will be published in this file with a new "last updated" date.

## Contact

Questions about privacy: open an issue at <https://github.com/antekonjevic/browser-my-wishlist/issues>.
