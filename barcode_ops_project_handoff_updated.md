# Barcode Ops — Complete Project Handoff

**Last updated:** December 19, 2026  
**Purpose:** Complete handoff of the user's requests, decisions, app behavior discussed or produced, current architecture, and remaining work.

---

## 1. Project Overview

Barcode Ops is intended to be a mobile-friendly, single-page web application for managing Detachment inventory and equipment accountability. It should support:

- Barcode scanning on iPhone and desktop.
- Item/catalog identification and stock tracking.
- Separate item barcodes and bin/location barcodes.
- Cadet roster and equipment issuance.
- Commissioning-date processing.
- A separate, restricted archive with a maximum retention period of one year.
- Inventory movement history and auditability.
- Barcode label generation.
- Deployment through GitHub Pages.

The app has been developed as a single HTML file using browser-side JavaScript and `localStorage`. A shared, multi-device database has not yet been implemented.

---

## 2. User Requirements and Decisions

### A. Learn and use barcode-based inventory

**User request:** Explain how barcodes work and how to use them to build an inventory system.

**Topics and design guidance provided:**

- 1D symbologies: UPC-A, EAN-13, Code 128, and Code 39.
- 2D symbologies: QR Code and Data Matrix.
- Barcode anatomy: quiet zones, guard patterns, data modules, and check digits.
- Scanner capture modes, including 2D area imagers and USB HID / keyboard-wedge input.
- Separate item/SKU identifiers from bin/location identifiers.
- Prefer an auditable movement log (`IN`, `OUT`, `ADJUST`, `ISSUE`) over silently overwriting stock values.

### B. Single-file web application

**User request:** Build a barcode scanning app and explain how to generate barcodes.

**App implementation described and produced during the project:**

- Self-contained HTML, CSS, and JavaScript.
- `html5-qrcode` for live camera scanning.
- `JsBarcode` for generating, downloading, and printing barcode labels.
- Supported label formats: Code 128, Code 39, UPC-A, and EAN-13.
- USB HID / manual barcode entry.
- Auto-focus and duplicate-scan debouncing.
- `localStorage` persistence for inventory and movement history.
- Scanner action modes:
  - `LOOKUP`
  - `+ IN`
  - `- OUT`
- CSV export/import for backups and manual movement of data between devices.

### C. Existing military / uniform barcodes

**User request:** Use existing barcodes from uniform and equipment tags. The user supplied photographs of three tags.

**Barcode normalization and alias handling described:**

- `normalizeCode` strips spaces and dashes.
- Multiple barcodes/aliases can resolve to one catalog item.
- NSN is retained as the primary catalog identifier where available.
- The middle UPC-A barcode was recommended for quick phone scanning when multiple barcodes are printed on one tag.

| Item | Primary ID / NSN | UPC-A | Other aliases |
|---|---:|---:|---|
| MEDIUM-REGULAR Uniform Item | `8415-01-580-1341` | `718020551319` | `8415015801341` |
| NECKTIE (1 EA) | `8440013815531` | `718020002996` | `8440-01-381-5531`, `2F2203642373735000274D00` |
| Shoes, Men's — 9D (1 EA) | `8430014561822` | `718020019819` | `8430-01-456-1822`, `2F2203755335839000046F61` |

**Scanning note:** On stacked tags, isolate the intended UPC barcode by covering adjacent barcodes or adjusting the camera framing. The catalog should continue to recognize all configured aliases for an item.

### D. GitHub Pages / iPhone deployment

**User request:** Run the app on an iPhone.

**Deployment guidance provided:**

1. Put the app's `index.html` in the root of the repository's `main` branch.
2. Enable GitHub Pages and enforce HTTPS.
3. Open the GitHub Pages HTTPS URL in iPhone Safari.
4. Use Safari's Share menu and Add to Home Screen for an app-like launch.
5. After deployment updates, wait for the GitHub Actions / Pages deployment to complete, then reload the page. If Safari continues showing an old build, clear the site's cached website data.

The previously discussed URL pattern was:

`https://shiro-garza.github.io/<repo-name>/`

The exact repository name must be substituted.

### E. iPhone camera selection fix

**User-reported issue:** On iPhone, selecting Back Camera in the dropdown still caused the app to use the Front Camera. The user supplied a screen recording dated December 18, 2026.

**Fixes described as implemented in the camera-fixed version:**

- Request camera permission after the user taps Start Camera so iOS Safari can expose camera labels.
- Rank cameras using a `scoreRearCamera()` helper, preferring rear wide / dual-wide cameras and penalizing front/selfie cameras.
- Try the selected camera `deviceId` first, then scored rear-camera IDs, then environment-facing constraints.
- Synchronize the dropdown with the camera that actually started.
- Remove rigid aspect-ratio locking that can cause iOS WebRTC startup failures.
- Avoid assuming `cameras[0]` is the rear camera.

**User confirmation:** The user confirmed that the camera fix worked.

### F. Scanner appearance and behavior

**User requests:**

- Add a red laser line to the scanner.
- Later make the red line static rather than animated.
- Keep the scanning area practical and visible.
- Prevent rapid duplicate scans from creating repeated transactions.
- Pause scanning when an unknown barcode needs to be added.

**Behavior described in the redline version:**

- Red scanning line.
- Expanded barcode format support.
- Wider scan region.
- Duplicate-scan cooldown.
- Unknown barcode opens a Quick-Add modal and pauses the scanner.
- Saving a newly added item refreshes the history display.

**Latest visual requirement:** The red line should be static, not animated. Remove animation/keyframes and any motion effect from that line.

### G. Inventory tab redesign

**User request:** Make the Inventory tab look more like Amazon's product browsing experience while keeping the History tab.

**Expected design direction:**

- Product-style cards with clear item names and identifiers.
- Search/filter controls.
- Visible stock quantities and item details.
- Clean, modern layout that works on phone and desktop.
- Keep the History tab and existing transaction history functionality.
- Do not remove existing scanner or inventory capabilities while restyling the interface.

### H. Separate item barcodes and bin barcodes

**User request:** Implement two different barcode purposes.

#### Item barcode

An item barcode identifies a catalog item or item type/variant. It is used to:

- Add/register an item in the system.
- Find the catalog record.
- Receive or adjust stock.
- Associate the item with a bin.
- Identify the item during an issue or return transaction.

#### Bin barcode

Each bin should have its own unique barcode and bin ID. Scanning a bin barcode should:

- Open that bin's detail view.
- Show all items currently recorded in the bin.
- Show quantities for each item.
- Allow authorized inventory actions such as adding stock, removing stock, or issuing equipment.
- Record the recipient when equipment is issued to a cadet.
- Preserve a transaction record identifying the bin, item, quantity, action, recipient (when applicable), date/time, and operator if the app supports operator identity.

