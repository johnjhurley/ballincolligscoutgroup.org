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
   account, then **Advanced → Go to (project name) → Allow**. This lets the
   script write to this Sheet only.

Back in the Sheet you now have two tabs:

- **Gear**: the list of gear people can borrow. Add, rename or delete rows.
  Put a number in **Total quantity** to show how many are available on the page
  and stop people checking out more than you have. Leave it blank if you don't
  want to count that item.
- **Movements**: every check-out and check-in. Leaders can see names, phone
  numbers and condition notes here. Don't rename the columns.

## 2. Publish the script as a web app

1. In Apps Script, click **Deploy → New deployment**.
2. Click the cog next to "Select type" and choose **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**.
4. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).

## 3. Connect the website

Open `assets/js/gear.js` and paste the URL between the quotes:

```js
const GEAR_API_URL = "https://script.google.com/macros/s/.../exec";
```

Commit and publish the site. The Gear Store page will start working.

## Optional: require a Group code

The page is public. To stop people outside the Group making entries:

1. In Apps Script, open **Project Settings** (the cog on the left).
2. Under **Script properties**, add a property named `GROUP_CODE` with a code
   you share with members, for example at meetings or in the parents' group.

The page will then ask for the code. Change it at any time the same way.

## Changing the script later

If you edit `Code.gs`, go to **Deploy → Manage deployments**, click the pencil,
choose **Version: New version** and **Deploy**. The URL stays the same.

## Privacy

The public page shows only first name and initial, section and dates. Phone
numbers and emails stay in the Sheet, which only people you share it with can
open. Delete old rows from **Movements** when they are no longer needed.
