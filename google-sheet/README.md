# Google Sheet sync — setup guide

Barcode Ops can use a Google Sheet as a two-way database. The app and the sheet share the same data:

- **Sheet to app:** When you change a cell in the sheet, the app loads the change on the next sync.
- **App to sheet:** When you check out, check in, receive a shipment, or edit data in the app, the app writes the change to the sheet.

The sheet format is the master. The script reads columns by the header names in row 1 and never changes headers, column order, formatting, formulas, or extra columns.

The backend is one Google Apps Script file: `google-sheet/Code.gs`. It is free and needs no other account.

---

## 1. Set up the sheet (one time)

1. Open your Google Sheet, or create a new one.
2. In the sheet, click **Extensions → Apps Script**.
3. Delete the sample code, paste all of `google-sheet/Code.gs`, and click **Save**.
4. Find this line near the top of the code:

   ```js
   const SHARED_TOKEN = "CHANGE_ME";
   ```

   Replace `CHANGE_ME` with a long secret word or phrase of your choice (letters and numbers, no spaces). Keep the quotes. Click **Save**.
5. Reload the Google Sheet tab. The menu **Barcode Ops** now appears.
6. If the sheet is new or empty, click **Barcode Ops → Create starter tabs**. This adds the tabs `Items`, `Bins`, `Cadets`, `Issued`, and `Logs` with the standard headers. Tabs that already exist are not touched. If the sheet already has an items table on another tab (a tab with `Barcode` and `Name` headers, such as `Sheet1`), no `Items` tab is added.
7. Put your data in the tabs (see "Sheet format" below). Rows with data can start at row 2. Keep all item rows on one tab.

## 2. Deploy the Web App (one time)

1. In the Apps Script editor, click **Deploy → New deployment**.
2. Click the gear icon and select **Web app**.
3. Set these values:
   - **Execute as:** Me
   - **Who has access:** Anyone
4. Click **Deploy** and allow the permissions the script asks for.
5. Copy the **Web app URL**. It ends with `/exec`.

**After you change the code in `Code.gs`:** click **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. The `/exec` URL stays the same.

> "Anyone" only means the URL can be opened without a Google sign-in. Every request still needs the secret word (`SHARED_TOKEN`). Without it, the script refuses the request.

## 3. Connect the app (one time on each device)

1. Open Barcode Ops and sign in as an Admin.
2. Open the **Admin** tab and find **Google Sheet Sync**.
3. Paste the Web App URL and the secret word (`SHARED_TOKEN`).
4. Click **Connect** and confirm the warning. The local data on this device is replaced by the sheet data.
5. The header now shows **Sheet: Synced**.

If the connection fails, read the error text in the card. Common causes: the URL does not end in `/exec`, access is not set to **Anyone**, or the secret word does not match.

---

## How sync works

| When | What happens |
| --- | --- |
| Sign-in | The app loads the sheet data. |
| Every 60 seconds | The app loads sheet changes and sends app changes. |
| Device comes back online | The app syncs. |
| Click **Sheet: Synced** in the header (any user) | The app syncs now. |
| Any app change (edit, shipment, check-in, undo, clear log) | The app sends only the changed rows about one second later. |
| **Check Out All** in the cart | The app sends the whole check-out at once, then shows **Google Sheet updated.** |

- Only changed rows are sent. The script validates the whole batch before it writes, so a bad batch changes nothing.
- If a push fails, the app keeps the change and shows **Sheet: Not synced** in the header. Click the Sheet button to retry.
- Before a push, the app checks whether a cell it must write holds a formula. It does not overwrite formulas. It shows a warning for each skipped cell.
- The app never deletes rows in the sheet. When data is removed, the script clears the cells of that row. Formulas on the row stay.

## Check-out cart

1. Open the **Scanner** tab and click **- OUT · Check Out**.
2. Select the cadet. Select **Issued** or **Borrowed** and set a due date for borrowed gear.
3. Scan each item barcode. Each scan adds one unit to the cart. Scan the same item again to add more. The cart has **Remove** on each line and **Clear Cart**.
4. The cart shows the cadet, the lines, and the unit count. Nothing changes yet: stock, bins, the log, and the sheet stay the same.
5. Click **Check Out All**. Now the app takes stock from the bins, adds the issued rows, writes the log rows, and updates the Google Sheet in one batch.

Notes:

- If the cart holds items for a cadet and you select a different cadet, the app asks to clear the cart first.
- A scan that would take more than the stock on hand is refused, and the cart does not change.
- The cart is saved on the device (`barcodeOps_cart_v1`). It survives a reload. Signing out clears it.
- Go to the cart's cadet in **Cadets** to see who holds the gear, or check **History** for the log rows.

## Sheet format

The `Bins`, `Cadets`, `Issued`, and `Logs` tabs are found by name. Each tab needs a header row in row 1. Column order is free: the script finds each field by its header name (not case-sensitive; spaces and punctuation are ignored).

