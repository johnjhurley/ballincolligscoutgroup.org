/**
 * Flag day sign-up: Google Apps Script behind the web page.
 * 1. Run setup() once. It creates the Settings, Locations and Bookings tabs.
 * 2. Deploy > New deployment > Web app. Execute as: Me. Access: Anyone.
 * The public page only ever receives the section of each booking. Names and
 * mobiles stay in the Bookings tab.
 */
var BOOKING_HEADERS = ['Booked at', 'Slot ID', 'Date', 'Start', 'End', 'Location', 'Child', 'Parent mobile', 'Section'];
var SECTIONS = ['Beavers', 'Cubs', 'Scouts', 'Ventures'];
var LOCATION_HEADERS = ['ID', 'Location', 'Date', 'Start', 'End', 'Children per slot'];
// Length of each collection slot, in minutes.
var SLOT_MINUTES = 120;
// Spam limits. Generous enough for siblings and a rush of real bookings.
var MAX_PER_MOBILE = 12;
var MAX_PER_10_MINUTES = 40;

function setup() {
  var ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName('Settings')) {
    var settings = ss.insertSheet('Settings');
    settings.getRange('A:B').setNumberFormat('@');
    settings.getRange(1, 1, 5, 2).setValues([
      ['Setting', 'Value'],
      ['Title', 'Flag day'],
      ['Contact name', ''],
      ['Contact mobile', ''],
      ['Open for bookings', 'Yes']
    ]);
    settings.setFrozenRows(1);
  }
  if (!ss.getSheetByName('Locations')) {
    // One row per shopping centre per day. The page splits each row into 2 hour slots.
    var rows = [LOCATION_HEADERS];
    [
      ['WILTON', 'Wilton Shopping Centre'],
      ['SUPERVALU', 'SuperValu'],
      ['CASTLEWEST', 'Castlewest Shopping Centre'],
      ['DOUGLASVILLAGE', 'Douglas Village Shopping Centre'],
      ['DOUGLAS', 'Douglas Shopping Centre']
    ].forEach(function (c) {
      rows.push([c[0] + '-SAT', c[1], '2027-01-23', '09:00', '17:00', '4']);
      rows.push([c[0] + '-SUN', c[1], '2027-01-24', '09:00', '17:00', '4']);
    });
    var locations = ss.insertSheet('Locations');
    locations.getRange('A:F').setNumberFormat('@');
    locations.getRange(1, 1, rows.length, 6).setValues(rows);
    locations.setFrozenRows(1);
  }
  if (!ss.getSheetByName('Bookings')) {
    var bookings = ss.insertSheet('Bookings');
    bookings.getRange('A:I').setNumberFormat('@');
    bookings.getRange(1, 1, 1, 9).setValues([BOOKING_HEADERS]);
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
    var section = String(body.section || '');
    var mobile = String(body.mobile || '').replace(/[\s()\-]/g, '');
    if (child.length < 2 || child.length > 60 || !/^[\p{L}\p{M}' ’.\-]+$/u.test(child) || !/^\p{L}/u.test(child)) {
      return fail_("Enter your child's name, letters only.");
    }
    if (SECTIONS.indexOf(section) < 0) return fail_("Choose your child's section. If you can't see that question, reload the page.");
    if (!/^(\+|00)?\d{9,15}$/.test(mobile)) return fail_('Enter a valid mobile number.');
    if (!isOpen_(settings_())) return fail_('Bookings are closed.');
    if (!isPerson_(body.token)) return fail_("We couldn't check that you're a person. Reload the page and try again.");

    var slot = slots_().filter(function (s) { return s.id === String(body.slotId); })[0];
    if (!slot) return fail_('That slot is no longer available.');
    var all = bookings_();
    var current = all.filter(function (b) { return b.slotId === slot.id; });
    // A child can't be in two places at once, so check every location.
    var clash = all.filter(function (b) {
      return b.date === slot.date && b.start < slot.end && slot.start < b.end &&
        b.child.toLowerCase() === child.toLowerCase() && digits_(b.mobile) === digits_(mobile);
    })[0];
    if (clash) return fail_('This child is already booked at that time, at ' + clash.location + '.');
    if (current.length >= slot.places) return fail_('That slot has just filled up. Pick another one.');

    if (all.filter(function (b) { return digits_(b.mobile) === digits_(mobile); }).length >= MAX_PER_MOBILE) {
      return fail_('This mobile number already has ' + MAX_PER_MOBILE + ' bookings. Contact the Flag Day team to add more.');
    }
    if (tooBusy_()) return fail_('Lots of bookings are coming in right now. Try again in 10 minutes.');

    var sheet = SpreadsheetApp.getActive().getSheetByName('Bookings');
    // A sheet made before sections were added has no heading for them yet.
    var heading = sheet.getRange(1, 9);
    if (!heading.getDisplayValue()) heading.setValue('Section');
    var range = sheet.getRange(sheet.getLastRow() + 1, 1, 1, 9);
    range.setNumberFormat('@');
    range.setValues([[
      Utilities.formatDate(new Date(), 'Europe/Dublin', 'yyyy-MM-dd HH:mm'),
      slot.id, slot.date, slot.start, slot.end, slot.location, child, mobile, section
    ]]);
    SpreadsheetApp.flush();
    return json_(publicData_());
  } catch (err) {
    console.error(err);
    return fail_("Couldn't save the booking. Try again.");
  } finally {
    lock.releaseLock();
  }
}

