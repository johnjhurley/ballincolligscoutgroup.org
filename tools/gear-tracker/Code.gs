/**
 * 49th Cork Ballincollig Scout Group – Gear Store tracker
 *
 * Records gear being checked out and checked back in, in this Google Sheet.
 * The website page gear.html talks to this script.
 *
 * Setup (once): see SETUP.md in the same folder of the website repository.
 *   1. Create a Google Sheet, open Extensions > Apps Script, paste this file.
 *   2. Run the "setup" function once and allow access.
 *   3. Deploy > New deployment > Web app
 *        Execute as: Me    Who has access: Anyone
 *   4. Copy the Web app URL into assets/js/gear.js (GEAR_API_URL).
 *
 * Script properties (Project Settings > Script properties):
 *   INVENTORY_SHEET_ID  The ID of the QM inventory Google Sheet (the long code
 *                       in its web address). The gear list is read from it:
 *                       the first tab with "Name", "Quantity" and "Category"
 *                       column headings. Leave unset to use the "Gear" tab.
 *
 * Who can use it: everyone needs a username and password. Leaders add people
 * on the "Users" tab of this Sheet (see SETUP.md). Passwords typed there are
 * replaced with a secure hash the first time they are used, or straight away
 * from the "Gear Store" menu > "Secure passwords now".
 */

var LOG_SHEET = 'Movements';
var ITEMS_SHEET = 'Gear';

var LOG_HEADERS = [
  'ID', 'Checked out', 'Item', 'Quantity', 'Borrower', 'Section', 'Contact',
  'Due back', 'Out notes', 'Returned', 'Returned by', 'Condition', 'Return notes',
  'Out recorded by (user)', 'In recorded by (user)'
];
var ITEM_HEADERS = ['Item', 'Category', 'Total quantity', 'Notes'];
var USERS_SHEET = 'Users';
var USER_HEADERS = ['Username', 'Password', 'Name', 'Section', 'Active', 'Last sign-in'];

var SESSION_SECONDS = 6 * 60 * 60;   // stay signed in for 6 hours
var MAX_FAILED = 5;                  // wrong passwords before a lock-out
var LOCKOUT_SECONDS = 15 * 60;       // lock-out length

// Starting gear list. Edit the "Gear" tab afterwards: add items, fix names,
// and fill in "Total quantity" so the page can show how many are available.
var DEFAULT_ITEMS = [
  ['Patrol tent', 'Camping', '', ''],
  ['Hike tent (2-person)', 'Camping', '', ''],
  ['Dining shelter / gazebo', 'Camping', '', ''],
  ['Tarp', 'Camping', '', ''],
  ['Gas stove', 'Camping', '', ''],
  ['Trangia stove set', 'Camping', '', ''],
  ['Cooking pot set', 'Camping', '', ''],
  ['Water container', 'Camping', '', ''],
  ['Sleeping mat', 'Camping', '', ''],
  ['Lantern', 'Camping', '', ''],
  ['Rucksack', 'Hiking', '', ''],
  ['Waterproof jacket', 'Hiking', '', ''],
  ['Waterproof trousers', 'Hiking', '', ''],
  ['Map', 'Hiking', '', ''],
  ['Compass', 'Hiking', '', ''],
  ['First aid kit', 'Hiking', '', ''],
  ['Head torch', 'Hiking', '', '']
];

var SECTIONS = ['Beavers', 'Cubs', 'Scouts', 'Ventures', 'Rovers', 'Leaders', 'Other'];
var CONDITIONS = ['Good', 'Needs cleaning', 'Needs repair', 'Missing parts', 'Lost'];

/* ---------- Setup ---------- */

function setup() {
  ensureSheets_();
  secureAllPasswords();
}

// Adds a "Gear Store" menu to the Sheet.
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Gear Store')
    .addItem('Secure passwords now', 'secureAllPasswords')
    .addToUi();
}

