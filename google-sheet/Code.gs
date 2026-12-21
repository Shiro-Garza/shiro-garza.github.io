/**
 * Barcode Ops — Google Sheet sync backend (Google Apps Script)
 *
 * Paste this whole file into the Apps Script editor of your Google Sheet
 * (Extensions > Apps Script), set SHARED_TOKEN below, and deploy it as a Web App.
 * Setup steps are in google-sheet/README.md.
 *
 * Rules:
 * - The sheet is the boss. Columns are read from row 1 of each tab by header name.
 * - The script never changes headers, column order, formatting, or extra columns.
 * - Writes only touch the cells that belong to the columns listed in the tab's header row.
 * - Cells that hold formulas are never overwritten or cleared.
 */

const SHARED_TOKEN = "CHANGE_ME"; // Must match the token typed in the app Admin tab. Make up a long word or phrase.
const APP_NAME = "barcodeOps-sheet";
const API_VERSION = 1;
const LOG_LIMIT = 500;

// Starter tabs created by the "Barcode Ops > Create starter tabs" menu. Existing tabs are never touched.
const TABLES = {
  items: { tab: "Items", headers: ["Barcode", "Name", "Size", "Type", "Gender", "Item Type", "Location", "Qty", "Min Qty", "Aliases"] },
  bins: { tab: "Bins", headers: ["Bin ID", "Bin Name", "Bin Barcode", "Item Barcode", "Qty"] },
  cadets: { tab: "Cadets", headers: ["Cadet ID", "Name", "AS Level", "Commission Date"] },
  issued: { tab: "Issued", headers: ["Record ID", "Cadet ID", "Cadet Name", "Barcode", "Item Name", "Qty", "Kind", "Due Date", "Issued At", "Operator", "Bin ID"] },
  logs: { tab: "Logs", headers: ["Log ID", "Time", "Action", "Code", "Item", "Cadet", "Delta", "Operator", "Role", "Notes"] }
};

// Header names accepted for each field (compared as lowercase letters and digits only).
const ITEM_ALIASES = {
  barcode: ["barcode", "itemid", "itemcode", "code", "sku", "upc", "nsn", "niin"],
  name: ["name", "itemname", "item", "description", "itemdescription", "nomenclature"],
  aliases: ["aliases", "alias", "altbarcodes", "alternatebarcodes"],
  size: ["size", "itemsize", "sizesavailable"],
  type: ["type", "uniform", "uniformtype", "category"],
  gender: ["gender", "sex"],
  itemType: ["itemtype", "uniformitemtype"],
  location: ["location", "bin", "shelf", "storagelocation"],
  minQty: ["minqty", "minimumqty", "min", "reorder", "reorderlevel", "reorderpoint", "lowstock", "lowstockalert", "lowstocklevel", "threshold", "alertat"]
};
const QTY_AVAILABLE = ["available", "avalible", "avail", "onhand", "onhandqty", "instock", "qoh", "qtyinstock", "qtyonhand", "qtyavailable", "quantityonhand", "quantityavailable", "currentlyinstock"];

const BIN_ALIASES = {
  binId: ["binid"],
  binName: ["binname", "name", "location"],
  binBarcode: ["binbarcode", "bincode"],
  itemBarcode: ["itembarcode", "itemid", "itemcode", "barcode", "upc", "sku", "nsn"],
  qty: ["qty", "quantity", "count", "onhand", "stock"]
};
const CADET_ALIASES = {
  id: ["cadetid", "id", "utsaid", "studentid"],
  name: ["name", "cadetname", "cadet", "fullname"],
  asLevel: ["aslevel", "as", "level", "class", "asclass"],
  commissionDate: ["commissiondate", "commissioning", "commissioningdate", "commission", "graduationdate"]
};
const ISSUED_ALIASES = {
  id: ["recordid", "id", "issuedid"],
  cadetId: ["cadetid", "studentid", "utsaid"],
  cadetName: ["cadetname", "cadet"],
  barcode: ["barcode", "itembarcode", "itemid", "itemcode", "upc", "sku", "nsn"],
  itemName: ["itemname", "item"],
  qty: ["qty", "quantity", "count"],
  kind: ["kind", "type", "status"],
  dueDate: ["duedate", "due", "datedue"],
  issuedAt: ["issuedat", "issued", "dateout", "checkoutdate", "checkedout", "date"],
  operator: ["operator", "issuedby", "by", "servicedby"],
  binId: ["binid", "bin"]
};
const LOG_ALIASES = {
  id: ["logid", "id"],
  time: ["time", "date", "timestamp", "when", "datetime"],
  action: ["action", "event", "movement"],
  code: ["code", "barcode", "itemcode"],
  item: ["item", "itemname", "name"],
  cadet: ["cadet", "cadetname"],
  delta: ["delta", "change", "qty", "quantity"],
  operator: ["operator", "by", "user", "servicedby"],
  role: ["role"],
  notes: ["notes", "note", "details", "remarks"]
};

// ---------------------------------------------------------------- menu

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Barcode Ops")
    .addItem("Create starter tabs", "createStarterTabs")
    .addToUi();
}

// Adds only the tabs that do not exist yet. Existing tabs are left exactly as they are.
function createStarterTabs() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const existing = {};
  ss.getSheets().forEach(function (s) { existing[String(s.getName()).trim().toLowerCase()] = true; });
  // A sheet that already has an items table (for example a tab named "Sheet1" with Barcode and Name
  // headers) does not need a second, empty "Items" tab.
  let hasItemsTab = !!existing[TABLES.items.tab.toLowerCase()];
  if (!hasItemsTab) {
    ss.getSheets().forEach(function (s) {
      if (hasItemsTab) return;
      const t = readTable_(s);
      const cols = itemCols_(t.headerKeys);
      if (cols.barcode >= 0 && cols.name >= 0) hasItemsTab = true;
    });
  }
  Object.keys(TABLES).forEach(function (key) {
    const def = TABLES[key];
    if (key === "items" && hasItemsTab) return;
    if (existing[def.tab.toLowerCase()]) return;
    const sheet = ss.insertSheet(def.tab);
    sheet.getRange(1, 1, 1, def.headers.length).setValues([def.headers]).setFontWeight("bold");
  });
}

// ---------------------------------------------------------------- web endpoints

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const err = checkToken_(params.token);
    if (err) return jsonOut_({ ok: false, error: err });
    if (params.action === "ping") {
      return jsonOut_({ ok: true, data: pingData_() });
    }
    if (params.action === "getAll") {
      const lock = LockService.getScriptLock();
      if (!lock.tryLock(30000)) return jsonOut_({ ok: false, error: "The sheet is busy. Try again in a moment." });
      try {
        return jsonOut_({ ok: true, data: getAllData_() });
      } finally {
        lock.releaseLock();
      }
    }
    return jsonOut_({ ok: false, error: "Unknown action." });
  } catch (error) {
    return jsonOut_({ ok: false, error: errorText_(error) });
  }
}