The **items tab is picked for you**: the script uses the tab with the most item rows (a row with a barcode and a name). If two tabs have the same number of items, it uses the tab named `Items`. So a sheet that keeps its items on `Sheet1` works without changes. The chosen tab name shows in the app after each sync (for example `items tab "Sheet1"`). Reads and writes for items use that same tab. The `Bins`, `Cadets`, `Issued`, and `Logs` tabs are never picked for items.

Standard starter headers:

| Tab | Starter headers |
| --- | --- |
| Items | Barcode, Name, Size, Type, Gender, Item Type, Location, Qty, Min Qty, Aliases |
| Bins | Bin ID, Bin Name, Bin Barcode, Item Barcode, Qty |
| Cadets | Cadet ID, Name, AS Level, Commission Date |
| Issued | Record ID, Cadet ID, Cadet Name, Barcode, Item Name, Qty, Kind, Due Date, Issued At, Operator, Bin ID |
| Logs | Log ID, Time, Action, Code, Item, Cadet, Delta, Operator, Role, Notes |

Details:

- **One row per barcode.** Two item rows cannot share a barcode. The script keeps the first row and skips the later rows. The sync message names the skipped rows and barcodes, for example: `8 Items row(s) were skipped because the barcode is already used on an earlier row: ITM-034 (row 43), ...`. Give every item its own barcode, then sync again.

- **Uniforms.** The `Type` column holds the uniform: `Dress`, `OCP`, `PT`, or `Other`. One item can have more than one uniform. Write them with commas, for example `Dress, OCP`. The item then shows under each of those filters and keeps one stock count. Leave the cell blank to let the app get the uniform from the item name.

- **Items.** Qty is the on-hand count. The script also reads an existing `Available` (or `Avalible`) column if the sheet has no Qty header, as in the Item Master format. `Aliases` holds extra barcodes, separated by commas or new lines. A column named `Uniform` or `Category` counts as `Type`; `Item Name` or `Description` counts as `Name`. A tab in the Item Master format works as the items tab: `Item ID` counts as `Barcode`, `Item Name` as `Name`, and `Avalible` as `Qty`. Other headers (Notes, Total Owned, Currently Out, Avalible (raw), etc.) are left alone and kept in the app as extra fields.
- **Bins.** One row per bin/item pair. `Bin ID` is the app's bin ID (for example `bin-shelf-a1`). When the app updates a bin, it rewrites the rows for that bin with the current items.
- **Cadets.** `AS Level` can be `AS 200` style or plain `200`; the script writes the same style that is already in the column.
- **Issued.** One row per cadet checkout line. `Record ID` is the app's stable ID. If it is blank, the script matches the row by cadet, barcode, kind, and time, and fills the ID on the next write. `Kind` is `Issued` or `Borrowed`.
- **Logs.** New rows are appended at the bottom in time order. The sheet keeps all log rows. The app shows the newest 500 rows. `Time` and `Issued At` are written in the time zone of the spreadsheet.
- A row in the sheet that the app does not know (a new item, cadet, bin, or issued row added by hand) is loaded on the next sync. A row edited by hand overwrites the app value on the next sync. An empty ID cell gets an ID written by the app, so keep `Record ID` and `Log ID` if you plan to edit those tabs by hand.
- A cell in a column the app must write that holds a formula is skipped with a warning. Do not make Qty, Name, or other app columns into formulas if you want the app to update them.

## Limits and notes

- **Low volume.** Built for about 300 cadets and a small number of transactions a day. Each signed-in device that stays open asks the sheet for changes every 60 seconds.
- **Secret word is stored in the browser.** The Web App URL and the secret word are kept in localStorage on each device that connects. Anyone with both can read and write the sheet. Use a strong secret word and share it only with Det staff. To revoke access, change `SHARED_TOKEN` in the script, deploy a **New version**, and reconnect each device.
- **Local data stays local.** User accounts and passwords, the commissioning archive, and backup files do not go to the sheet. **Restore Backup** is blocked while the sheet is connected; click **Disconnect** first.
- **Last change wins.** If two devices change the same row before they sync, the last push wins.
- **Disconnect.** Clears the URL, secret word, and sync base from this device. The sheet is not changed. Local data stays on the device.
- **Tabs must exist.** `Bins`, `Cadets`, `Issued`, and `Logs` are needed, plus one items tab (any tab with Barcode and Name headers, or `Items`). If a tab is missing, sync stops with a message that names it. Run **Barcode Ops → Create starter tabs** in the sheet.

## Testing status

- `google-sheet/Code.gs` was tested against a local fake Apps Script runtime (reads with shuffled columns and extra columns, writes, formula protection, ID fallback, validation, starter tabs). It was also run against the Det 842 workbook data (33 items on `Sheet1` and the old 17-item `Items` tab): it picked `Sheet1`, loaded all 33 items, and sent item writes to `Sheet1` without touching the extra columns.
- The app sync and cart were tested in a browser against a local mock of the Web App (connect, cart add/remove/clear/shortage, Check Out All, check-in, shipment, sheet edit to app pull, undo, offline push failure and retry).
- **Not yet tested:** a real Google Apps Script deployment. Do the setup above and check that connect, a test check-out, and a test sheet edit work on your sheet. Use a copy of the sheet for the first test if you want to be safe.
