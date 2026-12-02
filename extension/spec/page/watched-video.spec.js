import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openPage, watcherScripts } from "./helpers/page.js";
import { createFakeRuntime } from "./helpers/fake-runtime.js";
import { createManualSchedule } from "./helpers/manual-schedule.js";

async function open(path) {
  const page = openPage("", { scripts: watcherScripts, path });
  const runtime = createFakeRuntime();
  const schedule = createManualSchedule();
  page.watchPage({ document: page.document, runtime, schedule });
  await schedule.settle();
  return { page, runtime, schedule };
}

async function changePage(page, schedule) {
  page.document.body.insertAdjacentHTML("beforeend", "<span></span>");
  await schedule.settle();
}

function listMarked(runtime) {
  return runtime.sentMessages.filter((message) => message.markVideo);
}

describe("the video a page plays", () => {
  it("is not reported on a page that plays no video", async () => {
    const { runtime } = await open("/feed/subscriptions");

    assert.deepEqual(listMarked(runtime), []);
  });

  it("is reported to the worker as seen, once", async () => {
    const { page, runtime, schedule } = await open("/watch?v=LibertyCity");

    await changePage(page, schedule);

    assert.deepEqual(listMarked(runtime), [{ markVideo: "LibertyCity", status: "seen" }]);
  });

  it("is reported again when YouTube moves on to another video without loading a new page", async () => {
    const { page, runtime, schedule } = await open("/watch?v=LibertyCity");

    page.history.pushState({}, "", "/watch?v=BohanBridge");
    await changePage(page, schedule);

    assert.deepEqual(listMarked(runtime), [
      { markVideo: "LibertyCity", status: "seen" },
      { markVideo: "BohanBridge", status: "seen" },
    ]);
  });
});