A bin barcode identifies the **location**, not the item. An item barcode identifies the **catalog item**, not the bin.

### I. Cadets, issuance, and commissioning

**User request:** Add cadet commissioning dates and automatically stop tracking a cadet's issued equipment when the commissioning date is reached.

The user clarified the intended disposition:

- When cadets commission, they take the items that were issued to them.
- Those items are not returned to the detachment's available stock.
- The cadet should be removed from the active list.
- Commissioned equipment should no longer inflate active inventory numbers.

**Required commissioning behavior:**

1. A cadet has a stored commissioning date.
2. When the commissioning date is reached, the system identifies the cadet as commissioned.
3. Remove the cadet from the active roster.
4. Remove their issued equipment from active inventory/accountability tracking.
5. Do **not** return those items to available stock.
6. Do not count retained equipment as available or active detachment inventory.
7. Preserve the issuance and commissioning information in the separate archive described below.
8. Record the commissioning date and the date the archive entry was created.

**Important inventory accounting safeguard:**

The app must avoid decrementing stock twice. If an `OUT` / `ISSUE` transaction already reduced available stock at the time of issuance, commissioning must not subtract that same quantity from available stock again. Commissioning should close the active cadet assignment and mark the equipment as retained / disposed through commissioning, while keeping the transaction trail. If the app tracks total owned quantity separately from available quantity, update those fields consistently and document their meanings.

### J. Separate archive and one-year retention

**User request:** Keep commissioned cadets and their records separate and deep in storage in case they are needed, but retain them for one year maximum.

**Archive requirements:**

- Keep commissioned cadet records out of the active roster.
- Keep commissioned equipment out of active inventory and available-stock totals.
- Move/copy the cadet's relevant information, issued equipment, issuance transactions, and commissioning event to a separate archive.
- Keep the archive out of normal inventory counts and ordinary active workflows.
- Make archived records retrievable if needed during the retention period.
- Store both commissioning date and archive/expiration date.
- Retain records for no more than 365 days after commissioning.
- Automatically purge expired archive records.
- Archive the records successfully before deleting them from active storage.
- Make archive/purge operations safe to retry without duplicating records or accidentally purging active records.

**Trigger timing:** Browser-only `localStorage` apps cannot run scheduled work while closed. With the current architecture, the app can process due commissioning records and purge expired archive entries when it opens or when a relevant screen/action runs. True background processing requires a backend or scheduled service.

**Data protection note:** The user requested deletion from active data and a maximum one-year archive. Any real deployment should confirm applicable unit/organizational records-retention rules before using this workflow for official personnel or property records. The app should not claim secure deletion from backups or other devices unless those systems are also controlled.

### K. Inventory filter system

**User request:** Create the inventory filter system for the Inventory tab, based on a category chart image, with the clarification that selecting a filter such as `CWG` should show `Dress`, `OCP`, and `PT` items.

**Category chart (reference taxonomy):**

- **Dress** -> Male / Female -> Service Coat, Blues Shirt, Blues Pants, Blues Belt, Accoutrements -> Socks, Ranks (Service / Blues), Shoes, Flight Cap, CWG, Tie.
- **OCP** -> Blouse, Shirt, Pants, Belt, Accoutrements -> Socks, Boots, PC, CWG, Tie, Patches -> Ranks, US Flag, Name tape, USAF tape, ROTC patch.
- **PT** -> Shirt, Shorts, CWG -> Jacket, Pants.
- `CWG` appears under Dress, OCP, and PT. This is why selecting `CWG` matches CWG items from all three uniform types.

**Implemented in `index.html` (December 20, 2026):**

- Three filter groups shown as labelled chip rows:
  - **Uniform:** `Dress`, `OCP`, `PT`, `Other`.
  - **Gender:** `Male`, `Female`.
  - **Item:** `CWG`, `Service Coat`, `Blues Shirt`, `Blues Pants`, `Blues Belt`, `Blouse`, `Shirt`, `Pants`, `Belt`, `Shorts`, `Jacket`, `Accoutrements`, `Socks`, `Boots`, `PC`, `Tie`, `Flight Cap`, `Shoes`, `Ranks`, `Patches`, `Name Tape`, `US Flag`, `USAF Tape`, `ROTC Patch`.
- `CWG` is now an item-category filter, not a preset of uniform types. Selecting `CWG` alone shows CWG items from Dress, OCP, and PT. Combining `CWG` with `Dress`, `OCP`, or `PT` narrows it to that uniform.
- Each item gets an `itemType` from the chart. It is set explicitly in the Add/Edit Item modal (`Item category`) or detected from the item name by `autoItemType`.
- Parent categories are matched too (`itemCategories`): for example `Accoutrements` matches socks, ties, boots, and other accoutrement items; `Patches` matches name tapes, US flags, USAF tapes, and ROTC patches; `CWG` matches PT `Jacket` and PT `Pants`.
- Existing imported data is classified automatically. Examples: `OCP Blouse Male` -> OCP / Blouse; `OCP Trousers Male` -> OCP / Pants; `OCP Combat Boots` -> OCP / Boots; `OCP Cover` -> OCP / PC; `OCP Socks` -> OCP / Socks; Velcro name tapes and patches -> OCP / Patches leaves; `Flight cap` -> Dress / Flight Cap; `100 Club Shirt` -> PT / Shirt; `NECKTIE` -> Dress / Tie; `Shoes, Men's` -> Dress / Shoes.
- Unknown/unmatched categories (for example USSF patches not on the chart, or generic items) are mapped to the closest chart category (`Patches`) or left blank.
- Filter rules: OR within each group, AND between groups. An empty group does not restrict results.
- The text search box combines with active filters and also searches the item category name. The visible item count updates to the filtered result count.
- Product cards show Uniform, Item category, and Gender pills.
- `Clear all` appears when any filter is active and resets all filter groups plus the size range.
- `CWG` has the tooltip "Shows CWG items from Dress, OCP, and PT".

**Amazon-style filter layout, size slider, and mobile controls (December 20, 2026):**