function doPost(e) {
  try {
    let body;
    try {
      body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    } catch (error) {
      return jsonOut_({ ok: false, error: "The request body is not valid JSON." });
    }
    const err = checkToken_(body.token);
    if (err) return jsonOut_({ ok: false, error: err });
    if (body.action === "ping") return jsonOut_({ ok: true, data: pingData_() });
    if (body.action !== "apply") return jsonOut_({ ok: false, error: "Unknown action." });

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const tz = ss.getSpreadsheetTimeZone();
    const ops = body.ops || [];
    validateOps_(ss, ops);
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) return jsonOut_({ ok: false, error: "The sheet is busy. Try again in a moment." });
    try {
      const warnings = [];
      let applied = 0;
      ops.forEach(function (op) {
        switch (op.op) {
          case "upsertItems": applied += upsertItems_(ss, tz, op.rows || [], warnings); break;
          case "deleteItems": applied += deleteItems_(ss, tz, op.keys || []); break;
          case "upsertBins": applied += upsertBins_(ss, tz, op.rows || [], warnings); break;
          case "deleteBins": applied += deleteBins_(ss, tz, op.bins || []); break;
          case "upsertCadets": applied += upsertCadets_(ss, tz, op.rows || [], warnings); break;
          case "deleteCadets": applied += deleteCadets_(ss, tz, op.keys || []); break;
          case "upsertIssued": applied += upsertIssued_(ss, tz, op.rows || [], warnings); break;
          case "deleteIssued": applied += deleteIssued_(ss, tz, op.keys || []); break;
          case "appendLogs": applied += appendLogs_(ss, tz, op.rows || [], warnings); break;
          case "deleteLogs": applied += deleteLogs_(ss, tz, op.keys || []); break;
          case "clearLogs": applied += clearLogs_(ss); break;
        }
      });
      return jsonOut_({ ok: true, data: { applied: applied, warnings: warnings, serverTime: new Date().toISOString() } });
    } finally {
      lock.releaseLock();
    }
  } catch (error) {
    return jsonOut_({ ok: false, error: errorText_(error) });
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function checkToken_(token) {
  if (!SHARED_TOKEN || SHARED_TOKEN === "CHANGE_ME") return "Set SHARED_TOKEN at the top of Code.gs to your own secret word, then deploy a new version of the Web App.";
  if (String(token == null ? "" : token) !== String(SHARED_TOKEN)) return "Wrong shared secret word. Type the same word in the app Admin tab and in Code.gs.";
  return "";
}

function errorText_(error) {
  return String(error && error.message ? error.message : error);
}

function pingData_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return { app: APP_NAME, version: API_VERSION, title: ss.getName(), serverTime: new Date().toISOString() };
}

// ---------------------------------------------------------------- small helpers

function headerKey_(h) {
  return String(h == null ? "" : h).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findCol_(headerKeys, names) {
  for (let i = 0; i < names.length; i++) {
    const idx = headerKeys.indexOf(names[i]);
    if (idx !== -1) return idx;
  }
  return -1;
}

function slug_(text) {
  return String(text == null ? "" : text).trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function hashKey_(text) {
  const s = String(text == null ? "" : text);
  let h1 = 2166136261;
  let h2 = 5381;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619) >>> 0;
    h2 = (Math.imul(h2, 33) ^ ch) >>> 0;
  }
  return ("00000000" + h1.toString(16)).slice(-8) + ("00000000" + h2.toString(16)).slice(-8);
}

function columnLetter_(col) {
  let n = Number(col) || 0;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out || "?";
}

function timeKeyFromMs_(ms) {
  return ms ? String(Math.floor(Number(ms) / 1000)) : "";
}

function isoFromParts_(y, mo, d) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return "";
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return "";
  return y + "-" + ("0" + mo).slice(-2) + "-" + ("0" + d).slice(-2);
}

