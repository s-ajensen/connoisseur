const VIEWS = ["email-form", "code-form", "profile"];

const CODE_REQUEST_MESSAGES = {
  400: "Enter the email address of your Friendly account.",
  404: "Friendly does not know that address.",
};

const LOGIN_MESSAGES = {
  400: "Enter the eight digits from the email.",
  403: "That code is wrong or has expired.",
};

export async function showPopup(popup) {
  const { document, storage } = popup;
  document.getElementById("email-form").addEventListener("submit", (event) => handle(event, requestCode, popup));
  document.getElementById("code-form").addEventListener("submit", (event) => handle(event, logIn, popup));
  document.getElementById("start-over").addEventListener("click", (event) => handle(event, startOver, popup));
  document.getElementById("sign-out").addEventListener("click", (event) => handle(event, signOut, popup));
  document.getElementById("share").addEventListener("input", () => showPercent(document));
  document.getElementById("share").addEventListener("change", (event) => handle(event, saveRatio, popup));

  const { session, pendingEmail } = await storage.get(["session", "pendingEmail"]);
  if (session) await loadProfile(popup, session);
  else if (pendingEmail) showCodeForm(document, pendingEmail);
  else showView(document, "email-form");
}

function handle(event, action, popup) {
  event.preventDefault();
  return action(popup);
}

async function requestCode({ document, storage, server }) {
  const email = document.getElementById("email").value;
  const { status } = await server.requestCode(email);
  if (status !== 204) return say(document, CODE_REQUEST_MESSAGES[status] ?? "Could not send a code. Try again.");
  await storage.set({ pendingEmail: email });
  showCodeForm(document, email);
}

async function logIn(popup) {
  const { document, storage, server } = popup;
  const { pendingEmail } = await storage.get("pendingEmail");
  const { status, session } = await server.logIn(pendingEmail, document.getElementById("code").value);
  if (status !== 201) return say(document, LOGIN_MESSAGES[status] ?? "Could not log in. Try again.");
  await storage.remove("pendingEmail");
  await storage.set({ session });
  await loadProfile(popup, session);
}

async function startOver({ document, storage }) {
  await storage.remove("pendingEmail");
  showView(document, "email-form");
}

async function signOut(popup) {
  const { document, storage, server } = popup;
  const { session } = await storage.get("session");
  const { status } = await server.logOut(session.secret);
  if (status !== 204 && status !== 401) return say(document, "Could not sign out. Try again.");
  await forgetSession(popup);
}

async function saveRatio(popup) {
  const { document, storage, server } = popup;
  const { session, settings } = await storage.get(["session", "settings"]);
  const replacementRatio = Number(document.getElementById("share").value) / 100;
  const { status } = await server.saveSettings(session.secret, { replacementRatio });
  if (status === 401) return forgetSession(popup);
  if (status !== 204) {
    showRatio(document, settings.replacementRatio);
    return say(document, "Could not save. Try again.");
  }
  await storage.set({ settings: { ...settings, replacementRatio } });
  say(document, "");
}

async function loadProfile(popup, session) {
  const { document, storage, server } = popup;
  const { status, settings } = await server.readSettings(session.secret);
  if (status === 401) return forgetSession(popup);
  showProfile(document, session.user);
  document.getElementById("share").disabled = status !== 200;
  if (status !== 200) return say(document, "Could not load your settings.");
  await storage.set({ settings });
  showRatio(document, settings.replacementRatio);
}

async function forgetSession({ document, storage }) {
  await storage.remove("session");
  showView(document, "email-form");
}

function showCodeForm(document, email) {
  document.getElementById("sent-to").textContent = email;
  showView(document, "code-form");
}

function showProfile(document, user) {
  const avatar = document.getElementById("avatar");
  avatar.hidden = !user.avatarUrl;
  if (user.avatarUrl) avatar.src = user.avatarUrl;
  document.getElementById("nickname").textContent = user.nickname;
  showView(document, "profile");
}

function showRatio(document, replacementRatio) {
  document.getElementById("share").value = Math.round(replacementRatio * 100);
  showPercent(document);
}

function showPercent(document) {
  document.getElementById("share-shown").textContent = `${document.getElementById("share").value}%`;
}

function showView(document, shown) {
  for (const view of VIEWS) document.getElementById(view).hidden = view !== shown;
  say(document, "");
}

function say(document, message) {
  document.getElementById("message").textContent = message;
}