- **Desktop (900 px and wider):** filters sit in a 240 px left sidebar beside a two-column card grid. Filter options look like Amazon checkboxes: a square box, label text, and a check mark when active.
- Filter groups are collapsible `<details>` sections with `+` / `–` headers: **Size range**, **Uniform**, **Gender**, **Item category**. Users can collapse any section to shorten the sidebar.
- **Item category** shows the first 10 options and a `See all 24` link. Clicking it expands all 24 options and changes the link to `Show less`.
- **Mobile and tablet (899 px and narrower):** the sidebar becomes a fixed slide-over drawer from the right, width `min(340px, 88vw)`, with a dark backdrop. The product grid stays full width.
- A `Filters` button with an active-filter count badge appears above the grid on mobile. Tapping it opens the drawer.
- The drawer has a close `×` button, a sticky `Done` button, and `Clear all`. Tapping the backdrop, tapping Done, or pressing Escape closes it. The page behind the drawer does not scroll while it is open.
- The filter layout switches automatically when the screen crosses 900 px.
- **Size sliders:** the sidebar/drawer has a **Size** section with three separate range sliders, each with two handles (minimum and maximum). The sliders follow the size charts in the Item Master:
  - **Size:** letter sizes from the OCP size, shirt size, and sock size tables, in order `XXS`, `XS`, `S`, `M`, `L`, `XL`, `2XL`, `3XL`, `4XL`, `5XL`.
  - **Length:** garment lengths from the OCP size table: `X-Short`, `Short`, `Regular`, `Long`, `X-Long`.
  - **Hat size:** cover sizes from the OCP cover size table: `6 1/2` through `7 7/8`, shown as fractions.
- The waist (number) slider and the Width slider were removed. The only numeric sizes in the Item Master chart are hat sizes (`OCP COVER SIZE TABLE`), so that slider is labelled **Hat size** and applies to covers and flight caps. Shoe widths are not in the system.
- **Air Force size tables:** imported items use the `Sizes Available` column for a table name such as `OCP SIZE TABLE`, not a single size value. `sizeOptions(item)` resolves that table to every size in the table.
  - `OCP SIZE TABLE`: `XS`, `S`, `M`, `L`, `XL`, `2XL`, `3XL` with `Short`, `Regular`, `Long`, `X-Long`; `4XL` and `5XL` with `Regular`, `Long`.
  - `OCP COVER SIZE TABLE`: hat sizes `6 1/2`, `6 5/8`, `6 3/4`, `6 7/8`, `7`, `7 1/8`, `7 1/4`, `7 3/8`, `7 1/2`, `7 5/8`, `7 3/4`, `7 7/8`.
  - `OCP SHIRT SIZE TABLE`: `XS Shirt` through `5XL Shirt`.
  - `OCP SOCK SIZE TABLE`: `S Sock`, `M Sock`, `L Sock`, `XL Sock`.
  - `PT SIZE TABLE` (alias `AF PT SIZE TABLE`): `XS` to `2XL` with `X-Short`, `Short`, `Regular`, `Long`, `X-Long`.
  - Aliases: `OCP PANTS SIZE TABLE` and `OCP TROUSERS SIZE TABLE` use the OCP size table.
- An item matches a slider range when at least one of its size options fits every active slider.
- `parseSizeParts` splits one free-text item size into these three parts. Examples: `M Regular` -> Size `M` + Length `Regular`; `3XL X-Long` -> Size `3XL` + Length `X-Long`; `6 1/2` -> Hat size `6.5` shown as `6 1/2`; `7` -> Hat size `7`; `28XS` -> Length `X-Short`; `32S` -> Length `Short`; `MEDIUM REGULAR` -> Size `M` + Length `Regular`; `XS Shirt` -> Size `XS`; `S Sock` -> Size `S`. `XSHORT`, `X-LONG`, `EXTRA SHORT`, and `EXTRA LONG` are also recognized. `XXL` is shown as `2XL` to match the chart.
- Each slider uses the unique values for its part in the current inventory. Moving a handle filters items to that range. Using more than one slider combines with AND. Items missing a part are hidden while that part's slider is active.
- Each slider label shows `All`, `No data`, a single value, or the selected range such as `XS – XL` or `Regular – Long`. A slider is disabled when its part has fewer than two values.
- Each active size slider counts as one active filter for the badge and Clear all.
- Changing inventory (edit or import) re-clamps or clears size bounds that no longer exist.

**Note:** `Other` remains available for items that do not fit the three uniform types. The chart has no leaf for USSF patches; those are counted under `Patches`.

**Soft and hard rank filters for the blues (December 21, 2026):**

- **User request:** Update the filtering so that it accounts for soft and hard ranks for the blues.
- Two new item categories: **Soft Ranks** (shoulder rank worn on the blues shirt) and **Hard Ranks** (metal rank worn on the service coat or lightweight blue jacket).
- Item category filter now has 26 chips. `Ranks` matches all ranks (soft, hard, and plain `Ranks` items). `Soft Ranks` matches only soft ranks. `Hard Ranks` matches only hard ranks. Both also match `Accoutrements` under Dress.
- `autoItemType` reads the item name: `soft`, `slide-on`, or `blues` -> `Soft Ranks`; `hard`, `metal`, `pin-on`, `shoulder board`, or `service` -> `Hard Ranks`; other ranks -> `Ranks`. OCP rank items stay `Ranks`.
- `autoType` puts soft and hard rank items under `Dress` even when the name has no "blues" word.
- Add/Edit Item has `Soft Ranks` and `Hard Ranks` options. Manual overrides are saved and pushed to the sheet like other item fields.
- The `See all` / `Show less` button count is now read from the filter chips.

**Check status:** JavaScript syntax passes. Browser tests passed for the new rank filters, auto-detection, Ranks parent matching, and no console errors.

### L. Scanner speed and ease-of-use upgrades

**User request:** Optimize the barcode scanner so barcodes are very easy to scan.

**Implemented in `index.html` (December 20, 2026):**

- Scan rate raised from 10 to 15 frames per second.
- Scan box enlarged to up to 96% of camera width (max 720 px) and 68% of camera height (max 360 px), with a 16:9 camera preview for wide 1D barcodes.
- Native browser `BarcodeDetector` enabled through `useBarCodeDetectorIfSupported` (with ZXing fallback) for faster decoding on supported phones.
- Active camera track requests 1920 x 1080 ideal resolution and continuous autofocus when the device supports it.
- Optional **Light** button appears only when the active camera supports a torch/flash. It toggles the light on and off.
- Screen Wake Lock keeps the phone screen on while the camera is scanning; it is released on Stop.
- Scan feedback: short beep, 45 ms vibration when supported, and a green border flash on the camera frame.
- Duplicate-scan cooldown reduced from 2500 ms to 1600 ms for the same barcode. Different barcodes still scan back-to-back.
- In-camera hint text appears while scanning: "Hold the barcode inside the red line and keep it steady".
- The red scan line stays static (no animation).
- Camera selection and rear-camera preference from the earlier iPhone fix are unchanged.

**Check status:** JavaScript syntax passes. The scan handler, hint text, and Light button visibility were checked in the browser; a real camera scan could not be tested in this environment.

### M. Role-based login portal, cadet check-in/out, and shipment receiving