function isoDateFromText_(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text) return "";
  let m = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\D|$)/);
  if (m) return isoFromParts_(Number(m[1]), Number(m[2]), Number(m[3]));
  m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?:\D|$)/);
  if (m) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return isoFromParts_(year, Number(m[1]), Number(m[2]));
  }
  const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  m = text.match(/^([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (m) {
    const mo = months[m[1].slice(0, 3).toLowerCase()];
    if (mo) return isoFromParts_(Number(m[3]), mo, Number(m[2]));
  }
  return "";
}

// Parses a date or timestamp cell (Date object, ISO string, or readable text) into { ms, text }.
function parseTimestampValue_(value, tz) {
  if (value instanceof Date) {
    const ms = value.getTime();
    return { ms: ms, text: Utilities.formatDate(value, tz, "yyyy-MM-dd HH:mm:ss") };
  }
  const s = String(value == null ? "" : value).trim();
  if (!s) return { ms: 0, text: "" };
  let ms = 0;
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    ms = Date.parse(s);
  } else {
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (m) {
      try {
        ms = Utilities.parseDate(m[1] + "-" + m[2] + "-" + m[3] + " " + m[4] + ":" + m[5] + ":" + (m[6] || "00"), tz, "yyyy-MM-dd HH:mm:ss").getTime();
      } catch (error) {
        ms = 0;
      }
    }
    if (!ms) ms = Date.parse(s);
  }
  if (!isFinite(ms)) ms = 0;
  return { ms: ms, text: ms ? Utilities.formatDate(new Date(ms), tz, "yyyy-MM-dd HH:mm:ss") : s };
}

// ---------------------------------------------------------------- column maps

function itemCols_(headerKeys) {
  const cols = {};
  Object.keys(ITEM_ALIASES).forEach(function (field) {
    cols[field] = findCol_(headerKeys, ITEM_ALIASES[field]);
  });
  cols.qty = -1;
  let bestTier = 0;
  for (let i = 0; i < headerKeys.length; i++) {
    const key = headerKeys[i];
    if (!key || /size/.test(key) || /unit|uom|price|cost|value/.test(key) || /raw$/.test(key)) continue;
    if (ITEM_ALIASES.minQty.indexOf(key) !== -1) continue;
    let tier = 0;
    if (QTY_AVAILABLE.indexOf(key) !== -1) tier = 1;
    else if (/^(qty|quantity)(owned|total|count|stock)?$/.test(key)) tier = 2;
    else if (/^(count|stock|total|totalowned|inventory)$/.test(key)) tier = 3;
    if (tier && (!bestTier || tier < bestTier)) {
      bestTier = tier;
      cols.qty = i;
    }
  }
  return cols;
}

function binCols_(headerKeys) {
  const cols = {
    binId: findCol_(headerKeys, BIN_ALIASES.binId),
    binName: findCol_(headerKeys, BIN_ALIASES.binName),
    binBarcode: findCol_(headerKeys, BIN_ALIASES.binBarcode),
    itemBarcode: findCol_(headerKeys, BIN_ALIASES.itemBarcode),
    qty: findCol_(headerKeys, BIN_ALIASES.qty)
  };
  if (cols.qty < 0) cols.qty = findQtyCol_(headerKeys);
  return cols;
}

function cadetCols_(headerKeys) {
  return {
    id: findCol_(headerKeys, CADET_ALIASES.id),
    name: findCol_(headerKeys, CADET_ALIASES.name),
    asLevel: findCol_(headerKeys, CADET_ALIASES.asLevel),
    commissionDate: findCol_(headerKeys, CADET_ALIASES.commissionDate)
  };
}

function issuedCols_(headerKeys) {
  const cols = {};
  Object.keys(ISSUED_ALIASES).forEach(function (field) {
    cols[field] = findCol_(headerKeys, ISSUED_ALIASES[field]);
  });
  return cols;
}

function logCols_(headerKeys) {
  const cols = {};
  Object.keys(LOG_ALIASES).forEach(function (field) {
    cols[field] = findCol_(headerKeys, LOG_ALIASES[field]);
  });
  return cols;
}

function findQtyCol_(headerKeys) {
  let bestTier = 0;
  let best = -1;
  for (let i = 0; i < headerKeys.length; i++) {
    const key = headerKeys[i];
    if (!key || /size/.test(key) || /unit|uom|price|cost|value/.test(key) || /raw$/.test(key)) continue;
    let tier = 0;
    if (QTY_AVAILABLE.indexOf(key) !== -1) tier = 1;
    else if (/^(qty|quantity)(owned|total|count|stock)?$/.test(key)) tier = 2;
    else if (/^(count|stock|total|totalowned|inventory)$/.test(key)) tier = 3;
    if (tier && (!bestTier || tier < bestTier)) {
      bestTier = tier;
      best = i;
    }
  }
  return best;
}

// ---------------------------------------------------------------- sheet read helpers

function requireSheet_(ss, name) {
  const direct = ss.getSheetByName(name);
  if (direct) return direct;
  const lower = String(name).toLowerCase();
  const all = ss.getSheets();
  for (let i = 0; i < all.length; i++) {
    if (String(all[i].getName() || "").trim().toLowerCase() === lower) return all[i];
  }
  throw new Error('The sheet is missing the "' + name + '" tab. Open the Barcode Ops menu in the spreadsheet and choose "Create starter tabs", or add the tab with the right headers.');
}

// Picks the tab that holds the inventory items. The tab with the most valid item rows wins, so a
// sheet may keep its items on a tab named "Sheet1" or another name. The "Items" tab wins a tie.
// The Bins, Cadets, Issued, and Logs tabs are never picked for items.
function findItemsSheet_(ss) {
  const others = [TABLES.bins.tab, TABLES.cadets.tab, TABLES.issued.tab, TABLES.logs.tab]
    .map(function (n) { return String(n).toLowerCase(); });
  const candidates = [];
  ss.getSheets().forEach(function (sheet) {
    const name = String(sheet.getName() || "").trim();
    const lower = name.toLowerCase();
    if (others.indexOf(lower) !== -1) return;
    const t = readTable_(sheet);
    const cols = itemCols_(t.headerKeys);
    if (cols.barcode < 0 || cols.name < 0) return;
    const seen = {};
    let count = 0;
    for (let r = 0; r < t.values.length; r++) {
      const code = textAt_(t, r, cols.barcode);
      const label = textAt_(t, r, cols.name);
      if (code && label && !seen[code]) { seen[code] = true; count++; }
    }
    candidates.push({ sheet: sheet, name: name, count: count, isDefault: lower === TABLES.items.tab.toLowerCase() });
  });
  if (!candidates.length) {
    throw new Error('The sheet has no items tab with Barcode and Name headers. Open the Barcode Ops menu in the spreadsheet and choose "Create starter tabs", or add a tab named "Items".');
  }
  candidates.sort(function (a, b) {
    if (b.count !== a.count) return b.count - a.count;
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    const an = a.name.toLowerCase();
    const bn = b.name.toLowerCase();
    return an < bn ? -1 : an > bn ? 1 : 0;
  });
  return candidates[0];
}

function itemsSheet_(ss) {
  return findItemsSheet_(ss).sheet;
}

function readTable_(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) return { headers: [], headerKeys: [], values: [], displays: [], width: 0 };
  const headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0].map(function (h) { return String(h == null ? "" : h).trim(); });
  const headerKeys = headers.map(headerKey_);
  let values = [];
  let displays = [];
  if (lastRow > 1) {
    const range = sheet.getRange(2, 1, lastRow - 1, lastCol);
    values = range.getValues();
    displays = range.getDisplayValues();
  }
  return { headers: headers, headerKeys: headerKeys, values: values, displays: displays, width: lastCol };
}

// The raw cell value, or the displayed text when the raw cell is blank or unreadable.
function cellValue_(t, r, c) {
  if (c < 0) return "";
  const raw = t.values[r][c];
  if (raw !== null && raw !== undefined && raw !== "") return raw;
  const disp = t.displays[r][c];
  return disp === null || disp === undefined ? "" : disp;
}

function textAt_(t, r, c) {
  if (c < 0) return "";
  const raw = cellValue_(t, r, c);
  if (raw instanceof Date) return Utilities.formatDate(raw, tz_(), "yyyy-MM-dd");
  if (typeof raw === "number") {
    // Prefer the displayed text so a barcode cell formatted with leading zeros stays intact.
    const disp = t.displays[r][c];
    return String(disp === null || disp === undefined || disp === "" ? raw : disp).trim();
  }
  if (typeof raw === "boolean") return raw ? "TRUE" : "FALSE";
  return String(raw).trim();
}

// Time zone of the spreadsheet; set at the start of each request.
let ACTIVE_TZ_ = "";
function tz_() {
  if (!ACTIVE_TZ_) {
    try { ACTIVE_TZ_ = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(); } catch (error) { ACTIVE_TZ_ = "UTC"; }
  }
  return ACTIVE_TZ_;
}

function intAt_(t, r, c) {
  if (c < 0) return 0;
  const raw = cellValue_(t, r, c);
  let n;
  if (typeof raw === "number") n = raw;
  else n = parseFloat(String(t.displays[r][c] === null || t.displays[r][c] === undefined ? raw : t.displays[r][c]).replace(/[,\s]/g, ""));
  if (!isFinite(n)) return 0;
  n = Math.round(n);
  return n > 0 ? n : 0;
}

function dateAt_(t, r, c) {
  if (c < 0) return "";
  const raw = cellValue_(t, r, c);
  if (raw instanceof Date) return Utilities.formatDate(raw, tz_(), "yyyy-MM-dd");
  return isoDateFromText_(raw) || isoDateFromText_(t.displays[r][c]);
}

function timestampAt_(t, r, c) {
  if (c < 0) return { ms: 0, text: "" };
  return parseTimestampValue_(cellValue_(t, r, c), tz_());
}

function kindFromText_(text) {
  const v = String(text == null ? "" : text).trim().toLowerCase();
  return v.indexOf("borrow") === 0 || v === "loan" || v === "loaned" ? "borrowed" : "issued";
}

function cadetIdFromName_(name) {
  const raw = String(name == null ? "" : name).trim();
  let parts;
  if (raw.indexOf(",") !== -1) {
    const bits = raw.split(",");
    const last = bits[0] || "";
    const first = bits[1] || "";
    parts = last.trim().split(/\s+/).concat(first.trim() ? first.trim().split(/\s+/) : []);
  } else {
    const words = raw.split(/\s+/);
    parts = [words[words.length - 1]].concat(words.slice(0, -1));
  }
  const slug = parts.join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug || "cadet";
}

