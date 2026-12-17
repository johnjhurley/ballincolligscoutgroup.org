# Bucket collection sign-up

`bucket-collection.html` shows the slots. Bookings are stored in a private Google Sheet through `Code.gs`.
Until `API_URL` is filled in, the page is a preview with made-up bookings and saves nothing.

## Connect it

1. Create a Google Sheet, then open Extensions > Apps Script.
2. Replace the code there with `Code.gs`, save, then run `setup` and approve the permission request.
3. In the Sheet's Settings tab, add the contact name and mobile. Both show on the public page.
4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
5. Paste the link ending in `/exec` into `API_URL` in `bucket-collection.html`.
6. Make a test booking, check it appears in the Bookings tab, then delete that row.

## Run it

- Times, locations and places: edit the Slots tab. Each row needs its own Slot ID. Don't change an ID once it has bookings.
- Cancel a booking: delete its row in Bookings.
- Close bookings: set "Open for bookings" to No in Settings.
- After the collection: delete all rows in Bookings. The form promises parents this.

Keep the Sheet private. It holds full names and mobiles. The page shows only a first name and initial.
