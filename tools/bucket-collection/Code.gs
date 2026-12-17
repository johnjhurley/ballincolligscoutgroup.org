/**
 * Bucket collection sign-up: Google Apps Script behind the web page.
 * 1. Run setup() once. It creates the Settings, Slots and Bookings tabs.
 * 2. Deploy > New deployment > Web app. Execute as: Me. Access: Anyone.
 * The public page only ever receives a first name and initial. Full names
 * and mobiles stay in the Bookings tab.
 */
var BOOKING_HEADERS = ['Booked at', 'Slot ID', 'Date', 'Start', 'End', 'Location', 'Child', 'Parent mobile'];
var SLOT_HEADERS = ['Slot ID', 'Date', 'Start', 'End', 'Location', 'Places'];

function setup() {
  var ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName('Settings')) {
    var settings = ss.insertSheet('Settings');
    settings.getRange('A:B').setNumberFormat('@');
    settings.getRange(1, 1, 5, 2).setValues([
      ['Setting', 'Value'],
      ['Title', 'Bucket collection'],
      ['Contact name', ''],
      ['Contact mobile', ''],
      ['Open for bookings', 'Yes']
    ]);
    settings.setFrozenRows(1);
  }
  if (!ss.getSheetByName('Slots')) {
    var rows = [SLOT_HEADERS];
    ['2027-01-23', '2027-01-24'].forEach(function (date, d) {
      for (var h = 9; h < 17; h++) {
        rows.push([(d ? 'SUN' : 'SAT') + '-' + pad_(h), date, pad_(h) + ':00', pad_(h + 1) + ':00', '', '4']);
      }
    });
    var slots = ss.insertSheet('Slots');
    slots.getRange('A:F').setNumberFormat('@');
    slots.getRange(1, 1, rows.length, 6).setValues(rows);
    slots.setFrozenRows(1);
  }
  if (!ss.getSheetByName('Bookings')) {
    var bookings = ss.insertSheet('Bookings');
    bookings.getRange('A:H').setNumberFormat('@');
    bookings.getRange(1, 1, 1, 8).setValues([BOOKING_HEADERS]);
    bookings.setFrozenRows(1);
  }
}

function doGet() {
  try {
    return json_(publicData_());
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: "Couldn't load the slots. Try again in a minute." });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    // One booking at a time, so two parents can't take the same last place.
    lock.waitLock(15000);
    var body = JSON.parse(e.postData.contents);
    var child = String(body.child || '').replace(/\s+/g, ' ').trim();
    var mobile = String(body.mobile || '').replace(/[\s()\-]/g, '');
    if (child.length < 2 || child.length > 60 || !/^[\p{L}\p{M}' ’.\-]+$/u.test(child) || !/^\p{L}/u.test(child)) {
      return fail_("Enter your child's name, letters only.");
    }
    if (!/^(\+|00)?\d{9,15}$/.test(mobile)) return fail_('Enter a valid mobile number.');
    if (!isOpen_(settings_())) return fail_('Bookings are closed.');

    var slot = slots_().filter(function (s) { return s.id === String(body.slotId); })[0];
    if (!slot) return fail_('That slot is no longer available.');
    var current = bookings_().filter(function (b) { return b.slotId === slot.id; });
    if (current.some(function (b) { return b.child.toLowerCase() === child.toLowerCase() && digits_(b.mobile) === digits_(mobile); })) {
      return fail_('This child is already booked for that slot.');
    }
    if (current.length >= slot.places) return fail_('That slot has just filled up. Pick another one.');

    var sheet = SpreadsheetApp.getActive().getSheetByName('Bookings');
    var range = sheet.getRange(sheet.getLastRow() + 1, 1, 1, 8);
    range.setNumberFormat('@');
    range.setValues([[
      Utilities.formatDate(new Date(), 'Europe/Dublin', 'yyyy-MM-dd HH:mm'),
      slot.id, slot.date, slot.start, slot.end, slot.location, child, mobile
    ]]);
    SpreadsheetApp.flush();
    var data = publicData_();
    data.booked = shortName_(child);
    return json_(data);
  } catch (err) {
    console.error(err);
    return fail_("Couldn't save the booking. Try again.");
  } finally {
    lock.releaseLock();
  }
}

function publicData_() {
  var s = settings_();
  var bookings = bookings_();
  return {
    ok: true,
    title: s['Title'] || 'Bucket collection',
    contactName: s['Contact name'] || '',
    contactMobile: s['Contact mobile'] || '',
    open: isOpen_(s),
    slots: slots_().map(function (slot) {
      slot.names = bookings.filter(function (b) { return b.slotId === slot.id; })
        .map(function (b) { return shortName_(b.child); });
      return slot;
    })
  };
}

function rows_(name) {
  return SpreadsheetApp.getActive().getSheetByName(name).getDataRange().getDisplayValues().slice(1);
}

function settings_() {
  var out = {};
  rows_('Settings').forEach(function (r) { out[r[0].trim()] = r[1].trim(); });
  return out;
}

function slots_() {
  return rows_('Slots').filter(function (r) { return r[0].trim() && r[1].trim(); }).map(function (r) {
    return { id: r[0].trim(), date: r[1].trim(), start: r[2].trim(), end: r[3].trim(), location: r[4].trim(), places: parseInt(r[5], 10) || 0 };
  });
}

function bookings_() {
  return rows_('Bookings').filter(function (r) { return r[1].trim() && r[6].trim(); }).map(function (r) {
    return { slotId: r[1].trim(), child: r[6].trim(), mobile: r[7].trim() };
  });
}

function isOpen_(s) { return (s['Open for bookings'] || '').toLowerCase() === 'yes'; }

function digits_(m) { return String(m).replace(/\D/g, '').slice(-9); }

function shortName_(name) {
  var p = name.trim().split(/\s+/);
  var first = p[0].charAt(0).toUpperCase() + p[0].slice(1);
  return p.length > 1 ? first + ' ' + p[p.length - 1].charAt(0).toUpperCase() : first;
}

function pad_(n) { return (n < 10 ? '0' : '') + n; }

function fail_(message) { return json_({ ok: false, error: message }); }

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