**User request:** Add an admin login portal; make deletion admin-only; track cadet work in and out for issued or borrowed gear; add shipments as another IN option; add an LRS role-based login portal with set permissions; show who is doing the issuing in the log.

**Implemented in `index.html` (December 20, 2026):**

- **Login screen** appears before the app. Accounts are stored in `localStorage` under `barcodeOps_users_v1` with SHA-256 password hashes. The signed-in session is kept in `sessionStorage` under `barcodeOps_session_v1`; **Sign Out** ends it.
- **Default accounts** (created on first load): `admin / admin123` (Admin), `lrs / lrs123` (LRS), `cadet / cadet123` (Cadet). Passwords can be reset from the Admin tab.
- **Roles and permissions** (`ROLE_DEFS` in the script):
  - **Admin:** all actions, plus delete item, clear log, commission cadets, and manage portal users.
  - **LRS:** LOOKUP, IN, OUT, SHIPMENT receiving, add/edit/import/export inventory, cadet check-out and check-in, add/edit/import/export cadets, manage bins, generator, view log. LRS cannot delete items, clear the log, commission cadets, or manage users.
  - **Cadet:** read-only LOOKUP, Inventory, Cadets, Bins, History. Edit/delete/add buttons and IN/OUT/SHIPMENT modes are hidden and blocked in code.
- **Admin tab (admin only):** add portal users, reset passwords, delete users. The last Admin and the signed-in account cannot be deleted.
- **Delete is admin only:** item, bin, and user Delete buttons are hidden for non-admins and the delete functions, Clear Log, and Commission Now each check the Admin permission and log the action. Deleting a bin removes the bin only; item stock and totals stay the same.
- **Cadet check-out / check-in:** each cadet card has **Check Out** and **Check In**. Check Out asks for barcode, `issued` or `borrowed`, and quantity. Check In lists the cadet's gear, returns all or part of the quantity to its bin and item stock, and removes the record when fully returned. Issued and borrowed records are tagged and shown on the cadet card. Bin actions also offer "Issue to cadet" and "Borrow to cadet".
- **SHIPMENT IN mode:** new scanner mode button. Scans add +1 to stock and bin contents, log `SHIPMENT IN`, and save the optional shipment / PO / packing slip reference in the log Notes column. The shipment panel has **+ Add Shipment Item** and **+ Add Shipment Bin** buttons for first setup and future shipments. Scanning a new barcode opens the item form in shipment mode; saving adds the quantity, adds it to the named bin (creating the bin if needed), and logs `SHIPMENT IN` and `SHIPMENT BIN`.
- **Scanner IN / OUT = cadet turn-in / check-out:** IN is now **+ IN · Turn In** and OUT is **- OUT · Check Out**. Pick a cadet, pick Issued or Borrowed, and set quantity in the scanner panel. OUT removes stock from the bin and item total, creates the cadet issued/borrowed record, and logs the cadet, bin, operator, and time. IN returns stock to its bin and item total, reduces or removes the cadet record, and logs the cadet, bin, operator, and time.
- **Cadet AS level filter:** Cadets tab now has the same Amazon-style filter sidebar on desktop and slide-over drawer on smaller screens. It filters by AS 100, AS 200, AS 300, AS 400, and No AS level.
- **Log operator:** every new movement log entry stores and shows `operator`, `role`, and optional `notes`. The History table now has **By** and **Notes** columns. Older entries show `—` for the operator. Check-in notes read like: `Turned in (borrowed) by [cadet] into bin [bin]; serviced by [operator]; qty 1`. Check-out notes read like: `Check out (issued) to [cadet] from bin [bin]; serviced by [operator]; qty 1`.
- **Permissions are enforced in code** in the action functions as well as hidden in the UI.

**Important limitation:** this login runs in the browser only (GitHub Pages is static). It stops casual access and separates roles on one device, but a user with browser developer tools can read or edit `localStorage`. For real security, move login and data to a PHP/MySQL backend with server-side sessions, `password_hash()` / `password_verify()`, prepared statements, HTTPS, CSRF tokens, and permission checks on every endpoint. That backend is not built yet.

**Check status:** JavaScript syntax passes. Browser tests passed for LRS login, Cadet read-only UI, Admin tab and user creation, admin-only delete guard, cadet borrow check-out, shipment receive with reference, and check-in back to stock. Operator and notes were present in the stored log entries.

### N. Full UI and performance overhaul

**User request:** Do a complete overhaul to make the site run smooth and efficiently, clean up the UI, and add quality-of-life features.

**Implemented in `index.html` (December 20, 2026):**

- **Visual design:** Rounded cards, consistent spacing, soft shadows, clearer headings, readable product cards, larger touch targets, and a cleaner navy/orange theme. Mobile header navigation scrolls sideways and cards become one column for easier reading.
- **Render batching:** `scheduleRender()` groups redraws into one animation frame. `saveExtended()` now saves and schedules one redraw instead of each action drawing cadets, bins, and history several times. `renderHistory` and `renderCadets` only draw the rows that match the current search.
- **Search and cache:** Inventory and cadet searches are debounced by 100 ms. Item search text and size-filter data are cached and cleared when data is saved. The movement log keeps the latest 500 entries in memory and storage.
- **Inventory:** Clear-search button, searched result count, stock pills colored green/red.
- **Cadets:** Name/ID/AS level search box. **Check Out** and **Check In** on a cadet card now open the Scanner with that cadet and mode ready, instead of using browser pop-up prompts. Gear details show the checkout date.
- **Bins:** Add Bin and Add Shipment Bin now use a modal form with an auto-suggested bin barcode. New bins are logged (`ADD BIN` or `SHIPMENT BIN`).
- **History:** Search box, filtered entry count, and **Export CSV** for the filtered log.
- **Modals:** Close × buttons, click-outside-to-close, and Escape support for item, cadet, and bin dialogs.
- **Login and feedback:** Show/Hide password button, toast messages for completed actions, clearer mode help text, and keyboard shortcut `/` to focus the search box on Inventory, Cadets, Bins, or History.
- **Check status:** JavaScript syntax passes. Browser tests passed for login, password toggle, inventory search and clear, cadet search and AS filter, cadet-card Check Out/Check In jump to Scanner, scan check-out and check-in stock updates, bin modal add, shipment bin/item add, history search, admin-only controls, and no console errors. Desktop and mobile layouts were checked with screenshots.

### O. Movement log filters and lookup logging

**User request:** Let the log filter by cadet name, item, and other fields. Do not log lookups; log only IN, OUT, and shipments.

**Implemented in `index.html` (December 20, 2026):**

