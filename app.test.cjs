const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function setup(endpoint, fetchImpl) {
  function element() {
    return {
      value: "", textContent: "", hidden: false, disabled: false,
      validity: { valid: true }, attrs: {}, listeners: {},
      setAttribute(key, value) { this.attrs[key] = value; },
      getAttribute(key) { return this.attrs[key]; },
      addEventListener(type, fn) { this.listeners[type] = fn; },
      focus() { this.focused = true; }
    };
  }
  const form = element(), email = element(), error = element();
  const success = element(), button = element();
  success.hidden = true;
  form.querySelector = () => button;
  const elements = { "#signup": form, "#email": email, "#email-error": error, "#success": success };
  vm.runInNewContext(fs.readFileSync("app.js", "utf8"), {
    document: { querySelector: key => elements[key] },
    window: { UNITRANSIT_CONFIG: { waitlistEndpoint: endpoint } },
    fetch: fetchImpl
  });
  const submit = () => form.listeners.submit({ preventDefault() {} });
  return { form, email, error, success, button, submit };
}

test("empty email is rejected and focused", async () => {
  const ui = setup("", () => { throw Error("Unexpected request"); });
  await ui.submit();
  assert.equal(ui.email.focused, true);
  assert.equal(ui.email.attrs["aria-invalid"], "true");
  assert.match(ui.error.textContent, /valid email/);
});

test("unconfigured preview never claims signup", async () => {
  const ui = setup("", () => { throw Error("Unexpected request"); });
  ui.email.value = "student@university.edu";
  await ui.submit();
  assert.match(ui.error.textContent, /Preview only/);
  assert.equal(ui.success.hidden, true);
});

test("successful response sends email and displays confirmation", async () => {
  let request;
  const ui = setup("/waitlist", async (url, options) => {
    request = { url, ...options };
    return { ok: true };
  });
  ui.email.value = " student@university.edu ";
  await ui.submit();
  assert.equal(request.url, "/waitlist");
  assert.equal(request.method, "POST");
  assert.deepEqual(JSON.parse(request.body), { email: "student@university.edu" });
  assert.equal(ui.form.hidden, true);
  assert.equal(ui.success.hidden, false);
  assert.equal(ui.success.focused, true);
});

test("failed request leaves form available for retry", async () => {
  const ui = setup("/waitlist", async () => { throw Error("offline"); });
  ui.email.value = "student@university.edu";
  await ui.submit();
  assert.match(ui.error.textContent, /try again/);
  assert.equal(ui.form.hidden, false);
  assert.equal(ui.button.disabled, false);
});