function deriveBinId_(text) {
  const slug = slug_(text);
  if (!slug) return "bin-row";
  const lower = slug.toLowerCase();
  return lower.indexOf("bin-") === 0 ? lower : "bin-" + lower;
}

function issuedFallbackId_(cadetId, barcode, kind, timeKey) {
  return "iss-" + hashKey_([cadetId, barcode, kind, String(timeKey || "")].join("|"));
}

function logFallbackId_(action, code, item, cadet, operator, timeKey) {
  return "log-" + hashKey_([action, code, item, cadet, operator, String(timeKey || "")].join("|"));
}

// ---------------------------------------------------------------- read tables

function getAllData_() {
  ACTIVE_TZ_ = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const warnings = [];
  const itemSheet = findItemsSheet_(ss);
  const items = readItems_(ss, warnings, itemSheet);
  const bins = readBins_(ss, warnings);
  const cadets = readCadets_(ss, warnings);
  const issued = readIssued_(ss, warnings);
  const logs = readLogs_(ss, warnings);
  return {
    items: items,
    bins: bins,
    cadets: cadets,
    issued: issued,
    logs: logs,
    meta: { app: APP_NAME, version: API_VERSION, title: ss.getName(), itemsTab: itemSheet.name, readAt: new Date().toISOString(), warnings: warnings }
  };
}

function readItems_(ss, warnings, itemSheet) {
  const chosen = itemSheet || findItemsSheet_(ss);
  const sheet = chosen.sheet;
  const t = readTable_(sheet);
  const cols = itemCols_(t.headerKeys);
  if (cols.barcode < 0) throw new Error('The items tab needs a Barcode column (or Item ID / Code / SKU).');
  if (cols.name < 0) throw new Error('The items tab needs a Name column (or Item Name).');

  const used = {};
  Object.keys(cols).forEach(function (k) { if (cols[k] >= 0) used[cols[k]] = true; });
  const extraCols = [];
  for (let i = 0; i < t.headers.length; i++) {
    if (used[i]) continue;
    const key = t.headerKeys[i];
    if (!key || t.headers[i].length > 50 || key === "searchcolumn" || /raw$/.test(key)) continue;
    extraCols.push(i);
  }

  const out = [];
  const seen = {};
  const dupRows = [];
  let noBarcode = 0;
  let noName = 0;
  let dup = 0;
  for (let r = 0; r < t.values.length; r++) {
    const barcode = textAt_(t, r, cols.barcode);
    const name = textAt_(t, r, cols.name);
    if (!barcode && !name) continue;
    if (!barcode) { noBarcode++; continue; }
    if (!name) { noName++; continue; }
    if (seen[barcode]) {
      dup++;
      if (dupRows.length < 12) dupRows.push(barcode + " (row " + (r + 2) + ")");
      continue;
    }
    seen[barcode] = true;
    const aliasesText = cols.aliases >= 0 ? textAt_(t, r, cols.aliases) : "";
    const aliases = aliasesText ? aliasesText.split(/[;|,\n]/).map(function (s) { return s.trim(); }).filter(function (s) { return !!s; }) : [];
    const extra = {};
    extraCols.forEach(function (idx) {
      const v = textAt_(t, r, idx);
      if (v) extra[t.headers[idx]] = v;
    });
    out.push({
      barcode: barcode,
      name: name,
      size: cols.size >= 0 ? textAt_(t, r, cols.size) : "",
      type: cols.type >= 0 ? textAt_(t, r, cols.type) : "",
      gender: cols.gender >= 0 ? textAt_(t, r, cols.gender) : "",
      itemType: cols.itemType >= 0 ? textAt_(t, r, cols.itemType) : "",
      location: cols.location >= 0 ? textAt_(t, r, cols.location) : "",
      qty: cols.qty >= 0 ? intAt_(t, r, cols.qty) : 0,
      minQty: cols.minQty >= 0 && textAt_(t, r, cols.minQty) !== "" ? intAt_(t, r, cols.minQty) : null,
      aliases: aliases,
      extra: extra
    });
  }
  if (cols.qty < 0) warnings.push('The "Items" tab has no Qty column, so every item loaded with quantity 0.');
  if (noBarcode) warnings.push(noBarcode + " Items row(s) had no barcode and were skipped.");
  if (noName) warnings.push(noName + " Items row(s) had no name and were skipped.");
  if (dup) {
    warnings.push(dup + " Items row(s) were skipped because the barcode is already used on an earlier row: " + dupRows.join(", ") + (dup > dupRows.length ? ", and " + (dup - dupRows.length) + " more" : "") + ". Give every item its own barcode, then sync again.");
  }
  return out;
}

function readBins_(ss, warnings) {
  const sheet = requireSheet_(ss, TABLES.bins.tab);
  const t = readTable_(sheet);
  const cols = binCols_(t.headerKeys);
  if (cols.binId < 0 && cols.binBarcode < 0) throw new Error('The "Bins" tab needs a Bin ID or Bin Barcode column.');
  if (cols.itemBarcode < 0) throw new Error('The "Bins" tab needs an Item Barcode column.');
  if (cols.qty < 0) throw new Error('The "Bins" tab needs a Qty column.');

  const map = {};
  const out = [];
  for (let r = 0; r < t.values.length; r++) {
    let any = false;
    for (let c = 0; c < t.headers.length; c++) {
      if (textAt_(t, r, c)) { any = true; break; }
    }
    if (!any) continue;
    const idCell = cols.binId >= 0 ? textAt_(t, r, cols.binId) : "";
    const barcode = cols.binBarcode >= 0 ? textAt_(t, r, cols.binBarcode) : "";
    const name = cols.binName >= 0 ? textAt_(t, r, cols.binName) : "";
    if (!idCell && !barcode && !name) {
      warnings.push("A Bins row had an item but no bin details and was skipped.");
      continue;
    }
    const id = idCell || deriveBinId_(barcode || name);
    let bin = map[id];
    if (!bin) {
      bin = { id: id, name: name || barcode || id, barcode: barcode, contents: {} };
      map[id] = bin;
      out.push(bin);
    } else {
      if (!bin.name && name) bin.name = name;
      if (!bin.barcode && barcode) bin.barcode = barcode;
    }
    const code = cols.itemBarcode >= 0 ? textAt_(t, r, cols.itemBarcode) : "";
    const qty = cols.qty >= 0 ? intAt_(t, r, cols.qty) : 0;
    if (code && qty > 0) bin.contents[code] = (bin.contents[code] || 0) + qty;
  }
  return out;
}