function ensureSheets_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var log = ss.getSheetByName(LOG_SHEET);
  if (!log) {
    log = ss.insertSheet(LOG_SHEET);
    log.appendRow(LOG_HEADERS);
    log.setFrozenRows(1);
  }
  var items = ss.getSheetByName(ITEMS_SHEET);
  if (!items) {
    items = ss.insertSheet(ITEMS_SHEET);
    items.appendRow(ITEM_HEADERS);
    items.setFrozenRows(1);
    for (var i = 0; i < DEFAULT_ITEMS.length; i++) items.appendRow(DEFAULT_ITEMS[i]);
  }
  var users = ss.getSheetByName(USERS_SHEET);
  if (!users) {
    users = ss.insertSheet(USERS_SHEET);
    users.appendRow(USER_HEADERS);
    users.setFrozenRows(1);
  }
  return { log: log, items: items, users: users };
}

/* ---------- Web app entry points ---------- */

function doGet(e) {
  return json_({ ok: false, auth: true, error: 'Please sign in on the Gear Store page.' });
}

// Every request is a POST with a JSON body: { action, token, ... }
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    if (body.action === 'login') return json_(login_(body));
    if (body.action === 'logout') {
      if (body.token) CacheService.getScriptCache().remove('tok_' + body.token);
      return json_({ ok: true, auth: true });
    }

    var user = session_(body.token);
    if (!user) return json_({ ok: false, auth: true, error: 'Please sign in.' });

    if (body.action === 'status') {
      var st = getStatus_();
      st.user = user;
      return json_(st);
    }

    lock.waitLock(20000);
    var result;
    if (body.action === 'checkout') result = checkout_(body, user);
    else if (body.action === 'checkin') result = checkin_(body, user);
    else throw new Error('Unknown action.');
    var status = getStatus_();
    status.user = user;
    status.message = result;
    return json_(status);
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* ---------- Actions ---------- */

function checkout_(b, user) {
  var sheets = ensureSheets_();
  var item = clean_(b.item, 100);
  var qty = parseInt(b.quantity, 10);
  var borrower = clean_(b.borrower, 80);
  var section = clean_(b.section, 30);
  var contact = clean_(b.contact, 100);
  var due = parseDate_(b.dueBack);
  var notes = clean_(b.notes, 500);

  if (!item) throw new Error('Please choose an item.');
  if (!(qty >= 1 && qty <= 200)) throw new Error('Please enter a quantity of 1 or more.');
  if (!borrower) throw new Error('Please enter your name.');
  if (SECTIONS.indexOf(section) < 0) throw new Error('Please choose a section.');
  if (!contact) throw new Error('Please enter a phone number or email.');
  if (!due) throw new Error('Please enter the date it will be back.');

  var stock = stock_(sheets);
  var s = stock[item.toLowerCase()];
  if (s && s.total !== null && qty > s.total - s.out) {
    var avail = Math.max(0, s.total - s.out);
    throw new Error('Only ' + avail + ' ' + item + ' available right now.');
  }

  var id = Utilities.getUuid().slice(0, 8).toUpperCase();
  sheets.log.appendRow([
    id, new Date(), item, qty, borrower, section, contact, due, notes, '', '', '', '',
    user.username, ''
  ]);
  return qty + ' × ' + item + ' checked out to ' + borrower + '. Reference ' + id + '.';
}

function checkin_(b, user) {
  var sheets = ensureSheets_();
  var id = clean_(b.id, 20).toUpperCase();
  var by = clean_(b.returnedBy, 80);
  var condition = clean_(b.condition, 30);
  var notes = clean_(b.notes, 500);
  if (!id) throw new Error('Missing reference.');
  if (!by) throw new Error('Please enter your name.');
  if (CONDITIONS.indexOf(condition) < 0) throw new Error('Please choose the condition.');

  var data = sheets.log.getDataRange().getValues();
  for (var r = 1; r < data.length; r++) {
    if (String(data[r][0]).toUpperCase() === id) {
      if (data[r][9]) throw new Error('That gear has already been checked in.');
      sheets.log.getRange(r + 1, 10, 1, 4).setValues([[new Date(), by, condition, notes]]);
      sheets.log.getRange(r + 1, 15).setValue(user.username);
      return data[r][3] + ' × ' + data[r][2] + ' checked in. Thank you!';
    }
  }
  throw new Error('Could not find that checkout. Refresh the page and try again.');
}