- **Lookups are not logged:** LOOKUP scans only show the item in the scanner status box. `addLog` ignores any `LOOKUP` action, and old `LOOKUP` rows are dropped when saved data loads.
- **Log filters:** the History tab has the same filter sidebar on desktop and slide-over drawer on smaller screens as Inventory and Cadets, with an active-filter badge, Clear all, and Done.
  - **Action:** actions found in the log (`RETURN`, `ISSUE`, `BORROW`, `SHIPMENT IN`, `BIN IN`, `BIN OUT`, `SHIPMENT BIN`, and admin actions when present).
  - **Cadet:** cadet names from check-out and check-in entries.
  - **Item:** item names from the log.
  - **Processed by:** the operator name from the `By` column.
  - Each group is multi-select (OR inside a group), and groups combine with AND. Cadet and Item lists scroll when long.
  - Search and filters combine. The entry count and **Export CSV** use the filtered rows.
- **Log rows store `item` and `cadet` fields** for new entries; older entries derive the cadet from the `Item → Cadet` / `Item ← Cadet` name or the notes text.
- **Help text** above the log says lookups are not logged.
- **Check status:** JavaScript syntax passes. Browser tests passed for lookup not logging, check-out/check-in logging with cadet and item fields, log filters by cadet, item, action, and operator, Clear all, export count, and console with no errors.

### P. Follow-up improvement batch

**User request:** Review the app, suggest the most valuable follow-up ideas, implement what works in the static app, and list what still needs the user.

**Implemented in `index.html` (December 20, 2026):**

- **Full backup and restore (Admin tab):** Download Backup saves one JSON file with items, bins, cadets, checked-out gear, the log, the archive, and portal accounts (password hashes included; keep it private). Restore Backup replaces all app data after a confirm, then reloads. A Last backup note shows the time, and Admin gets a reminder when no backup exists or the last one is over 7 days old. The time is stored under `barcodeOps_backup_v1`.
- **Commissioning archive:** Commissioning (automatic sweep or Commission Now) now saves the cadet and their checked-out gear to `barcodeOps_archive_v1` before deleting active records. Entries show in the Admin tab (Commissioning Archive) with commission date, archived time, expiry date, and gear rows. Records expire 365 days after the commission date and are purged on load, every minute, and after a restore. If the archive write fails, the cadet is not removed.
- **Stock check (Bins tab):** Lists items whose total differs from bin totals, bins holding barcodes no longer in inventory, and stock that is not in any bin. Fix buttons: Set item to bin total, Set bins to item total, Remove from bins. Every fix is logged. Item edits now keep bin counts in step (quantity difference and location moves). Delete Item is blocked while gear is checked out and removes the barcode from all bins. Shipment scans create a bin for the item location when it is missing.
- **LRS commission guard:** LRS users can no longer commission a cadet by setting a past commission date in Edit Cadet or in a cadet CSV import. Only Admin can set a commission date on or before today. The automatic sweep still removes cadets when their date arrives.
- **Who has an item and printable cadet gear list:** Inventory cards show Out to cadets: N and a Checked out to line in Details (cadet, quantity, issued/borrowed, due date). Cadet cards with gear have a Print Gear List button. The print sheet shows a Det 842 header, cadet info, item rows, total units, and signature lines.
- **Log date range and real timestamps:** New log rows store `ts` (milliseconds). History filters now include From and To date inputs. Old rows fall back to parsing the printed time. Clear all resets the dates.
- **Undo Last Scan:** After a shipment, check-out, or check-in scan, the Scanner shows the last change with an Undo Last Scan button. Undo restores items, bins, issued records, and the log to the state before that scan.
- **Borrowed gear due dates and overdue list:** The Scanner has a Due (borrowed) date. Borrowed records show the due date on cadet cards and inventory holders. The Cadets tab shows an Overdue borrowed gear list and OVERDUE pills.
- **Transfer between bins:** Bin detail has Move to another bin. It moves stock in one step, leaves the item total unchanged, and logs one TRANSFER row.
- **Quantity per shipment scan:** SHIPMENT mode has Qty per scan (default 1). One scan adds that quantity to the item and its bin.
- **Password change:** Every user has a Password button in the header to change their own password. Default accounts, users added by Admin, and users reset by Admin are asked to set their own password at next sign-in (`mustChangePassword`).
- **Low-stock alerts:** The Item modal has a Low-stock alert field. Inventory cards show a LOW STOCK pill when available is at or below that number, and a Low stock (N) button filters to those items. `minQty` is included in inventory CSV export/import (aliases: minqty, min, reorder, reorderlevel, lowstock, lowstockalert, threshold, alertat).
- **Offline app and home-screen icon:** Added `manifest.webmanifest`, `sw.js`, and `icon-180.png`, `icon-192.png`, `icon-512.png`. The service worker caches app files and library files, tries the network first, and falls back to cache. Added theme-color, manifest, and apple-touch-icon links.

**Still not built (needs the user):** shared online database and real server-side login. Static GitHub Pages cannot run PHP/MySQL. The user needs to choose a host (for example Supabase or a PHP+MySQL web host) and provide the project URL and keys before this can be wired.

**Check status:** JavaScript and service worker syntax pass. Browser tests passed for password change, low-stock pill/filter, shipment quantity with bin auto-create, undo for shipment and check-out, borrowed due date, overdue list, print sheet content, check-in, transfer, stock check and all three fixes, item edit bin sync, delete guards, admin archive and expiry purge, LRS commission guard in form and CSV import, date range filter, full backup file contents, restore through the file input, and offline reload through the service worker. Desktop and mobile layouts were checked with screenshots. Real camera scanning and a real iPhone print/install flow were not tested in this environment.

### Q. Two-way Google Sheet sync and check-out cart

**User request:** Connect a Google Sheet as a two-way database. The sheet format is the master and must not be destroyed. Det 842 has about 300 people and low daily transactions. Change check-out so the user selects a cadet, scans items into a cart, and presses Check Out All; the sheet updates only then.

**Implemented in `index.html` and `google-sheet/` (December 21, 2026):**

