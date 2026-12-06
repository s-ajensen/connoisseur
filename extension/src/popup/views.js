const VIEWS = ["email-form", "code-form", "profile"];

export async function forgetSession({ document, storage }) {
  await storage.remove("session");
  showView(document, "email-form");
}

export function showView(document, shown) {
  for (const view of VIEWS) document.getElementById(view).hidden = view !== shown;
  say(document, "");
}

export function say(document, message) {
  document.getElementById("message").textContent = message;
}
