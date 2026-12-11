# Gear Store setup (about 10 minutes)

The Gear Store page (`gear.html`) records gear going out and coming back in a
Google Sheet. The Sheet runs a small script (`Code.gs` in this folder) that the
page talks to. Do this once, signed in to the Group's Google account.

## 1. Create the Sheet and add the script

1. Go to https://sheets.new and name the sheet **49th Cork Gear Store**.
2. Open **Extensions → Apps Script**.
3. Delete everything in the editor, then paste in the whole of `Code.gs`.
4. Click **Save** (the disk icon).
5. In the function list at the top, choose **setup**, then click **Run**.
6. Google asks for permission. Click **Review permissions**, choose the Group
   account, then **Advanced → Go to (project name) → Allow**. Google lists
   access to your spreadsheets: the script writes to this Sheet and reads the
   QM inventory, nothing else.

Back in the Sheet you now have three tabs:

- **Movements**: every check-out and check-in. Leaders can see names, phone
  numbers and condition notes here. Don't rename the columns.
- **Gear**: a starter gear list. It is only used if you don't link the QM
  inventory (step 2).
- **Users**: the people who can sign in (step 5).

## 2. Link the QM inventory as the gear list

The Gear Store reads its list of gear from the QM inventory sheet
(**1. Gear Inventory 09/26**), so there is only one list to keep up to date.
It uses the **Name**, **Quantity** and **Category** columns. Prices, photos and
notes are never shown on the website.

1. Open the inventory sheet and copy its ID: the long code in the web address
   between `/d/` and `/edit`.
2. In Apps Script, open **Project Settings** (the cog on the left).
3. Under **Script properties**, add a property named `INVENTORY_SHEET_ID` and
   paste the ID as its value. Save.
4. The Google account that deploys the script (step 3) must be able to open
   the inventory sheet. Viewer access is enough.

When the QM changes a quantity or adds an item in the inventory, the Gear Store
shows it straight away. Keep the item names the same once gear is checked out,
because check-ins are matched by name.

If an item's name appears twice in the inventory, the Gear Store adds the
quantities together.

## 3. Publish the script as a web app

1. In Apps Script, click **Deploy → New deployment**.
2. Click the cog next to "Select type" and choose **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**.
4. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).

## 4. Connect the website

Open `assets/js/gear.js` and paste the URL between the quotes:

```js
const GEAR_API_URL = "https://script.google.com/macros/s/.../exec";
```

Commit and publish the site. The Gear Store page will ask people to sign in.

## 5. Add the people who can sign in

Everyone needs a username and password to see or use the Gear Store. Nothing
(gear list, who has what, or the forms) works without signing in.

On the **Users** tab of the Gear Store Sheet, add one row per person:

| Username | Password | Name | Section | Active | Last sign-in |
| --- | --- | --- | --- | --- | --- |
| cillian | (type a password) | Cillian O'Toole | Leaders | Yes | (filled in automatically) |

- **Username**: one word, no spaces. Capital letters don't matter.
- **Password**: type it in. The first time that person signs in, the script
  replaces it with a scrambled (hashed) version, so the real password is never
  left in the Sheet. To scramble all new passwords straight away, use the
  **Gear Store → Secure passwords now** menu in the Sheet (reload the Sheet if
  you don't see the menu).
- **Name** and **Section**: filled in for them on the check-out form.
  Section must be one of Beavers, Cubs, Scouts, Ventures, Rovers, Leaders, Other.
- **Active**: put **No** to stop someone signing in, without deleting them.

To reset a forgotten password, type a new one over the scrambled text in the
**Password** cell and tell the person.

Sign-ins last 6 hours, or until the browser is closed. After 5 wrong passwords
for a username, that username is locked for 15 minutes.

Keep the Gear Store Sheet shared with leaders only: it holds names, phone
numbers and the Users tab.

## Changing the script later

If you edit `Code.gs`, go to **Deploy → Manage deployments**, click the pencil,
choose **Version: New version** and **Deploy**. The URL stays the same.

## Privacy

Only signed-in members can see the Gear Store. They see other borrowers' first
name and initial, section and dates. Phone numbers and emails stay in the
Sheet, which only people you share it with can open. Every check-out and
check-in also records which username made it. Delete old rows from **Movements** when they are no longer needed.
