# Cellarwise

**A calm, modern food inventory for your fridge, freezer, cellar and pantry.**
Scan or search what you bring home, see what to use up first, and find anything in seconds, on your phone or laptop.

Cellarwise is a new interface on top of [Grocy](https://github.com/grocy/grocy), the mature self-hosted
groceries and household manager. Grocy does the hard part (stock, best-before dates, barcodes, locations,
shopping lists, a full REST API); Cellarwise makes it pleasant to use every day.
It is a fork in the open-source sense (full Grocy history, MIT licence) and is kept in sync with upstream.

> Status: early. Today, Places, Add (barcode or search) and item actions with Undo work.
> Shopping list, low-stock alerts and an installable app icon are next. Grocy's own interface is untouched
> and still available at `/`, so nothing is lost.

## Screenshots

Fake demo food, shown on a phone and on a laptop. Everything also has a dark theme.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/phone-today.png" width="230" alt="Today: what to use first, with days-left badges"><br><sub><b>Today</b><br>what to use first</sub></td>
    <td align="center"><img src="docs/screenshots/phone-item.png" width="230" alt="Item sheet: use, mark opened, throw away, move"><br><sub><b>One item</b><br>use it, or tap More</sub></td>
    <td align="center"><img src="docs/screenshots/phone-places.png" width="230" alt="Places: fridge, freezer, cellar, pantry"><br><sub><b>Places</b><br>fridge, freezer, cellar</sub></td>
    <td align="center"><img src="docs/screenshots/phone-add.png" width="230" alt="Add: choose a best-before date, how many, and where"><br><sub><b>Add</b><br>date first, then where</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/laptop-today.png" width="820" alt="Laptop layout with a side rail, the use-first list and the places grid"><br>
  <sub>On a laptop: side rail, the use-first list and the places grid.</sub>
</p>

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/laptop-item.png" width="520" alt="On a laptop the item sheet opens as a side panel"><br><sub>On a laptop an item opens in a side panel.</sub></td>
    <td align="center"><img src="docs/screenshots/phone-today-dark.png" width="230" alt="Dark theme on a phone"><br><sub>Dark theme</sub></td>
  </tr>
</table>

## What it does

- **Today:** the things to use first, sorted by how soon they go off, with a big "days left" badge. Colour and words agree, so it never relies on colour alone.
- **Places:** Fridge, Freezer, Cellar, Pantry (whatever you define in Grocy), each with its own tone. One search box finds an item across all places.
- **Add:** scan a barcode with the phone camera or search by name, then pick how many, where, and a best-before date with one tap. Scanned products are named exactly as on the pack, with brand and size (for example "K-Classic Skyr natur 500 g"). See [Product lookup](#product-lookup).
- **Item actions:** Used, Opened, Threw away, Move to another place, each with **Undo**.
- **Built to be easy to read:** 16px text on phones (17px on a laptop), every row and button at least 48px tall, visible keyboard focus, dark mode, reduced motion.
- **Phone and laptop:** a compact phone layout (the whole Today screen fits without scrolling) with a bottom bar and bottom sheets; a roomier laptop layout with a side rail and side panel.

## Run it

You need Docker.

```sh
docker compose up -d
```

**First start:** the database is created by the first request to the home page, so open <http://localhost:9283/> once and wait
a few seconds **before** anything else. If you go straight to the sign-in page you get a "500 error" and an empty database
file; restarting and opening `/` first fixes it.

Then open **<http://localhost:9283/cellarwise/>** and sign in with `admin` / `admin`, then **change the password right away**
(Grocy: user menu > Manage users). The compose file only listens on the computer itself (`127.0.0.1`) until you change that,
so nobody else on your network can reach the default login. To use it from a phone, change the port line to `"9283:80"`
after you have changed the password.

### Use HTTPS for anything beyond your own computer
Put it behind HTTPS before exposing it outside your home. Your password and session cookie otherwise travel unencrypted.
When you do, have the reverse proxy redirect HTTP to HTTPS and send `Strict-Transport-Security` and
`X-Content-Type-Options: nosniff`. The page already carries a strict Content-Security-Policy.

### Camera scanning needs HTTPS

Browsers only allow camera access on secure pages. `localhost` counts, but a plain `http://192.168.x.x` address on a
phone does not. Put Cellarwise behind HTTPS (for example [Tailscale Serve](https://tailscale.com/kb/1242/tailscale-serve),
Caddy or Cloudflare Tunnel). Without HTTPS, everything except camera scanning still works, and you can type a barcode.

Barcode scanning uses the browser's built-in `BarcodeDetector`, which Chrome on Android supports.

### Install it as an app on a phone

Over HTTPS, Cellarwise is an installable web app (manifest, icons and a small service worker are included). On Android, open it in
Chrome, then menu (three dots) > **Install app**. It gets its own icon and opens full screen with no browser bar. If a plain
"shortcut" was added before, remove it and install again, since a shortcut always opens in the browser. On a plain `http://`
address (other than `localhost`) browsers only offer a shortcut.

### Product lookup

When you scan a barcode that is not in your pantry yet, the app asks [Open Food Facts](https://world.openfoodfacts.org), a free
community database, for the product and pre-fills its name as brand + name + pack size. You confirm it and choose a date; nothing
is saved until you do. It covers a large share of supermarket own brands (for example Aldi, Lidl and Kaufland) across Europe.

- Reads EAN-13, EAN-8, UPC-A/UPC-E, and QR codes that carry a product number (GS1 Digital Link). A misread (wrong check digit) is
  ignored and the camera keeps scanning.
- Codes starting with `2` are a shop's own labels (deli, bakery, loose items). They are not unique, so they are never looked up.
- Only the barcode number is sent to `world.openfoodfacts.org`, straight from the browser (the page's Content-Security-Policy allows
  that one host). If a product is missing you can type a name, and you can add it to Open Food Facts yourself to help everyone.
- If the database can't be reached, you can still name the item by hand.

## Develop

Live preview while developing: **<http://localhost:8787/cellarwise/>** (run the dev server below; with `DEV_LOGIN=admin:admin` it signs you in automatically).

No build step. The UI is plain ES modules, CSS and one font in [`public/cellarwise/`](public/cellarwise).

```sh
node tools/dev-server.mjs                # UI at http://localhost:8787/cellarwise/, proxying a Grocy on :9283
node tools/seed-demo.mjs                 # optional: fake food for a FRESH local Grocy (refuses if products exist)
node --test tests/*.test.mjs             # unit tests
```

Design notes live in [DESIGN.md](DESIGN.md). Staying close to upstream: all new code is under `public/cellarwise/`,
`tools/` and `tests/`; Grocy's PHP code is not modified, so `git pull upstream master` stays painless.

## Credits and licence

Cellarwise is built on **Grocy** by Bernd Bestel and contributors ([grocy/grocy](https://github.com/grocy/grocy), MIT).
The original Grocy README is kept in [README.grocy.md](README.grocy.md). The interface font is
[Figtree](https://github.com/erikdkennedy/figtree) (SIL Open Font License 1.1, see `public/cellarwise/fonts/OFL.txt`).
Cellarwise is not affiliated with or endorsed by the Grocy project. Released under the [MIT licence](LICENSE.md).