function readCadets_(ss, warnings) {
  const sheet = requireSheet_(ss, TABLES.cadets.tab);
  const t = readTable_(sheet);
  const cols = cadetCols_(t.headerKeys);
  if (cols.name < 0) throw new Error('The "Cadets" tab needs a Name column.');
  const out = [];
  const seen = {};
  let noName = 0;
  for (let r = 0; r < t.values.length; r++) {
    const name = textAt_(t, r, cols.name);
    const idCell = cols.id >= 0 ? textAt_(t, r, cols.id) : "";
    if (!name && !idCell) continue;
    if (!name) { noName++; continue; }
    const id = idCell || cadetIdFromName_(name);
    if (seen[id]) {
      warnings.push('A Cadets row repeated the ID "' + id + '" and was skipped.');
      continue;
    }
    seen[id] = true;
    const levelText = cols.asLevel >= 0 ? textAt_(t, r, cols.asLevel) : "";
    const lm = levelText.match(/(^|\D)(100|200|300|400)(\D|$)/);
    out.push({
      id: id,
      name: name,
      asLevel: lm ? Number(lm[2]) : null,
      commissionDate: cols.commissionDate >= 0 ? dateAt_(t, r, cols.commissionDate) : ""
    });
  }
  if (noName) warnings.push(noName + " Cadets row(s) had no name and were skipped.");
  return out;
}

function readIssued_(ss, warnings) {
  const sheet = requireSheet_(ss, TABLES.issued.tab);
  const t = readTable_(sheet);
  const cols = issuedCols_(t.headerKeys);
  if (cols.cadetId < 0) throw new Error('The "Issued" tab needs a Cadet ID column.');
  if (cols.barcode < 0) throw new Error('The "Issued" tab needs a Barcode column.');
  if (cols.qty < 0) throw new Error('The "Issued" tab needs a Qty column.');
  const out = [];
  for (let r = 0; r < t.values.length; r++) {
    const cadetId = textAt_(t, r, cols.cadetId);
    const barcode = textAt_(t, r, cols.barcode);
    if (!cadetId && !barcode) continue;
    if (!cadetId || !barcode) {
      warnings.push("An Issued row was skipped because it has no cadet ID or no barcode.");
      continue;
    }
    const qty = intAt_(t, r, cols.qty);
    if (qty <= 0) continue;
    const kind = kindFromText_(cols.kind >= 0 ? textAt_(t, r, cols.kind) : "");
    const when = cols.issuedAt >= 0 ? timestampAt_(t, r, cols.issuedAt) : { ms: 0, text: "" };
    const idCell = cols.id >= 0 ? textAt_(t, r, cols.id) : "";
    const id = idCell || issuedFallbackId_(cadetId, barcode, kind, when.ms ? timeKeyFromMs_(when.ms) : when.text);
    out.push({
      id: id,
      cadetId: cadetId,
      cadetName: cols.cadetName >= 0 ? textAt_(t, r, cols.cadetName) : "",
      barcode: barcode,
      itemName: cols.itemName >= 0 ? textAt_(t, r, cols.itemName) : "",
      qty: qty,
      kind: kind,
      dueDate: cols.dueDate >= 0 ? dateAt_(t, r, cols.dueDate) : "",
      issuedAt: when.text,
      operator: cols.operator >= 0 ? textAt_(t, r, cols.operator) : "",
      binId: cols.binId >= 0 ? textAt_(t, r, cols.binId) : ""
    });
  }
  return out;
}

function readLogs_(ss, warnings) {
  const sheet = requireSheet_(ss, TABLES.logs.tab);
  const t = readTable_(sheet);
  const cols = logCols_(t.headerKeys);
  if (cols.action < 0) throw new Error('The "Logs" tab needs an Action column.');
  if (cols.time < 0) throw new Error('The "Logs" tab needs a Time column.');
  const rows = [];
  for (let r = 0; r < t.values.length; r++) {
    const action = textAt_(t, r, cols.action);
    const when = timestampAt_(t, r, cols.time);
    const code = cols.code >= 0 ? textAt_(t, r, cols.code) : "";
    const item = cols.item >= 0 ? textAt_(t, r, cols.item) : "";
    const cadet = cols.cadet >= 0 ? textAt_(t, r, cols.cadet) : "";
    const operator = cols.operator >= 0 ? textAt_(t, r, cols.operator) : "";
    if (!action && !when.text && !code && !item) continue;
    const idCell = cols.id >= 0 ? textAt_(t, r, cols.id) : "";
    const id = idCell || logFallbackId_(action, code, item, cadet, operator, when.ms ? timeKeyFromMs_(when.ms) : when.text);
    rows.push({
      id: id,
      ts: when.ms || 0,
      time: when.text || "",
      action: action,
      code: code,
      item: item,
      cadet: cadet,
      name: item ? (cadet ? item + " — " + cadet : item) : (cadet || code),
      delta: cols.delta >= 0 ? textAt_(t, r, cols.delta) : "",
      operator: operator,
      role: cols.role >= 0 ? textAt_(t, r, cols.role) : "",
      notes: cols.notes >= 0 ? textAt_(t, r, cols.notes) : ""
    });
  }
  rows.reverse(); // appended rows sit at the bottom, so the newest entry is last in the sheet
  return rows.slice(0, LOG_LIMIT);
}

// ---------------------------------------------------------------- sheet write helpers

function writeValue_(v) {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number" || typeof v === "boolean") return v;
  const s = String(v);
  // Stop a value from turning into a formula when written to a cell.
  if (s.charAt(0) === "=") return "'" + s;
  return s;
}

// Writes one cell. Never overwrites a formula cell; adds a warning instead.
function safeSet_(sheet, row, col, value, warnings) {
  if (col < 1 || row < 2) return false;
  const cell = sheet.getRange(row, col);
  if (cell.getFormula()) {
    if (warnings && warnings.length < 25) {
      warnings.push("Kept a formula in " + sheet.getName() + "!" + columnLetter_(col) + row + " instead of writing over it.");
    }
    return false;
  }
  cell.setValue(writeValue_(value));
  return true;
}

// Clears values in one row and puts any formulas back afterwards. Formatting is not touched.
function safeClearRow_(sheet, row, width) {
  const range = sheet.getRange(row, 1, 1, width);
  const formulas = range.getFormulas()[0];
  range.clearContent();
  for (let c = 0; c < formulas.length; c++) {
    if (formulas[c]) sheet.getRange(row, c + 1).setFormula(formulas[c]);
  }
}

function safeClearRows_(sheet, startRow, count, width) {
  if (count <= 0) return;
  const range = sheet.getRange(startRow, 1, count, width);
  const formulas = range.getFormulas();
  range.clearContent();
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < width; c++) {
      if (formulas[r][c]) sheet.getRange(startRow + r, c + 1).setFormula(formulas[r][c]);
    }
  }
}

function appendEmptyRow_(sheet, width) {
  const rowNumber = Math.max(sheet.getLastRow() + 1, 2);
  const row = [];
  for (let i = 0; i < width; i++) row.push("");
  sheet.getRange(rowNumber, 1, 1, width).setValues([row]);
  return rowNumber;
}

function appendRow_(sheet, width, values) {
  const rowNumber = Math.max(sheet.getLastRow() + 1, 2);
  const row = [];
  for (let i = 0; i < width; i++) row.push(writeValue_(i < values.length ? values[i] : ""));
  sheet.getRange(rowNumber, 1, 1, width).setValues([row]);
  return rowNumber;
}

// ---------------------------------------------------------------- validation pass (before any write)

