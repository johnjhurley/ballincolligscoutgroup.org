# Flag day sign-up

`flagday.html` shows the slots. Bookings are stored in a private Google Sheet through `Code.gs`.
Until `API_URL` is filled in, the page is a preview with made-up bookings and saves nothing.

## Connect it

1. Create a Google Sheet, then open Extensions > Apps Script.
2. Replace the code there with `Code.gs`, save, then run `setup` and approve the permission request.
3. In the Sheet's Settings tab, add the contact name and mobile. Both show on the public page.
4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
5. Paste the link ending in `/exec` into `API_URL` in `flagday.html`.
6. Make a test booking, check it appears in the Bookings tab, then delete that row.

## Update the script

After `Code.gs` changes here, the live script has to be updated by hand:

1. Open the Sheet, then Extensions > Apps Script. Replace all the code with the new `Code.gs` and save. Don't run `setup` again.
2. Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy. This keeps the same `/exec` link. "New deployment" would make a different link that the page doesn't use.

The section question appears on the page once the updated script is live. Bookings made before then have a blank Section: type Beavers, Cubs, Scouts or Ventures in column I to show it on the page.

## Run it

- Shopping centres: edit the Locations tab. Use one row per centre per day. Change names, delete rows you don't need, or add more.
  - ID: anything, but different on every row. Don't change it once that row has bookings.
  - Date as 2027-01-23, times as 09:00. The page splits the hours into 2 hour slots (09:00 to 17:00 gives four slots). To change the length, edit `SLOT_MINUTES` at the top of `Code.gs`.
  - Children per slot: how many are needed at that centre in each 2 hour slot. (A sheet made before this change has the heading "Children per hour"; it works the same.)
- Cancel a booking: delete its row in Bookings.
- Close bookings: set "Open for bookings" to No in Settings.
- After the flag day: delete all rows in Bookings. The form promises parents this.

Keep the Sheet private. It holds full names, sections and mobiles. The page shows only the section of each booking.

## Spam checks

The script limits bookings to 12 per mobile number and 40 in any 10 minutes.
It can also refuse bookings that didn't come through the web page, using Cloudflare Turnstile:

1. In Cloudflare, open Turnstile, pick the website's widget and copy its **secret key**. Keep it private. Never put it in this repository.
2. In Apps Script, open Project Settings > Script properties and add `TURNSTILE_SECRET` with that key.
3. Run `testTurnstile` once in the editor and allow access. The log should say "The secret key works."
4. Only then, Deploy > Manage deployments > Edit > New version.

Step 3 is needed for every update from a version without these checks, even if you leave the key out,
because the script now needs permission to contact Cloudflare.