/* ---------- Status (what the page shows) ---------- */

function getStatus_() {
  var sheets = ensureSheets_();
  var tz = Session.getScriptTimeZone();
  var stock = stock_(sheets);

  var items = [];
  for (var k in stock) {
    var s = stock[k];
    if (!s.listed) continue;
    items.push({
      name: s.name, category: s.category, total: s.total, out: s.out,
      available: s.total === null ? null : Math.max(0, s.total - s.out)
    });
  }

  var out = [];
  var data = sheets.log.getDataRange().getValues();
  for (var r = 1; r < data.length; r++) {
    var row = data[r];
    if (!row[0] || row[9]) continue;
    out.push({
      id: String(row[0]),
      checkedOut: row[1] instanceof Date ? row[1].toISOString() : String(row[1]),
      item: String(row[2]),
      quantity: Number(row[3]) || 1,
      // Public page: show first name and initial only, never contact details.
      borrower: shortName_(String(row[4])),
      section: String(row[5]),
      dueBack: row[7] instanceof Date ? Utilities.formatDate(row[7], tz, 'yyyy-MM-dd') : String(row[7]),
      notes: String(row[8] || '')
    });
  }
  out.sort(function (a, b) { return a.dueBack < b.dueBack ? -1 : a.dueBack > b.dueBack ? 1 : 0; });

  return {
    ok: true,
    sections: SECTIONS,
    conditions: CONDITIONS,
    items: items,
    out: out
  };
}

function stock_(sheets) {
  var stock = {};
  var list = inventoryItems_() || gearTabItems_(sheets);
  for (var i = 0; i < list.length; i++) {
    var it = list[i];
    var key = it.name.toLowerCase();
    if (stock[key]) {
      if (it.total !== null) stock[key].total = (stock[key].total || 0) + it.total;
      continue;
    }
    stock[key] = { name: it.name, category: it.category, total: it.total, out: 0, listed: true };
  }
  var log = sheets.log.getDataRange().getValues();
  for (var r = 1; r < log.length; r++) {
    if (!log[r][0] || log[r][9]) continue;
    var key = String(log[r][2]).trim().toLowerCase();
    if (!stock[key]) stock[key] = { name: String(log[r][2]), category: 'Other', total: null, out: 0, listed: false };
    stock[key].out += Number(log[r][3]) || 1;
  }
  return stock;
}

/* ---------- Gear list sources ---------- */

// Items from the "Gear" tab of this spreadsheet: Item | Category | Total quantity
function gearTabItems_(sheets) {
  var out = [];
  var rows = sheets.items.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var name = String(rows[i][0] || '').trim();
    if (!name) continue;
    out.push({ name: name, category: String(rows[i][1] || '').trim() || 'Other', total: qty_(rows[i][2]) });
  }
  return out;
}

// Items from the QM inventory sheet named in the INVENTORY_SHEET_ID property.
// Finds the header row containing Name, Quantity and Category on any tab.
function inventoryItems_() {
  var id = String(PropertiesService.getScriptProperties().getProperty('INVENTORY_SHEET_ID') || '').trim();
  if (!id) return null;
  var tabs = SpreadsheetApp.openById(id).getSheets();
  for (var t = 0; t < tabs.length; t++) {
    var rows = tabs[t].getDataRange().getValues();
    for (var h = 0; h < Math.min(rows.length, 30); h++) {
      var head = rows[h].map(function (c) { return String(c).trim().toLowerCase(); });
      var cName = head.indexOf('name'), cQty = head.indexOf('quantity'), cCat = head.indexOf('category');
      if (cName < 0 || cQty < 0 || cCat < 0) continue;
      var out = [];
      for (var r = h + 1; r < rows.length; r++) {
        var name = String(rows[r][cName] || '').trim();
        if (!name) continue;
        out.push({ name: name, category: String(rows[r][cCat] || '').trim() || 'Other', total: qty_(rows[r][cQty]) });
      }
      return out;
    }
  }
  throw new Error('Could not find Name, Quantity and Category columns in the inventory sheet.');
}