function validateOps_(ss, ops) {
  if (!Array.isArray(ops)) throw new Error("No operations were sent.");
  ops.forEach(function (op) {
    if (!op || typeof op !== "object" || !op.op) throw new Error("An operation is missing its type.");
    switch (op.op) {
      case "upsertItems": {
        const t = readTable_(itemsSheet_(ss));
        const c = itemCols_(t.headerKeys);
        if (c.barcode < 0 || c.name < 0 || c.qty < 0) throw new Error('The items tab needs Barcode, Name, and Qty columns.');
        break;
      }
      case "deleteItems": {
        const t = readTable_(itemsSheet_(ss));
        if (itemCols_(t.headerKeys).barcode < 0) throw new Error('The items tab needs a Barcode column.');
        break;
      }
      case "upsertBins": {
        const t = readTable_(requireSheet_(ss, TABLES.bins.tab));
        const c = binCols_(t.headerKeys);
        if ((c.binId < 0 && c.binBarcode < 0) || c.itemBarcode < 0 || c.qty < 0) throw new Error('The "Bins" tab needs Bin ID or Bin Barcode, Item Barcode, and Qty columns.');
        break;
      }
      case "deleteBins": {
        const t = readTable_(requireSheet_(ss, TABLES.bins.tab));
        const c = binCols_(t.headerKeys);
        if (c.binId < 0 && c.binBarcode < 0) throw new Error('The "Bins" tab needs a Bin ID or Bin Barcode column.');
        break;
      }
      case "upsertCadets": {
        const t = readTable_(requireSheet_(ss, TABLES.cadets.tab));
        const c = cadetCols_(t.headerKeys);
        if (c.id < 0 || c.name < 0) throw new Error('The "Cadets" tab needs Cadet ID and Name columns.');
        break;
      }
      case "deleteCadets": {
        const t = readTable_(requireSheet_(ss, TABLES.cadets.tab));
        if (cadetCols_(t.headerKeys).id < 0) throw new Error('The "Cadets" tab needs a Cadet ID column.');
        break;
      }
      case "upsertIssued": {
        const t = readTable_(requireSheet_(ss, TABLES.issued.tab));
        const c = issuedCols_(t.headerKeys);
        if (c.cadetId < 0 || c.barcode < 0 || c.qty < 0) throw new Error('The "Issued" tab needs Cadet ID, Barcode, and Qty columns.');
        break;
      }
      case "deleteIssued": {
        const t = readTable_(requireSheet_(ss, TABLES.issued.tab));
        const c = issuedCols_(t.headerKeys);
        if (c.cadetId < 0 || c.barcode < 0) throw new Error('The "Issued" tab needs Cadet ID and Barcode columns.');
        break;
      }
      case "appendLogs": {
        const t = readTable_(requireSheet_(ss, TABLES.logs.tab));
        if (logCols_(t.headerKeys).action < 0) throw new Error('The "Logs" tab needs an Action column.');
        break;
      }
      case "deleteLogs":
      case "clearLogs":
        requireSheet_(ss, TABLES.logs.tab);
        break;
      default:
        throw new Error("Unknown operation: " + op.op);
    }
  });
}

// ---------------------------------------------------------------- write operations

function itemUpdates_(cols, item) {
  const u = {};
  const str = function (v) { return v === null || v === undefined ? "" : String(v); };
  if (cols.barcode >= 0) u[cols.barcode] = str(item.barcode).trim();
  if (cols.name >= 0) u[cols.name] = str(item.name).trim();
  if (cols.size >= 0) u[cols.size] = str(item.size).trim();
  if (cols.type >= 0) u[cols.type] = str(item.type).trim();
  if (cols.gender >= 0) u[cols.gender] = str(item.gender).trim();
  if (cols.itemType >= 0) u[cols.itemType] = str(item.itemType).trim();
  if (cols.location >= 0) u[cols.location] = str(item.location).trim();
  if (cols.qty >= 0) u[cols.qty] = Math.max(0, Math.round(Number(item.qty) || 0));
  if (cols.minQty >= 0) {
    u[cols.minQty] = item.minQty === null || item.minQty === undefined || item.minQty === "" ? "" : Math.max(0, Math.round(Number(item.minQty) || 0));
  }
  if (cols.aliases >= 0) u[cols.aliases] = Array.isArray(item.aliases) ? item.aliases.join("; ") : str(item.aliases);
  return u;
}

function upsertItems_(ss, tz, rows, warnings) {
  const sheet = itemsSheet_(ss);
  const t = readTable_(sheet);
  const cols = itemCols_(t.headerKeys);
  const index = {};
  for (let r = 0; r < t.values.length; r++) {
    const code = textAt_(t, r, cols.barcode);
    if (code && index[code] === undefined) index[code] = r;
  }
  let count = 0;
  (rows || []).forEach(function (item) {
    if (!item || typeof item !== "object") return;
    const barcode = String(item.barcode == null ? "" : item.barcode).trim();
    if (!barcode) return;
    const u = itemUpdates_(cols, item);
    if (index[barcode] !== undefined) {
      const rowNumber = index[barcode] + 2;
      Object.keys(u).forEach(function (col) {
        safeSet_(sheet, rowNumber, Number(col) + 1, u[col], warnings);
      });
    } else {
      const row = [];
      for (let i = 0; i < t.headers.length; i++) row.push("");
      Object.keys(u).forEach(function (col) { row[Number(col)] = u[col]; });
      const rowNumber = appendRow_(sheet, t.headers.length, row);
      index[barcode] = rowNumber - 2;
    }
    count++;
  });
  return count;
}

function deleteItems_(ss, tz, keys) {
  const sheet = itemsSheet_(ss);
  const t = readTable_(sheet);
  const cols = itemCols_(t.headerKeys);
  const want = {};
  (keys || []).forEach(function (k) { if (k !== null && k !== undefined && k !== "") want[String(k)] = true; });
  let count = 0;
  for (let r = 0; r < t.values.length; r++) {
    if (want[textAt_(t, r, cols.barcode)]) {
      safeClearRow_(sheet, r + 2, t.headers.length);
      count++;
    }
  }
  return count;
}

function binRowNumbers_(sheet, cols, id, barcode) {
  const t = readTable_(sheet);
  let found = [];
  if (cols.binId >= 0 && id) {
    for (let r = 0; r < t.values.length; r++) {
      if (textAt_(t, r, cols.binId) === id) found.push(r + 2);
    }
  }
  if (!found.length && cols.binBarcode >= 0 && barcode) {
    for (let r = 0; r < t.values.length; r++) {
      if (textAt_(t, r, cols.binBarcode) === barcode) found.push(r + 2);
    }
  }
  return { rowNumbers: found, width: t.headers.length };
}