- **Apps Script backend (`google-sheet/Code.gs`):** Bound to the spreadsheet. `doGet` serves `ping` and `getAll`; `doPost {action:"apply", ops}` applies a validated batch under `LockService`. Ops: `upsertItems`, `deleteItems`, `upsertBins` (replaces one bin's rows), `deleteBins`, `upsertCadets`, `deleteCadets`, `upsertIssued`, `deleteIssued`, `appendLogs` (dedupes on Log ID), `deleteLogs`, `clearLogs`. Token check uses `SHARED_TOKEN` (must be changed from `CHANGE_ME`). POST uses `Content-Type: text/plain` JSON to avoid a CORS preflight.
- **Header-driven, format safe:** Readers find each field by the row 1 header name (aliases for Item Master style sheets, including an `Available`/`Avalible` qty fallback). Writes touch only mapped columns; headers, column order, formatting, extra columns, and formulas are kept. Formula cells in mapped columns are skipped and reported as warnings. Rows are cleared with `clearContent()` and formulas restored; rows are never deleted. Menu **Barcode Ops → Create starter tabs** creates only missing tabs. Sheet time zone is used for timestamps. Rows with blank IDs get stable fallback IDs and are filled on write.
- **Two-way sync in the app:** A persisted base snapshot (`barcodeOps_sheet_base_v1`) of the last synced tables is compared with current data. `saveData()` queues a debounced (700 ms) push of only the changed rows. Pulls run on sign-in, every 60 s, on `online`, and on the header **Sheet** button or Admin **Sync Now**. A pull is skipped while local changes are pending. The sheet is treated as truth on pull. Log deletions go through extra ops (`deleteLogs` on undo, `clearLogs` on Clear Log). Users and the archive stay local. Restore Backup is blocked while connected. Logs stay capped at 500 in the app; the sheet keeps all rows. Config lives in `barcodeOps_sheet_v1` (Admin-only inputs). The header chip shows Synced, Waiting to sync, Not synced, or Syncing, and retries the push on click. A failed push keeps the change locally and sets the pending flag.
- **Check-out cart:** In OUT mode, scans call `addItemToCart()` and collect lines in `checkoutCart` (saved at `barcodeOps_cart_v1`). Stock, bins, issued records, logs, and the sheet do not change during scanning. The cart panel shows the cadet, lines, unit count, Remove buttons, Clear Cart, and Check Out All. Stock and bin limits are checked on each scan and again before checkout. Changing the cadet with a non-empty cart asks to clear it. **Check Out All** calls `cartCheckout()`, which checks every line, takes stock, adds issued rows with IDs (`iss-…`), writes ISSUE/BORROW log rows with IDs (`log-…`), clears the cart, then pushes immediately and shows “Google Sheet updated.” or a retry message. Sign-out clears the cart. IN mode check-in is unchanged and pushes through the normal diff.
- **Docs:** `google-sheet/README.md` has setup steps, the deploy update steps, the sheet format, sync behavior, limits, and the security note that the token is stored in each browser.

**Still needs the user:** Create the sheet, paste `Code.gs`, set `SHARED_TOKEN`, deploy the Web App (Execute as: Me; Access: Anyone), copy the `/exec` URL, then connect in Admin → Google Sheet Sync.

**Check status:** `Code.gs` and the inline app script pass `node --check`. Backend tests passed against a local fake Apps Script runtime (30 tests: token, header-driven reads with shuffled and extra columns, Item Master qty fallback, upserts and deletes for all tables, formula protection, blank-ID matching, retry idempotence, batch validation, starter tabs). Browser tests against a local mock Web App passed for connect and initial pull, cart add/accumulate/remove/clear/shortage/cadet-change confirm, Check Out All (one POST, sheet rows for Items, Bins, Issued, Logs; formulas and extra columns intact; cart cleared), sheet edit to app pull (new item, new cadet, changed qty), check-in, undo, shipment debounce push, LOOKUP regression, add/delete item push (`upsertItems` append and `deleteItems` clear), and failed push with “Sheet: Not synced” then retry via the header chip. Desktop and 390 px mobile screenshots of the cart and Admin card were checked. A real Google Apps Script deployment was not tested.

**Fix: new items did not load from the sheet (December 21, 2026):**

- **User report:** "the sheet is kinda syncing but its not loading all of the new items." The user shared the sheet link. The sheet has two item tabs: `Sheet1` holds 33 items (ITM-001 to ITM-033, including the 16 new rank items in rows 19-34), and `Items` holds the 17 older items. `Sheet1` also has extra columns after the item fields: `Sizes Available`, `Category`, `Total Owned`, `Currently Out`, `Use Status`, `Avalible (raw)`. The backend read and wrote only the tab named `Items`, so the new rows on `Sheet1` never loaded and app pushes went to the wrong tab.
- **Backend fix (`google-sheet/Code.gs`):** new `findItemsSheet_` picks the items tab for reads and writes: the tab with the most valid item rows (barcode and name); `Items` wins a tie; the `Bins`, `Cadets`, `Issued`, and `Logs` tabs are never picked. `readItems_`, `validateOps_`, `upsertItems_`, and `deleteItems_` use this tab. `getAll` returns `meta.itemsTab`. `createStarterTabs` does not add an `Items` tab when the sheet already has an items table.
- **App (`index.html`):** the connect and sync messages show the items tab name (for example `items tab "Sheet1"`).
- **Docs:** `google-sheet/README.md` explains the auto-picked items tab and the Item Master-style columns.
- **User action:** paste the new `Code.gs` in Apps Script and deploy a **New version** of the Web App, then press the Sheet button in the app. Keep all new items on `Sheet1`; the old `Items` tab is ignored and can be deleted.

**Check status:** `Code.gs` ran against a local fake Apps Script runtime loaded with the real workbook data (24 checks passed): `getAll` picked `Sheet1` and returned all 33 items with extras, warnings empty; pushes updated and appended rows on `Sheet1` only and kept the headers and extra columns; deletes cleared `Sheet1` rows; `Items` was not touched; starter tabs skipped `Items` when `Sheet1` has items; tie and excluded-tab rules passed. Inline app script passes `node --check`. A real Apps Script redeploy was not tested here because only the user can deploy it.

**Fix: hard rank rows were skipped because of repeated barcodes (December 21, 2026):**

- **User report:** "the hard ranks i added to the sheet is not going to the site or filtering check whats up". By then the user had moved all items into the `Items` tab and removed `Sheet1`. The `Items` tab has 49 rows: rows 27-34 (ITM-026 to ITM-033) Soft Ranks Female, rows 35-42 (ITM-034 to ITM-041) Soft Ranks Male, and rows 43-50 Hard Ranks that repeated barcodes ITM-034 to ITM-041. `readItems_` skips a row whose barcode is already used on an earlier row, so the 8 hard rank rows never loaded (41 items loaded, one warning). Barcode is the item key used for scanning and checkouts, so two items cannot share it.
- **Backend (`google-sheet/Code.gs`):** the duplicate-barcode warning now names the skipped barcodes and sheet row numbers (up to 12) and tells the user to give every item its own barcode.
- **App (`index.html`):** a manual sync that has warnings now shows the first warning in a red toast, so skipped rows are visible right away.
- **Docs:** `google-sheet/README.md` has a note on duplicate barcodes.
- **Sheet fix (user):** change the barcodes in `Items` rows 43-50 to unique values, for example ITM-042 to ITM-049. Then press the Sheet button. No code change is needed for the items to load.
- **Check status:** `Code.gs` ran against the current `Items` tab data (13 checks passed): current sheet loads 41 items and warns `8 Items row(s) were skipped ... ITM-034 (row 43), ..., ITM-041 (row 50)`; with rows 43-50 given test barcodes ITM-042 to ITM-049 it loads 49 items with no warnings and the 8 hard ranks come in as Type Dress and Item Type Hard Ranks; a push on ITM-042 updated row 43 and left row 35 (ITM-034, male soft rank) alone. `Code.gs` and the inline app script pass syntax checks. The real Apps Script deploy and live site were not tested here.

**Feature: one item can have more than one uniform (December 21, 2026):**

- **User request:** "can i assign dress and ocp to one item" then "yes change and push".
- **App (`index.html`):** the `Type` value can hold one or more uniforms, comma-separated in chart order, for example `Dress, OCP`. New helpers: `matchUniforms` finds uniform words in text, `uniformListFromText` turns text into a list (unknown text becomes `Other`, empty stays empty), `normalizeTypeValue` returns the comma-separated text, `itemUniforms` uses the stored value or else `autoTypes` (replaces `autoType`), and `primaryUniform` picks the main uniform (priority `OCP`, `PT`, `Dress`, `Other`). `itemTags` returns `types` (array) and `type` (text for show). `migrateLegacyItem` normalizes any non-empty `type`.
- **Filter:** an item matches the Uniform filter when any of its uniforms is selected. An item with `Dress, OCP` shows under `Dress`, under `OCP`, and once under both. Stock, bins, checkouts, and the sheet row stay one record.
- **Auto item category:** `autoItemType` uses the main uniform, so single-uniform items classify as before. A rank item is plain `Ranks` only when it is OCP-only; adding `Dress` lets the soft/hard rank name rules apply.
- **Parent categories:** `itemCategories` checks every uniform in the list, so `Dress, OCP` gets the parent matches (Accoutrements, Patches, CWG) of both uniforms.
- **Product cards:** one Uniform pill shows for each uniform.
- **Add/Edit Item:** the Uniform drop-down is now four checkboxes: `Dress`, `OCP`, `PT`, `Other`. Check one or more. Leave all empty to get the uniform from the name. Opening a saved item checks its saved uniforms.
- **Sheet sync:** the `Type` cell holds the same comma-separated text (for example `Dress, OCP`). No `Code.gs` change is needed; the script copies the cell text. Sheet pulls normalize the text to chart order. CSV export and import use the same `type` column.
- **Docs:** `google-sheet/README.md` has a "Uniforms" note.

**Check status:** Inline app script passes `node --check`. Logic checks passed for parsing ("OCP, Dress" -> "Dress, OCP", "Blues" -> "Dress", unknown -> "Other", empty -> ""), multi-uniform filter matching, parent categories for each uniform, rank category rules, and unchanged auto-detection for the 50 rows of the current `Items` tab. The live Apps Script and live sheet were not tested here.

---

## 3. App Versions / Work Described During the Project

The following filenames and version purposes were used in the conversation:

| File / version | Purpose and changes described |
|---|---|
| `barcode-ops-fixed.html` | Camera-selection fix for iPhone Safari; rear-camera preference and permission-first enumeration. |
| `barcode-ops-redline.html` | Expanded scanner behavior, red laser line, barcode format support, wider scan region, duplicate cooldown, unknown-barcode Quick-Add, history refresh. |
| `barcode-ops-command-center.html` | Expanded command-center version described as including Scanner, Inventory, Cadets, Bins, Archive, History, and Generator tabs, plus camera fixes and preloaded barcode aliases. |
| `index.html` | Intended GitHub Pages deployment filename. |

**Status caution:** The conversation described these files and features as produced, but this handoff does not independently verify that every listed feature is present, complete, or tested in the latest downloadable HTML. Inspect the actual latest HTML before treating this handoff as proof of implementation. The user confirmed the iPhone camera fix worked; the later full command-center workflow was described as ready for local testing.

### Features described for the expanded command center

- Tabs: Scanner, Inventory, Cadets, Bins, Archive, History, Generator.
- Cadet roster and commissioning dates.
- Commissioning archive with 365-day retention.
- No return-to-stock for equipment retained by commissioned cadets.
- Unique bin barcodes and bin detail views.
- Stock adjustments and equipment issuance from a bin.
- Preloaded Uniform, Necktie, and Men's 9D Shoes catalog items.
- Storage key was described as `barcodeOps_items_v3`.
- CSS selector typo and incomplete modal/script/event-listener wiring were described as fixed.

---

## 4. Suggested Data Model

The following is a practical structure for implementing and validating the requirements. It is a design recommendation, not a claim that every field already exists in the current HTML.

### Items

- `itemId` — stable internal catalog ID.
- `name`
- `nsn` — optional primary military/catalog identifier.
- `description`
- `category`
- `size` / `variant`
- `barcodes[]` — primary barcode and aliases.
- `active`
- Optional image / notes.

### Bins

- `binId` — stable unique ID.
- `name` / `label`.
- `barcode` — unique bin barcode.
- `location` / `description`.
- `active`.

### Bin stock

- `binId`
- `itemId`
- `quantity`
- `updatedAt`

A bin-stock record should be the source for the quantity of a given item in a given bin, or be reconciled against the movement log if the app uses a ledger-first design.

### Cadets

- `cadetId` — stable internal ID.
- `name` and required roster fields.
- `commissioningDate`
- `status` — active / commissioned.
- `createdAt`
- `updatedAt`

### Issuance / assignment

- `issueId`
- `cadetId`
- `itemId`
- `binId` (where the equipment was issued from, if known).
- `quantity`
- `issuedAt`
- `status` — active assignment / returned / retained on commissioning.
- `returnedAt` (when applicable).

### Movement history

- `transactionId`
- `type` — IN / OUT / ADJUST / ISSUE / RETURN / COMMISSION.
- `itemId`
- `binId`
- `quantity`
- `cadetId` (when applicable).
- `timestamp`
- `notes`
- `operator` (if supported).

History should be append-only in normal use. Corrections should be represented as additional adjustment transactions rather than silently rewriting old movements.

### Commissioning archive

- `archiveId`
- `cadetId`
- `cadetSnapshot`
- `issuedEquipmentSnapshot[]`
- `relatedTransactions[]`
- `commissioningDate`
- `archivedAt`
- `expiresAt` — commissioning date plus 365 days.
- `archiveStatus`

The archive should not be included in active stock calculations.

---

## 5. Inventory Accounting Rules

To keep the numbers true:

- **Available stock** means stock physically available for issue in active bins.
- **Issued / assigned stock** means equipment currently assigned to active cadets, if the app tracks it separately.
- **Commissioned / retained stock** means equipment retained by a commissioned cadet and no longer tracked as active detachment inventory.
- **Archived records** are historical records only; they do not contribute to active quantity totals.
- An issue should reduce available stock once.
- A return should increase available stock once, into the appropriate bin.
- A commissioning event should close active assignments and classify the equipment as retained; it must not return it to stock.
- A commissioning event must not double-decrement stock already reduced during issuance.
- A repeated commissioning run must be idempotent: it must not create duplicate archive entries or repeat inventory adjustments.
- A failed archive write must not delete the active cadet or assignment.

The UI should make it clear whether a displayed number is available stock, active issued quantity, or total active detachment inventory.

---

## 6. Current Architecture and Known Limitations

### Current storage approach

The app has been described as using browser `localStorage`.

Implications:

- Data is stored separately in each browser/device.
- A PC and iPhone do not automatically share updates.
- Clearing browser/site data can remove locally stored app data.
- Export/import can transfer data manually, but it is not real-time synchronization.
- Browser-only commissioning and archive cleanup can run when the app is opened, not reliably at a scheduled time while it is closed.

### Multi-device / shared database

The user put Google Sheets integration on the back burner. Do not make Google Sheets integration the immediate next task unless the user brings it back.

A shared backend such as Firebase or Supabase could later support:

- Shared inventory across PC and iPhone.
- Multi-user access.
- Centralized transaction history.
- Server-side commissioning processing.
- Scheduled archive expiration and purge.
- Role-based access and backups.

No shared backend has been confirmed as implemented.

### Client-side role login

`index.html` now has an Admin / LRS / Cadet login portal backed by browser storage. It is not secure against a user with developer tools or access to the device. A PHP backend would be needed for real accounts: server-side sessions, hashed passwords, permission checks on each request, CSRF protection, HTTPS, and a shared database. GitHub Pages cannot run PHP files.

---

## 7. Deployment and Troubleshooting Checklist

1. Confirm the latest HTML file contains all intended features.
2. Save/copy the deployable file as `index.html`.
3. Commit it to the repository's `main` branch.
4. Confirm GitHub Pages is configured to publish the correct branch/folder.
5. Confirm HTTPS is enabled.
6. Wait for deployment to complete.
7. Open the HTTPS Pages URL in Safari on iPhone.
8. Grant camera permission when prompted.
9. Start the scanner and verify the rear camera is selected.
10. Test a known item barcode, an unknown item barcode, and a bin barcode.
11. Test `IN`, `OUT`, and `LOOKUP` behavior.
12. Test issuing equipment to a cadet from a bin.
13. Test a cadet with a commissioning date that is due.
14. Confirm the cadet disappears from the active roster and is moved to the archive.
15. Confirm commissioned equipment is not returned to available stock and does not appear in active inventory totals.
16. Confirm archive records expire after 365 days.
17. Test duplicate scans and repeated commissioning processing.
18. Export a backup before significant data migration or testing.

### iPhone camera troubleshooting

- Start camera permission flow from a user tap.
- Prefer a rear camera; do not assume the first enumerated camera is rear-facing.
- If a rear multi-lens option fails, try another rear camera option.
- If the deployed UI appears stale, wait for Pages deployment and reload/clear site cache.

---

## 8. Testing Scenarios

At minimum, test these scenarios before relying on the app:

### Barcode and scanner

- Known item barcode resolves to the correct item.
- Each configured alias resolves to the same item.
- Unknown barcode opens Quick-Add and pauses scanning.
- Saving Quick-Add updates inventory and history.
- Rapid duplicate scans do not create duplicate transactions.
- iPhone selects and starts the rear camera.
- Bin barcode opens the correct bin, not an item record.

### Bin and inventory

- Adding stock to a bin increases that bin's item quantity.
- Removing stock decreases the correct bin quantity.
- A bin can contain multiple item types.
- An item can be located in more than one bin if supported.
- Issuing an item from a bin decreases that bin's available quantity.
- Inventory totals reconcile with bin quantities and active assignments.

### Cadet issuance and commissioning

- Issuing gear records cadet, item, quantity, date, and source bin.
- Returning gear restores quantity to the correct bin.
- Commissioning a cadet does not return retained equipment to stock.
- Commissioning does not double-decrement available stock.
- The cadet and their active assignments are removed from active views.
- A separate archive entry is created with the correct commissioning date.
- Re-running the due-commissioning process does not duplicate archive entries.
- An archive-write failure does not delete the active records.

### Archive expiration

- An archive entry remains available before its expiration date.
- An entry becomes eligible for purge after 365 days.
- Expired records are purged from the archive.
- Purging archive records does not change active inventory quantities.
- Archived data is excluded from active roster and inventory totals.

---

## 9. Next Steps / Outstanding Work

1. Inspect the actual latest HTML file and verify what is implemented versus only described.
2. Consolidate the camera-fixed, scanner, inventory, cadet, bin, archive, and history features into one tested `index.html`.
3. Confirm the static red scan line and the product-card Inventory layout.
3a. Check the Inventory item-category detection (`autoItemType`) against new inventory imports, especially CWG items, Patches leaves, and items without a clear name.
4. Validate the item-barcode / bin-barcode distinction end to end.
5. Verify commissioning and archive accounting, especially no double-decrement and no return-to-stock.
6. Add or confirm a clear archive access method that stays separate from active screens.
7. Test 365-day expiration and idempotent cleanup.
8. Keep Google Sheets integration deferred.
9. Consider a shared backend and server-side scheduled cleanup later if multi-device synchronization or reliable background processing is required.

---

## 10. Quick Reference — Final User Decisions

- Use existing uniform/equipment barcodes where possible and support aliases.
- Keep NSN/catalog identity separate from barcode aliases.
- iPhone scanner must use the rear camera reliably.
- The scanner red line should be static.
- Inventory should use a clean, Amazon-like product-card layout.
- Inventory filters must follow the category chart: Dress, OCP, and PT, with item categories and gender.
- A `CWG` filter must show CWG items from Dress, OCP, and PT.
- Keep the History tab.
- Use one barcode for an item and a separate unique barcode for each bin.
- Scanning a bin barcode opens that bin and its contents.
- Bin workflows must support adding/removing stock and recording cadet recipients when issuing.
- Track cadets and their commissioning dates.
- When the commissioning date is reached, remove the cadet and their issued items from active data.
- Commissioned cadets keep the equipment issued to them; it is not returned to available stock.
- Commissioned equipment must not inflate active inventory numbers.
- Preserve records separately in a deep/restricted archive for a maximum of 365 days.
- Purge archive records after the one-year limit.
- Archive successfully before deleting active records.
- Google Sheets integration is on the back burner for now.