function qty_(v) {
  if (v === '' || v === null || v === undefined) return null;
  var n = Number(v);
  return isNaN(n) ? null : n;
}

/* ---------- Helpers ---------- */

/* ---------- Sign-in ---------- */

function login_(b) {
  var username = String(b.username || '').trim().toLowerCase();
  var password = String(b.password || '');
  var generic = { ok: false, auth: true, error: 'Username or password is not right.' };
  if (!username || !password) return generic;

  var cache = CacheService.getScriptCache();
  var failKey = 'fail_' + username;
  var fails = Number(cache.get(failKey) || 0);
  if (fails >= MAX_FAILED) {
    return { ok: false, auth: true, error: 'Too many attempts. Please wait 15 minutes and try again.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var users = ensureSheets_().users;
    var rows = users.getDataRange().getValues();
    for (var r = 1; r < rows.length; r++) {
      if (String(rows[r][0]).trim().toLowerCase() !== username) continue;
      var active = String(rows[r][4]).trim().toLowerCase();
      var stored = String(rows[r][1]);
      if (active === 'no' || !stored || !passwordMatches_(password, stored)) break;

      // First use of a typed password: replace it with a hash.
      if (stored.indexOf('sha256$') !== 0) users.getRange(r + 1, 2).setValue(hashPassword_(password));
      users.getRange(r + 1, 6).setValue(new Date());
      cache.remove(failKey);

      var user = {
        username: String(rows[r][0]).trim(),
        name: String(rows[r][2] || rows[r][0]).trim(),
        section: String(rows[r][3] || '').trim()
      };
      var token = Utilities.getUuid() + Utilities.getUuid();
      cache.put('tok_' + token, JSON.stringify(user), SESSION_SECONDS);
      return { ok: true, token: token, user: user };
    }
  } finally {
    lock.releaseLock();
  }
  cache.put(failKey, String(fails + 1), LOCKOUT_SECONDS);
  return generic;
}

function session_(token) {
  if (!token || typeof token !== 'string') return null;
  var raw = CacheService.getScriptCache().get('tok_' + token);
  return raw ? JSON.parse(raw) : null;
}

// Hash every typed password on the Users tab (also run by setup and the menu).
function secureAllPasswords() {
  var users = ensureSheets_().users;
  var rows = users.getDataRange().getValues();
  for (var r = 1; r < rows.length; r++) {
    var pw = String(rows[r][1]);
    if (pw && pw.indexOf('sha256$') !== 0) users.getRange(r + 1, 2).setValue(hashPassword_(pw));
  }
}

function hashPassword_(password, salt) {
  salt = salt || Utilities.getUuid().replace(/-/g, '');
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + password,
    Utilities.Charset.UTF_8);
  for (var i = 0; i < 199; i++) {
    bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes.concat(stringBytes_(salt)));
  }
  return 'sha256$' + salt + '$' + hex_(bytes);
}

function passwordMatches_(password, stored) {
  if (stored.indexOf('sha256$') === 0) {
    var salt = stored.split('$')[1];
    return hashPassword_(password, salt) === stored;
  }
  return password === stored; // typed in the Sheet, not yet hashed
}

function stringBytes_(s) {
  return Utilities.newBlob(s).getBytes();
}

function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

// Trim, limit length, and stop text being read as a spreadsheet formula.
function clean_(v, max) {
  var s = String(v === undefined || v === null ? '' : v).trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function parseDate_(v) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ''));
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function shortName_(name) {
  var parts = name.replace(/^'/, '').trim().split(/\s+/);
  if (parts.length < 2) return parts[0] || '';
  return parts[0] + ' ' + parts[parts.length - 1].charAt(0).toUpperCase() + '.';
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