function upsertBins_(ss, tz, rows, warnings) {
  const sheet = requireSheet_(ss, TABLES.bins.tab);
  const cols = binCols_(readTable_(sheet).headerKeys);
  let count = 0;
  (rows || []).forEach(function (bin) {
    if (!bin || typeof bin !== "object") return;
    const id = String(bin.id == null ? "" : bin.id).trim();
    const barcode = String(bin.barcode == null ? "" : bin.barcode).trim();
    const name = String(bin.name == null ? "" : bin.name).trim();
    if (!id && !barcode) return;
    const existing = binRowNumbers_(sheet, cols, id, barcode);
    const contents = [];
    const src = bin.contents && typeof bin.contents === "object" ? bin.contents : {};
    Object.keys(src).forEach(function (code) {
      const qty = Math.max(0, Math.round(Number(src[code]) || 0));
      if (qty > 0) contents.push({ code: String(code), qty: qty });
    });
    const need = Math.max(1, contents.length);
    for (let i = 0; i < need; i++) {
      const entry = contents[i] || { code: "", qty: "" };
      const rowNumber = i < existing.rowNumbers.length ? existing.rowNumbers[i] : appendEmptyRow_(sheet, existing.width);
      if (cols.binId >= 0) safeSet_(sheet, rowNumber, cols.binId + 1, id, warnings);
      if (cols.binName >= 0) safeSet_(sheet, rowNumber, cols.binName + 1, name, warnings);
      if (cols.binBarcode >= 0) safeSet_(sheet, rowNumber, cols.binBarcode + 1, barcode, warnings);
      safeSet_(sheet, rowNumber, cols.itemBarcode + 1, entry.code, warnings);
      safeSet_(sheet, rowNumber, cols.qty + 1, entry.qty, warnings);
    }
    for (let i = need; i < existing.rowNumbers.length; i++) {
      safeClearRow_(sheet, existing.rowNumbers[i], existing.width);
    }
    count++;
  });
  return count;
}

function deleteBins_(ss, tz, bins) {
  const sheet = requireSheet_(ss, TABLES.bins.tab);
  const t = readTable_(sheet);
  const cols = binCols_(t.headerKeys);
  const ids = {};
  const codes = {};
  (bins || []).forEach(function (b) {
    if (!b) return;
    if (b.id) ids[String(b.id)] = true;
    if (b.barcode) codes[String(b.barcode)] = true;
  });
  let count = 0;
  for (let r = 0; r < t.values.length; r++) {
    const idCell = cols.binId >= 0 ? textAt_(t, r, cols.binId) : "";
    const codeCell = cols.binBarcode >= 0 ? textAt_(t, r, cols.binBarcode) : "";
    if ((idCell && ids[idCell]) || (codeCell && codes[codeCell])) {
      safeClearRow_(sheet, r + 2, t.headers.length);
      count++;
    }
  }
  return count;
}

function upsertCadets_(ss, tz, rows, warnings) {
  const sheet = requireSheet_(ss, TABLES.cadets.tab);
  const t = readTable_(sheet);
  const cols = cadetCols_(t.headerKeys);
  let asStyle = "AS";
  if (cols.asLevel >= 0) {
    for (let r = 0; r < t.values.length; r++) {
      const v = textAt_(t, r, cols.asLevel);
      if (!v) continue;
      asStyle = /^as\s*\d/i.test(v) || /^as\b/i.test(v) ? "AS" : "PLAIN";
      break;
    }
  }
  const index = {};
  for (let r = 0; r < t.values.length; r++) {
    const id = textAt_(t, r, cols.id);
    if (id && index[id] === undefined) index[id] = r;
  }
  let count = 0;
  (rows || []).forEach(function (c) {
    if (!c || typeof c !== "object") return;
    const id = String(c.id == null ? "" : c.id).trim();
    const name = String(c.name == null ? "" : c.name).trim();
    if (!id || !name) return;
    const levelNumber = c.asLevel === null || c.asLevel === undefined || c.asLevel === "" ? 0 : Number(c.asLevel);
    const levelText = levelNumber && isFinite(levelNumber) ? (asStyle === "AS" ? "AS " + levelNumber : String(levelNumber)) : "";
    const commissionDate = String(c.commissionDate == null ? "" : c.commissionDate).trim();
    if (index[id] !== undefined) {
      const rowNumber = index[id] + 2;
      safeSet_(sheet, rowNumber, cols.id + 1, id, warnings);
      safeSet_(sheet, rowNumber, cols.name + 1, name, warnings);
      if (cols.asLevel >= 0) safeSet_(sheet, rowNumber, cols.asLevel + 1, levelText, warnings);
      if (cols.commissionDate >= 0) safeSet_(sheet, rowNumber, cols.commissionDate + 1, commissionDate, warnings);
    } else {
      const row = [];
      for (let i = 0; i < t.headers.length; i++) row.push("");
      row[cols.id] = id;
      row[cols.name] = name;
      if (cols.asLevel >= 0) row[cols.asLevel] = levelText;
      if (cols.commissionDate >= 0) row[cols.commissionDate] = commissionDate;
      index[id] = appendRow_(sheet, t.headers.length, row) - 2;
    }
    count++;
  });
  return count;
}

function deleteCadets_(ss, tz, keys) {
  const sheet = requireSheet_(ss, TABLES.cadets.tab);
  const t = readTable_(sheet);
  const cols = cadetCols_(t.headerKeys);
  const want = {};
  (keys || []).forEach(function (k) { if (k !== null && k !== undefined && k !== "") want[String(k)] = true; });
  let count = 0;
  for (let r = 0; r < t.values.length; r++) {
    if (want[textAt_(t, r, cols.id)]) {
      safeClearRow_(sheet, r + 2, t.headers.length);
      count++;
    }
  }
  return count;
}

function issuedRowKeys_(t, r, cols) {
  const keys = [];
  const idCell = cols.id >= 0 ? textAt_(t, r, cols.id) : "";
  if (idCell) keys.push(idCell);
  const cadetId = textAt_(t, r, cols.cadetId);
  const barcode = textAt_(t, r, cols.barcode);
  if (cadetId && barcode) {
    const kind = kindFromText_(cols.kind >= 0 ? textAt_(t, r, cols.kind) : "");
    const when = cols.issuedAt >= 0 ? timestampAt_(t, r, cols.issuedAt) : { ms: 0, text: "" };
    keys.push(issuedFallbackId_(cadetId, barcode, kind, when.ms ? timeKeyFromMs_(when.ms) : when.text));
  }
  return keys;
}

