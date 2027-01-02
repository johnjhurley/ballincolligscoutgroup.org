/* =========================================================
   Spam checks shared by every public form
   (contact, join, bookings, flag day)

   const spam = SpamCheck.attach(form);
   In the submit handler:  if (!spam.passes(event)) return;

   - Cloudflare Turnstile runs quietly in the background.
   - A hidden field that people never see but bots fill in.
   - Anything sent within 3 seconds of the form appearing is suspect.
   - Web links are refused in names and phone numbers, and limited
     in longer messages.
   If one of the first three looks wrong, or Cloudflare doesn't load,
   the visitor is asked a small sum. Nobody is shut out by mistake.
   ========================================================= */
window.SpamCheck = (function () {
  const SITE_KEY = "0x4AAAAAAF23JcH57x0J3Te-";
  const MIN_SECONDS = 3;
  const MAX_LINKS = 2;
  const LINK = /https?:\/\/|www\.|\[url|<a\s/gi;
  const CODE = /\[url|<a\s|<script/i;

  let api = null;
  function loadTurnstile() {
    api = api || new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.onload = () => resolve(window.turnstile);
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return api;
  }

  function make(tag, props, parent) {
    const e = Object.assign(document.createElement(tag), props);
    if (parent) parent.appendChild(e);
    return e;
  }

  let count = 0;

  function attach(form) {
    const id = "spam-check-" + ++count;
    const opened = Date.now();
    const box = document.createElement("div");
    const submit = form.querySelector('button[type="submit"]');
    submit.parentNode.insertBefore(box, submit);

    // Hidden field: off screen, and skipped by keyboards and screen readers.
    const trapWrap = make("div", {}, box);
    trapWrap.setAttribute("aria-hidden", "true");
    trapWrap.style.cssText = "position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden";
    const trap = make("input", { type: "text", name: "homepage", tabIndex: -1, autocomplete: "off" }, trapWrap);

    const widget = make("div", {}, box);
    const question = make("div", { className: "field", hidden: true }, box);
    const label = make("label", { htmlFor: id }, question);
    const answer = make("input", { id: id, type: "text", inputMode: "numeric", autocomplete: "off" }, question);
    const message = make("p", { id: id + "-msg" }, box);
    message.style.cssText = "margin:8px 0;color:#b00020;font-weight:600";
    message.setAttribute("role", "alert");
    answer.setAttribute("aria-describedby", message.id);

    let token = "", widgetId = null, sum = 0;

    loadTurnstile().then((turnstile) => {
      widgetId = turnstile.render(widget, {
        sitekey: SITE_KEY,
        appearance: "interaction-only", // only visible if Cloudflare needs a click
        "response-field": false,        // Google Forms has no use for the token
        callback: (t) => { token = t; },
        "expired-callback": () => { token = ""; },
        "error-callback": () => { token = ""; return true; },
      });
    }).catch(() => { /* blocked or offline: the sum is used instead */ });

    function ask(text) {
      const a = 2 + Math.floor(Math.random() * 7);
      const b = 2 + Math.floor(Math.random() * 7);
      sum = a + b;
      label.textContent = "Quick check: what is " + a + " + " + b + "?";
      answer.value = "";
      question.hidden = false;
      message.textContent = text;
      answer.focus();
    }

    function stop(event, text, field) {
      event.preventDefault();
      message.textContent = text;
      if (field) field.focus();
      return false;
    }

    function badField() {
      return Array.from(form.querySelectorAll('input[type="text"], input[type="tel"], input:not([type]), textarea'))
        .find((f) => {
          if (f === trap || f === answer) return false;
          const links = (f.value.match(LINK) || []).length;
          return f.tagName === "TEXTAREA" ? links > MAX_LINKS || CODE.test(f.value) : links > 0;
        });
    }

    return {
      // True if the form can be sent. Otherwise stops it and tells the visitor why.
      passes(event) {
        message.textContent = "";

        const bad = badField();
        if (bad) {
          return stop(event, bad.tagName === "TEXTAREA"
            ? "Please use " + MAX_LINKS + " web links or fewer, as plain text, then send again."
            : "Please take the web link out of this box, then send again.", bad);
        }

        const suspect = trap.value || !token || Date.now() - opened < MIN_SECONDS * 1000;
        if (suspect && !(sum && Number(answer.value.trim()) === sum)) {
          event.preventDefault();
          ask(sum ? "That answer isn't right. Please try this one." : "Please answer this, then send again.");
          return false;
        }

        trap.disabled = true; // keep it out of what is sent to Google
        return true;
      },
      token: () => token,
      // Cloudflare tokens work once, so get a new one before another try.
      reset() {
        token = "";
        if (widgetId !== null) window.turnstile.reset(widgetId);
      },
    };
  }

  return { attach };
})();
