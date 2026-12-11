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

Back in the Sheet you now have two tabs:

- **Movements**: every check-out and check-in. Leaders can see names, phone
  numbers and condition notes here. Don't rename the columns.
- **Gear**: a starter gear list. It is only used if you don't link the QM
  inventory (step 2).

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

Commit and publish the site. The Gear Store page will start working.

## Recommended: require a Group code

The website is public. Without a code, anyone could see the gear list and who
has gear out, and could make entries. To keep the Gear Store to members:

1. In Apps Script, open **Project Settings** (the cog on the left).
2. Under **Script properties**, add a property named `GROUP_CODE` with a code
   you share with members, for example at meetings or in the parents' group.

The page then asks for the code before showing anything. Each phone or computer
remembers it. Change the code at any time the same way; everyone will be asked
for the new one.

## Changing the script later

If you edit `Code.gs`, go to **Deploy → Manage deployments**, click the pencil,
choose **Version: New version** and **Deploy**. The URL stays the same.

## Privacy

The public page shows only first name and initial, section and dates. Phone
numbers and emails stay in the Sheet, which only people you share it with can
open. Delete old rows from **Movements** when they are no longer needed.
