(() => {
  const form = document.querySelector("#signup");
  const email = document.querySelector("#email");
  const error = document.querySelector("#email-error");
  const success = document.querySelector("#success");
  const button = form.querySelector("button");
  const endpoint = window.UNITRANSIT_CONFIG?.waitlistEndpoint?.trim();
  let submitting = false;

  function validate() {
    const valid = email.value.trim() !== "" && email.validity.valid;
    email.setAttribute("aria-invalid", String(!valid));
    error.textContent = valid ? "" : "Enter a valid email address to continue.";
    return valid;
  }
  email.addEventListener("input", () => {
    if (email.getAttribute("aria-invalid") === "true") validate();
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitting) return;
    email.value = email.value.trim();
    if (!validate()) { email.focus(); return; }
    if (!endpoint) {
      error.textContent = "Preview only. Waitlist signup will open when submissions are connected.";
      return;
    }
    submitting = true;
    button.disabled = true;
    button.textContent = "Joining…";
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.value })
      });
      let data = null;
      if (typeof response.json === "function") {
        try { data = await response.json(); } catch {}
      }
      if (!response.ok) {
        error.textContent = data?.error || "Couldn’t join the waitlist. Please try again.";
        return;
      }
      form.hidden = true;
      success.textContent = data?.message || "You’re on the list! Watch your inbox for UniTransit updates.";
      success.hidden = false;
      success.focus();
    } catch {
      error.textContent = "Couldn’t join the waitlist. Please try again.";
    } finally {
      submitting = false;
      button.disabled = false;
      button.innerHTML = 'Join waitlist <span aria-hidden="true">→</span>';
    }
  });
})();
