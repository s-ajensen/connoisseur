import { readShare } from "../settings.js";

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
  document.getElementById("share").addEventListener("input", (event) => handle(event, setShare, popup));
  showShare(document, await readShare(storage));

  const { session, pendingEmail } = await storage.get(["session", "pendingEmail"]);
  if (session) showProfile(document, session.user);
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

async function logIn({ document, storage, server }) {
  const { pendingEmail } = await storage.get("pendingEmail");
  const { status, session } = await server.logIn(pendingEmail, document.getElementById("code").value);
  if (status !== 201) return say(document, LOGIN_MESSAGES[status] ?? "Could not log in. Try again.");
  await storage.remove("pendingEmail");
  await storage.set({ session });
  showProfile(document, session.user);
}

async function startOver({ document, storage }) {
  await storage.remove("pendingEmail");
  showView(document, "email-form");
}

async function signOut({ document, storage, server }) {
  const { session } = await storage.get("session");
  const { status } = await server.logOut(session.secret);
  if (status !== 204 && status !== 401) return say(document, "Could not sign out. Try again.");
  await storage.remove("session");
  showView(document, "email-form");
}

async function setShare({ document, storage }) {
  const share = Number(document.getElementById("share").value) / 100;
  await storage.set({ share });
  showShare(document, share);
}

function showShare(document, share) {
  const percent = Math.round(share * 100);
  document.getElementById("share").value = percent;
  document.getElementById("share-shown").textContent = `${percent}%`;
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

function showView(document, shown) {
  for (const view of VIEWS) document.getElementById(view).hidden = view !== shown;
  say(document, "");
}

function say(document, message) {
  document.getElementById("message").textContent = message;
}
