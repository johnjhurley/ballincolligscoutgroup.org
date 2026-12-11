/* =========================================================
   49th Cork Gear Store – check gear out and in
   Talks to the Google Apps Script in tools/gear-tracker/Code.gs
   ========================================================= */

/* Paste the Web app URL from Apps Script (Deploy > Manage deployments)
   between the quotes. Leave empty until the Sheet is set up. */
const GEAR_API_URL = "";

(function () {
  const $ = (id) => document.getElementById(id);

  const notice = $("gearNotice");
  const outBody = $("gearOutBody");
  const outEmpty = $("gearOutEmpty");
  const stockBody = $("gearStockBody");
  const itemSelect = $("gearItem");
  const sectionSelect = $("gearSection");
  const conditionSelect = $("returnCondition");
  const outForm = $("gearOutForm");
  const inForm = $("gearInForm");
  const inPanel = $("gearInPanel");
  const inSummary = $("gearInSummary");
  const outMsg = $("gearOutMsg");
  const inMsg = $("gearInMsg");
  const gate = $("gearGate");
  const gateForm = $("gearGateForm");
  const gateMsg = $("gearGateMsg");
  const main = $("gearMain");
  const userBar = $("gearUserBar");
  const TOKEN_KEY = "49thGearToken";
  let token = "";
  let user = null;
  try { token = sessionStorage.getItem(TOKEN_KEY) || ""; } catch (e) {}

  if (!outForm) return;

  let state = null;
  let returning = null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const iso = (d) =>
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  $("gearDue").min = iso(today);

  function showNotice(text, kind) {
    notice.textContent = text;
    notice.className = "gear-notice" + (kind ? " " + kind : "");
    notice.hidden = !text;
  }

  function setMsg(el, text, kind) {
    el.textContent = text || "";
    el.className = "gear-msg" + (kind ? " " + kind : "");
  }

  function formatDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
    if (!m) return s || "";
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.toLocaleDateString("en-IE", { weekday: "short", day: "numeric", month: "short" });
  }

  function isOverdue(due) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(due || "");
    if (!m) return false;
    return new Date(+m[1], +m[2] - 1, +m[3]) < today;
  }

  function cell(tr, text, cls) {
    const td = document.createElement("td");
    td.textContent = text;
    if (cls) td.className = cls;
    tr.appendChild(td);
    return td;
  }

  function fillSelect(select, values, placeholder) {
    const current = select.value;
    select.innerHTML = "";
    const first = document.createElement("option");
    first.value = "";
    first.textContent = placeholder;
    select.appendChild(first);
    values.forEach((v) => {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = v;
      select.appendChild(o);
    });
    if (values.includes(current)) select.value = current;
  }

  function render(data) {
    state = data;

    fillSelect(sectionSelect, data.sections || [], "Select a section");
    fillSelect(conditionSelect, data.conditions || [], "Select condition");

    // Item list grouped by category
    const current = itemSelect.value;
    itemSelect.innerHTML = '<option value="">Select an item</option>';
    const groups = {};
    (data.items || []).forEach((it) => {
      (groups[it.category] = groups[it.category] || []).push(it);
    });
    Object.keys(groups).sort().forEach((cat) => {
      const og = document.createElement("optgroup");
      og.label = cat;
      groups[cat].forEach((it) => {
        const o = document.createElement("option");
        o.value = it.name;
        o.textContent = it.available === null ? it.name : it.name + " (" + it.available + " available)";
        if (it.available === 0) o.disabled = true;
        og.appendChild(o);
      });
      itemSelect.appendChild(og);
    });
    if (current) itemSelect.value = current;

    // Currently out
    outBody.innerHTML = "";
    const out = data.out || [];
    outEmpty.hidden = out.length > 0;
    out.forEach((row) => {
      const tr = document.createElement("tr");
      const late = isOverdue(row.dueBack);
      if (late) tr.className = "is-overdue";
      cell(tr, row.quantity + " × " + row.item);
      cell(tr, row.borrower + " (" + row.section + ")");
      cell(tr, formatDate(row.checkedOut.slice(0, 10)));
      cell(tr, (late ? "Overdue: " : "") + formatDate(row.dueBack), "gear-due");
      const td = cell(tr, "");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gear-return-btn";
      btn.textContent = "Check in";
      btn.addEventListener("click", () => openReturn(row));
      td.appendChild(btn);
      outBody.appendChild(tr);
    });

    // Stock
    stockBody.innerHTML = "";
    (data.items || [])
      .slice()
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
      .forEach((it) => {
        const tr = document.createElement("tr");
        cell(tr, it.name);
        cell(tr, it.category);
        cell(tr, String(it.out));
        cell(tr, it.available === null ? "–" : String(it.available), it.available === 0 ? "gear-none" : "");
        stockBody.appendChild(tr);
      });
  }

  function openReturn(row) {
    returning = row;
    inSummary.textContent =
      row.quantity + " × " + row.item + ", checked out by " + row.borrower + " (" + row.section + "), due back " + formatDate(row.dueBack) + ".";
    setMsg(inMsg, "");
    inPanel.hidden = false;
    inPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    prefill();
    $("returnBy").focus();
  }

  $("gearInCancel").addEventListener("click", () => {
    returning = null;
    inForm.reset();
    inPanel.hidden = true;
  });

  class AuthError extends Error {}

  // All requests are POSTs (text/plain, so no CORS preflight) carrying the sign-in token.
  async function api(payload) {
    payload.token = token;
    const res = await fetch(GEAR_API_URL, { method: "POST", body: JSON.stringify(payload) });
    const data = await res.json();
    if (!data.ok) {
      if (data.auth) throw new AuthError(data.error || "Please sign in.");
      throw new Error(data.error || "Something went wrong.");
    }
    return data;
  }

  function setToken(t) {
    token = t || "";
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch (e) {}
  }

  function showGate(message) {
    setToken("");
    user = null;
    gate.hidden = false;
    main.hidden = true;
    userBar.hidden = true;
    showNotice("");
    setMsg(gateMsg, message || "", message ? "error" : "");
    $("gearUser").focus();
  }

  function handleError(err, msgEl) {
    if (err instanceof AuthError) return showGate("Your sign-in has expired. Please sign in again.");
    setMsg(msgEl, err.message, "error");
  }

  gateForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    lock(gateForm, true);
    setMsg(gateMsg, "Signing in…");
    try {
      const res = await fetch(GEAR_API_URL, {
        method: "POST",
        body: JSON.stringify({
          action: "login",
          username: $("gearUser").value.trim(),
          password: $("gearPass").value,
        }),
      });
      const data = await res.json();
      lock(gateForm, false);
      if (!data.ok) {
        $("gearPass").value = "";
        return setMsg(gateMsg, data.error || "Could not sign in.", "error");
      }
      setToken(data.token);
      gateForm.reset();
      setMsg(gateMsg, "");
      load();
    } catch (err) {
      lock(gateForm, false);
      setMsg(gateMsg, "Could not reach the Gear Store. Check your connection and try again.", "error");
    }
  });

  $("gearSignOut").addEventListener("click", async () => {
    const t = token;
    showGate("");
    setMsg(gateMsg, "You have signed out.", "ok");
    try {
      await fetch(GEAR_API_URL, { method: "POST", body: JSON.stringify({ action: "logout", token: t }) });
    } catch (e) {}
  });

  function prefill() {
    if (!user) return;
    if (!$("gearBorrower").value) $("gearBorrower").value = user.name;
    if (!sectionSelect.value && user.section) sectionSelect.value = user.section;
    if (!$("returnBy").value) $("returnBy").value = user.name;
  }

  async function load() {
    if (!token) return showGate("");
    showNotice("Loading gear…");
    try {
      const data = await api({ action: "status" });
      user = data.user;
      gate.hidden = true;
      main.hidden = false;
      userBar.hidden = false;
      $("gearUserName").textContent = user.name;
      render(data);
      prefill();
      showNotice("");
    } catch (err) {
      if (err instanceof AuthError) return showGate("");
      showNotice("Could not load the gear list. Check your connection and refresh the page.", "error");
    }
  }

  function lock(form, busy) {
    form.querySelectorAll("button, input, select, textarea").forEach((el) => (el.disabled = busy));
  }

  outForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!GEAR_API_URL) return;
    const f = new FormData(outForm);
    lock(outForm, true);
    setMsg(outMsg, "Saving…");
    try {
      const data = await api({
        action: "checkout",
        item: f.get("item"),
        quantity: f.get("quantity"),
        borrower: f.get("borrower"),
        section: f.get("section"),
        contact: f.get("contact"),
        dueBack: f.get("dueBack"),
        notes: f.get("notes"),
      });
      render(data);
      lock(outForm, false);
      outForm.reset();
      prefill();
      setMsg(outMsg, data.message, "ok");
    } catch (err) {
      lock(outForm, false);
      handleError(err, outMsg);
    }
  });

  inForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!GEAR_API_URL || !returning) return;
    const f = new FormData(inForm);
    lock(inForm, true);
    setMsg(inMsg, "Saving…");
    try {
      const data = await api({
        action: "checkin",
        id: returning.id,
        returnedBy: f.get("returnedBy"),
        condition: f.get("condition"),
        notes: f.get("notes"),
      });
      render(data);
      lock(inForm, false);
      inForm.reset();
      prefill();
      inPanel.hidden = true;
      returning = null;
      setMsg(outMsg, "");
      showNotice(data.message, "ok");
      notice.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (err) {
      lock(inForm, false);
      handleError(err, inMsg);
    }
  });

  if (!GEAR_API_URL) {
    showNotice(
      "The Gear Store is being set up and is not taking records yet. Please speak to a leader to borrow gear.",
      "warn"
    );
    lock(outForm, true);
    return;
  }

  load();
})();
