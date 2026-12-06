import { createSettingsView } from "./settings-view.js";
import { forgetSession, say, showView } from "./views.js";

const CODE_REQUEST_MESSAGES = {
  400: "Enter the email address of your Friendly account.",
  404: "Friendly does not know that address.",
};

const LOGIN_MESSAGES = {
  400: "Enter the eight digits from the email.",
  403: "That code is wrong or has expired.",
};

export async function showPopup(popup) {
  const page = { ...popup, loadSettings: createSettingsView(popup) };
  const { document, storage } = page;
  document.getElementById("email-form").addEventListener("submit", (event) => handle(event, requestCode, page));
  document.getElementById("code-form").addEventListener("submit", (event) => handle(event, logIn, page));
  document.getElementById("start-over").addEventListener("click", (event) => handle(event, startOver, page));
  document.getElementById("sign-out").addEventListener("click", (event) => handle(event, signOut, page));

  const { session, pendingEmail } = await storage.get(["session", "pendingEmail"]);
  if (session) await showProfile(page, session.user);
  else if (pendingEmail) showCodeForm(document, pendingEmail);
  else showView(document, "email-form");
}

function handle(event, action, page) {
  event.preventDefault();
  return action(page);
}

async function requestCode({ document, storage, server }) {
  const email = document.getElementById("email").value;
  const { status } = await server.requestCode(email);
  if (status !== 204) return say(document, CODE_REQUEST_MESSAGES[status] ?? "Could not send a code. Try again.");
  await storage.set({ pendingEmail: email });
  showCodeForm(document, email);
}

async function logIn(page) {
  const { document, storage, server } = page;
  const { pendingEmail } = await storage.get("pendingEmail");
  const { status, session } = await server.logIn(pendingEmail, document.getElementById("code").value);
  if (status !== 201) return say(document, LOGIN_MESSAGES[status] ?? "Could not log in. Try again.");
  await storage.remove("pendingEmail");
  await storage.set({ session });
  await showProfile(page, session.user);
}

async function startOver({ document, storage }) {
  await storage.remove("pendingEmail");
  showView(document, "email-form");
}

async function signOut(page) {
  const { document, storage, server } = page;
  const { session } = await storage.get("session");
  const { status } = await server.logOut(session.secret);
  if (status !== 204 && status !== 401) return say(document, "Could not sign out. Try again.");
  await forgetSession(page);
}

function showCodeForm(document, email) {
  document.getElementById("sent-to").textContent = email;
  showView(document, "code-form");
}

async function showProfile({ document, loadSettings }, user) {
  const avatar = document.getElementById("avatar");
  avatar.hidden = !user.avatarUrl;
  if (user.avatarUrl) avatar.src = user.avatarUrl;
  document.getElementById("nickname").textContent = user.nickname;
  showView(document, "profile");
  await loadSettings();
}