function upsertIssued_(ss, tz, rows, warnings) {
  const sheet = requireSheet_(ss, TABLES.issued.tab);
  const t = readTable_(sheet);
  const cols = issuedCols_(t.headerKeys);
  const index = {};
  for (let r = 0; r < t.values.length; r++) {
    const keys = issuedRowKeys_(t, r, cols);
    keys.forEach(function (k) { if (index[k] === undefined) index[k] = r; });
  }
  let count = 0;
  (rows || []).forEach(function (rec) {
    if (!rec || typeof rec !== "object") return;
    const cadetId = String(rec.cadetId == null ? "" : rec.cadetId).trim();
    const barcode = String(rec.barcode == null ? "" : rec.barcode).trim();
    if (!cadetId || !barcode) return;
    const kind = kindFromText_(rec.kind);
    const when = parseTimestampValue_(rec.issuedAt, tz);
    const fallback = issuedFallbackId_(cadetId, barcode, kind, when.ms ? timeKeyFromMs_(when.ms) : when.text);
    const recId = String(rec.id == null ? "" : rec.id).trim();
    let matchKey = "";
    if (recId && index[recId] !== undefined) matchKey = recId;
    else if (index[fallback] !== undefined) matchKey = fallback;

    const u = {};
    const str = function (v) { return v === null || v === undefined ? "" : String(v); };
    if (cols.cadetId >= 0) u[cols.cadetId] = cadetId;
    if (cols.cadetName >= 0) u[cols.cadetName] = str(rec.cadetName);
    if (cols.barcode >= 0) u[cols.barcode] = barcode;
    if (cols.itemName >= 0) u[cols.itemName] = str(rec.itemName);
    if (cols.qty >= 0) u[cols.qty] = Math.max(1, Math.round(Number(rec.qty) || 1));
    if (cols.kind >= 0) u[cols.kind] = kind === "borrowed" ? "Borrowed" : "Issued";
    if (cols.dueDate >= 0) u[cols.dueDate] = str(rec.dueDate);
    if (cols.issuedAt >= 0) u[cols.issuedAt] = when.text || str(rec.issuedAt);
    if (cols.operator >= 0) u[cols.operator] = str(rec.operator);
    if (cols.binId >= 0) u[cols.binId] = str(rec.binId);

    if (matchKey) {
      const rowNumber = index[matchKey] + 2;
      Object.keys(u).forEach(function (col) {
        safeSet_(sheet, rowNumber, Number(col) + 1, u[col], warnings);
      });
      if (cols.id >= 0 && recId) {
        // Give the row a permanent Record ID if its cell is still blank.
        const idRow = (index[recId] !== undefined ? index[recId] : index[matchKey]) + 2;
        const cell = sheet.getRange(idRow, cols.id + 1);
        if (!cell.getFormula() && !String(cell.getValue() || "").trim()) cell.setValue(writeValue_(recId));
      }
    } else {
      const row = [];
      for (let i = 0; i < t.headers.length; i++) row.push("");
      Object.keys(u).forEach(function (col) { row[Number(col)] = u[col]; });
      if (cols.id >= 0) row[cols.id] = recId || fallback;
      const rowNumber = appendRow_(sheet, t.headers.length, row);
      index[recId || fallback] = rowNumber - 2;
      if (fallback && index[fallback] === undefined) index[fallback] = rowNumber - 2;
    }
    count++;
  });
  return count;
}

function deleteIssued_(ss, tz, keys) {
  const sheet = requireSheet_(ss, TABLES.issued.tab);
  const t = readTable_(sheet);
  const cols = issuedCols_(t.headerKeys);
  const want = {};
  (keys || []).forEach(function (k) { if (k !== null && k !== undefined && k !== "") want[String(k)] = true; });
  let count = 0;
  for (let r = 0; r < t.values.length; r++) {
    const rowKeys = issuedRowKeys_(t, r, cols);
    let hit = false;
    for (let i = 0; i < rowKeys.length; i++) {
      if (want[rowKeys[i]]) { hit = true; break; }
    }
    if (hit) {
      safeClearRow_(sheet, r + 2, t.headers.length);
      count++;
    }
  }
  return count;
}

function logRowKeys_(t, r, cols) {
  const keys = [];
  const idCell = cols.id >= 0 ? textAt_(t, r, cols.id) : "";
  if (idCell) keys.push(idCell);
  const action = cols.action >= 0 ? textAt_(t, r, cols.action) : "";
  const code = cols.code >= 0 ? textAt_(t, r, cols.code) : "";
  const item = cols.item >= 0 ? textAt_(t, r, cols.item) : "";
  const cadet = cols.cadet >= 0 ? textAt_(t, r, cols.cadet) : "";
  const operator = cols.operator >= 0 ? textAt_(t, r, cols.operator) : "";
  const when = cols.time >= 0 ? timestampAt_(t, r, cols.time) : { ms: 0, text: "" };
  keys.push(logFallbackId_(action, code, item, cadet, operator, when.ms ? timeKeyFromMs_(when.ms) : when.text));
  return keys;
}

function appendLogs_(ss, tz, rows, warnings) {
  const sheet = requireSheet_(ss, TABLES.logs.tab);
  const t = readTable_(sheet);
  const cols = logCols_(t.headerKeys);
  const existing = {};
  for (let r = 0; r < t.values.length; r++) {
    logRowKeys_(t, r, cols).forEach(function (k) { existing[k] = true; });
  }
  let count = 0;
  (rows || []).forEach(function (log) {
    if (!log || typeof log !== "object") return;
    const action = String(log.action == null ? "" : log.action).trim();
    if (!action) return;
    const when = typeof log.ts === "number" && log.ts > 0 ? parseTimestampValue_(new Date(log.ts), tz) : parseTimestampValue_(log.time, tz);
    const timeText = when.text || String(log.time == null ? "" : log.time);
    const code = String(log.code == null ? "" : log.code);
    const item = String(log.item != null ? log.item : (log.name == null ? "" : log.name));
    const cadet = String(log.cadet == null ? "" : log.cadet);
    const operator = String(log.operator == null ? "" : log.operator);
    const fallback = logFallbackId_(action, code, item, cadet, operator, when.ms ? timeKeyFromMs_(when.ms) : timeText);
    const key = String(log.id == null ? "" : log.id).trim() || fallback;
    if (existing[key] || existing[fallback]) return; // already on the sheet (safe retry)
    const row = [];
    for (let i = 0; i < t.headers.length; i++) row.push("");
    if (cols.id >= 0) row[cols.id] = key;
    if (cols.time >= 0) row[cols.time] = timeText;
    row[cols.action] = action;
    if (cols.code >= 0) row[cols.code] = code;
    if (cols.item >= 0) row[cols.item] = item;
    if (cols.cadet >= 0) row[cols.cadet] = cadet;
    if (cols.delta >= 0) row[cols.delta] = String(log.delta == null ? "" : log.delta);
    if (cols.operator >= 0) row[cols.operator] = operator;
    if (cols.role >= 0) row[cols.role] = String(log.role == null ? "" : log.role);
    if (cols.notes >= 0) row[cols.notes] = String(log.notes == null ? "" : log.notes);
    appendRow_(sheet, t.headers.length, row);
    existing[key] = true;
    existing[fallback] = true;
    count++;
  });
  return count;
}

function deleteLogs_(ss, tz, keys) {
  const sheet = requireSheet_(ss, TABLES.logs.tab);
  const t = readTable_(sheet);
  const cols = logCols_(t.headerKeys);
  const want = {};
  (keys || []).forEach(function (k) { if (k !== null && k !== undefined && k !== "") want[String(k)] = true; });
  let count = 0;
  for (let r = 0; r < t.values.length; r++) {
    const rowKeys = logRowKeys_(t, r, cols);
    let hit = false;
    for (let i = 0; i < rowKeys.length; i++) {
      if (want[rowKeys[i]]) { hit = true; break; }
    }
    if (hit) {
      safeClearRow_(sheet, r + 2, t.headers.length);
      count++;
    }
  }
  return count;
}

function clearLogs_(ss) {
  const sheet = requireSheet_(ss, TABLES.logs.tab);
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return 0;
  safeClearRows_(sheet, 2, lastRow - 1, lastCol);
  return lastRow - 1;
}
