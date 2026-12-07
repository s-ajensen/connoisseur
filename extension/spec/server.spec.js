import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { extensionDirectory } from "./helpers/extension.js";

const server = await import(new URL("server.js", extensionDirectory));
const { serverUrl } = await import(new URL("config.js", extensionDirectory));

const session = { secret: "niko-secret", user: { id: 1, nickname: "Niko Bellic", avatarUrl: null } };

describe("the server client", () => {
  const realFetch = globalThis.fetch;
  let requests;

  function answerWith(status, body) {
    globalThis.fetch = async (url, options) => {
      requests.push({ url, ...options });
      return { status, json: async () => body };
    };
  }

  beforeEach(() => {
    requests = [];
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("answers status 0 when it cannot reach the server", async () => {
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };

    assert.deepEqual(await server.requestCode("niko@liberty-city.example"), { status: 0 });
    assert.deepEqual(await server.logIn("niko@liberty-city.example", "12345678"), { status: 0, session: null });
    assert.deepEqual(await server.logOut("niko-secret"), { status: 0 });
    assert.deepEqual(await server.listRecommendations("niko-secret"), { status: 0, listing: null });
    assert.deepEqual(await server.readSettings("niko-secret"), { status: 0, settings: null });
    assert.deepEqual(await server.listFriends("niko-secret"), { status: 0, friends: null });
  });

  it("answers no session when the server refuses the code", async () => {
    answerWith(403);

    assert.deepEqual(await server.logIn("niko@liberty-city.example", "12345678"), { status: 403, session: null });
  });

  it("answers no listing, no settings and no friends when the server does not know the session", async () => {
    answerWith(401);

    assert.deepEqual(await server.listRecommendations("niko-secret"), { status: 401, listing: null });
    assert.deepEqual(await server.readSettings("niko-secret"), { status: 401, settings: null });
    assert.deepEqual(await server.listFriends("niko-secret"), { status: 401, friends: null });
  });

  it("asks the server to send a code to an email address", async () => {
    answerWith(204);

    assert.deepEqual(await server.requestCode("niko@liberty-city.example"), { status: 204 });
    assert.deepEqual(requests, [
      {
        url: `${serverUrl}/session/code`,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "niko@liberty-city.example" }),
      },
    ]);
  });

  it("logs in with an email address and a code, answering the session", async () => {
    answerWith(201, session);

    assert.deepEqual(await server.logIn("niko@liberty-city.example", "1234-5678"), { status: 201, session });
    assert.deepEqual(requests, [
      {
        url: `${serverUrl}/session`,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "niko@liberty-city.example", code: "1234-5678" }),
      },
    ]);
  });

  it("logs out with the session's secret", async () => {
    answerWith(204);

    assert.deepEqual(await server.logOut("niko-secret"), { status: 204 });
    assert.deepEqual(requests, [
      {
        url: `${serverUrl}/session`,
        method: "DELETE",
        headers: { Authorization: "Bearer niko-secret" },
        body: undefined,
      },
    ]);
  });

  it("recommends videos with the session's secret", async () => {
    answerWith(204);

    assert.deepEqual(await server.recommend("niko-secret", ["LibertyCity"]), { status: 204 });
    assert.deepEqual(requests, [
      {
        url: `${serverUrl}/recommendations`,
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer niko-secret" },
        body: JSON.stringify({ videoIds: ["LibertyCity"] }),
      },
    ]);
  });

  it("un-recommends a video with the session's secret", async () => {
    answerWith(204);

    assert.deepEqual(await server.unrecommend("niko-secret", "LibertyCity"), { status: 204 });
    assert.deepEqual(requests, [
      {
        url: `${serverUrl}/recommendations/LibertyCity`,
        method: "DELETE",
        headers: { Authorization: "Bearer niko-secret" },
        body: undefined,
      },
    ]);
  });

  it("marks a video with a status, with the session's secret", async () => {
    answerWith(204);

    assert.deepEqual(await server.markVideo("niko-secret", "LibertyCity", "skipped"), { status: 204 });
    assert.deepEqual(requests, [
      {
        url: `${serverUrl}/video-statuses/LibertyCity`,
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: "Bearer niko-secret" },
        body: JSON.stringify({ status: "skipped" }),
      },
    ]);
  });

  it("saves changed settings with the session's secret", async () => {
    answerWith(204);

    assert.deepEqual(await server.saveSettings("niko-secret", { replacementRatio: 0.4 }), { status: 204 });
    assert.deepEqual(requests, [
      {
        url: `${serverUrl}/settings`,
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: "Bearer niko-secret" },
        body: JSON.stringify({ replacementRatio: 0.4 }),
      },
    ]);
  });

  it("lists recommendations with the session's secret, answering the listing", async () => {
    const listing = { friends: [], recommendations: [], ownVideoIds: ["LibertyCity"] };
    answerWith(200, listing);

    assert.deepEqual(await server.listRecommendations("niko-secret"), { status: 200, listing });
    assert.deepEqual(requests, [
      {
        url: `${serverUrl}/recommendations`,
        method: "GET",
        headers: { Authorization: "Bearer niko-secret" },
        body: undefined,
      },
    ]);
  });

  it("reads the settings with the session's secret, answering them", async () => {
    const settings = { replacementRatio: 0.25, mutedFriends: [2184] };
    answerWith(200, settings);

    assert.deepEqual(await server.readSettings("niko-secret"), { status: 200, settings });
    assert.deepEqual(requests, [
      {
        url: `${serverUrl}/settings`,
        method: "GET",
        headers: { Authorization: "Bearer niko-secret" },
        body: undefined,
      },
    ]);
  });

  it("lists the friends with the session's secret, answering them", async () => {
    const friends = [{ id: 2184, nickname: "Roman Bellic", avatarUrl: "https://avatars.example/roman.jpg" }];
    answerWith(200, { friends });

    assert.deepEqual(await server.listFriends("niko-secret"), { status: 200, friends });
    assert.deepEqual(requests, [
      {
        url: `${serverUrl}/friends`,
        method: "GET",
        headers: { Authorization: "Bearer niko-secret" },
        body: undefined,
      },
    ]);
  });
});