/**
 * Cloudflare Turnstile check. Off until the secret key is added in
 * Project Settings > Script properties, as TURNSTILE_SECRET. Once it is on,
 * a booking that didn't come through the web page is refused.
 */
function isPerson_(token) {
  var secret = PropertiesService.getScriptProperties().getProperty('TURNSTILE_SECRET');
  if (!secret) return true;
  if (!token) return false;
  var res = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'post', payload: { secret: secret, response: String(token) }, muteHttpExceptions: true
  });
  return JSON.parse(res.getContentText()).success === true;
}

// Run this once from the editor after adding TURNSTILE_SECRET. It asks Google for
// permission to contact Cloudflare, and the log says whether the key is right.
function testTurnstile() {
  var res = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'post', muteHttpExceptions: true,
    payload: { secret: PropertiesService.getScriptProperties().getProperty('TURNSTILE_SECRET') || '', response: 'test' }
  });
  var codes = JSON.parse(res.getContentText())['error-codes'] || [];
  console.log(codes.indexOf('invalid-input-response') >= 0 ? 'The secret key works.' : 'Problem with the secret key: ' + codes.join(', '));
}

// Counts bookings in 10 minute blocks. Called with the script lock held.
function tooBusy_() {
  var cache = CacheService.getScriptCache(), key = 'n' + Math.floor(Date.now() / 600000);
  var n = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(n), 1200);
  return n > MAX_PER_10_MINUTES;
}

function publicData_() {
  var s = settings_();
  var bookings = bookings_();
  return {
    ok: true,
    title: s['Title'] || 'Flag day',
    contactName: s['Contact name'] || '',
    contactMobile: s['Contact mobile'] || '',
    open: isOpen_(s),
    sections: SECTIONS,
    slots: slots_().map(function (slot) {
      slot.booked = bookings.filter(function (b) { return b.slotId === slot.id; })
        .map(function (b) { return b.section; });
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
  var out = [];
  rows_('Locations').forEach(function (r) {
    var id = r[0].trim(), location = r[1].trim(), date = r[2].trim();
    var from = minutes_(r[3]), to = minutes_(r[4]), places = parseInt(r[5], 10) || 0;
    if (!id || !location || !/^\d{4}-\d{2}-\d{2}$/.test(date) || from === null || to === null) return;
    for (var m = from; m < to; m += SLOT_MINUTES) {
      out.push({ id: id + '@' + time_(m), date: date, start: time_(m), end: time_(Math.min(m + SLOT_MINUTES, to)), location: location, places: places });
    }
  });
  return out;
}

function bookings_() {
  return rows_('Bookings').filter(function (r) { return r[1].trim() && r[6].trim(); }).map(function (r) {
    return { slotId: r[1].trim(), date: r[2].trim(), start: r[3].trim(), end: r[4].trim(), location: r[5].trim(), child: r[6].trim(), mobile: r[7].trim(),
      // Only a real section goes public, never a note typed in that column.
      section: SECTIONS.indexOf((r[8] || '').trim()) < 0 ? '' : r[8].trim() };
  });
}

function minutes_(t) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(String(t).trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function time_(m) { return pad_(Math.floor(m / 60)) + ':' + pad_(m % 60); }

function isOpen_(s) { return (s['Open for bookings'] || '').toLowerCase() === 'yes'; }

function digits_(m) { return String(m).replace(/\D/g, '').slice(-9); }

function pad_(n) { return (n < 10 ? '0' : '') + n; }

function fail_(message) { return json_({ ok: false, error: message }); }

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
