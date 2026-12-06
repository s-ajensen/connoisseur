export const serverUrl = "http://127.0.0.1:3200";

export async function requestCode(email) {
  const response = await send("POST", "/session/code", { body: { email } });
  return { status: response.status };
}

export async function logIn(email, code) {
  const response = await send("POST", "/session", { body: { email, code } });
  return { status: response.status, session: response.status === 201 ? await response.json() : null };
}

export async function logOut(secret) {
  const response = await send("DELETE", "/session", { secret });
  return { status: response.status };
}

export async function listRecommendations(secret) {
  const response = await send("GET", "/recommendations", { secret });
  return { status: response.status, listing: response.status === 200 ? await response.json() : null };
}

export async function recommend(secret, videoIds) {
  const response = await send("POST", "/recommendations", { secret, body: { videoIds } });
  return { status: response.status };
}

export async function unrecommend(secret, videoId) {
  const response = await send("DELETE", `/recommendations/${videoId}`, { secret });
  return { status: response.status };
}

export async function markVideo(secret, videoId, status) {
  const response = await send("PUT", `/video-statuses/${videoId}`, { secret, body: { status } });
  return { status: response.status };
}

export async function readSettings(secret) {
  const response = await send("GET", "/settings", { secret });
  return { status: response.status, settings: response.status === 200 ? await response.json() : null };
}

export async function saveSettings(secret, changes) {
  const response = await send("PUT", "/settings", { secret, body: changes });
  return { status: response.status };
}

export async function listFriends(secret) {
  const response = await send("GET", "/friends", { secret });
  return { status: response.status, friends: response.status === 200 ? (await response.json()).friends : null };
}

async function send(method, path, { body, secret } = {}) {
  try {
    return await fetch(serverUrl + path, {
      method,
      headers: buildHeaders(body, secret),
      body: body && JSON.stringify(body),
    });
  } catch {
    return { status: 0 };
  }
}

function buildHeaders(body, secret) {
  return {
    ...(body && { "Content-Type": "application/json" }),
    ...(secret && { Authorization: `Bearer ${secret}` }),
  };
}
