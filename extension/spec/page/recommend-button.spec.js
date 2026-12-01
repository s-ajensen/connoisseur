import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openPage } from "./helpers/page.js";
import { createFakeRuntime } from "./helpers/fake-runtime.js";
import { createManualSchedule } from "./helpers/manual-schedule.js";
import { drawMenuLikeYouTube, watchPage, youtubeButtons } from "./helpers/watch-page.js";

const SCRIPTS = [
  "page-world/element-data.js",
  "page/placements.js",
  "page/avatars.js",
  "page/element-data.js",
  "page/video-details.js",
  "page/tile-data.js",
  "page/slots.js",
  "page/friendly-icon.js",
  "page/recommend-button.js",
  "page/watcher.js",
];

async function watch({ path = "/watch?v=LibertyCity", ownVideoIds = [], acceptChanges = true } = {}) {
  const page = openPage(watchPage, { scripts: SCRIPTS, path });
  const { menu, written } = drawMenuLikeYouTube(page);
  const runtime = createFakeRuntime({}, { ownVideoIds, acceptChanges });
  const schedule = createManualSchedule();
  page.watchPage({ document: page.document, runtime, schedule });
  await schedule.settle();
  return { page, menu, written, runtime, schedule };
}

function listButtons(menu) {
  return Array.from(menu.querySelector("#top-level-buttons-computed").children, (child) =>
    child.querySelector("button") ? child.querySelector("button").getAttribute("aria-label") : "likes",
  );
}

function findButton(menu, label) {
  return menu.querySelector(`button[aria-label="${label}"]`);
}

async function press(menu, schedule, label) {
  findButton(menu, label).click();
  await schedule.settle();
}

function listChanges(runtime) {
  return runtime.sentMessages.filter((message) => message.recommend || message.unrecommend);
}

describe("the recommend button", () => {
  it("is not drawn on a page that plays no video", async () => {
    const { menu, runtime } = await watch({ path: "/" });

    assert.deepEqual(listButtons(menu), ["likes", "Share"]);
    assert.deepEqual(runtime.sentMessages, []);
  });

  it("is not drawn when nobody is logged in", async () => {
    const { menu, written } = await watch({ ownVideoIds: null });

    assert.deepEqual(listButtons(menu), ["likes", "Share"]);
    assert.equal(written.length, 1);
  });

  it("goes back to Recommend when the change is refused", async () => {
    const { menu, schedule } = await watch({ acceptChanges: false });

    await press(menu, schedule, "Recommend");

    assert.deepEqual(listButtons(menu), ["likes", "Recommend", "Share"]);
  });

  it("is drawn by YouTube between the likes and Share, with the Friendly icon", async () => {
    const { menu } = await watch();
    const drawn = findButton(menu, "Recommend");
    const [, added] = menu.data.topLevelButtons;

    assert.deepEqual(listButtons(menu), ["likes", "Recommend", "Share"]);
    assert.equal(drawn.getAttribute("drawn-type"), "BUTTON_VIEW_MODEL_TYPE_TONAL");
    assert.notEqual(drawn.querySelector("svg[connoisseur-icon]"), null);
    assert.equal(added.buttonViewModel.tooltip, "Recommend");
    assert.equal("onTap" in added.buttonViewModel, false);
    assert.equal(added.buttonViewModel.style, youtubeButtons[1].buttonViewModel.style);
  });

  it("shows YouTube's check, filled, on a video the user recommended", async () => {
    const { menu } = await watch({ ownVideoIds: ["LibertyCity"] });
    const drawn = findButton(menu, "Un-recommend");

    assert.deepEqual(listButtons(menu), ["likes", "Un-recommend", "Share"]);
    assert.equal(drawn.getAttribute("drawn-type"), "BUTTON_VIEW_MODEL_TYPE_FILLED");
    assert.equal(drawn.querySelector("svg").getAttribute("drawn-icon"), "CHECK");
  });

  it("recommends the video when pressed, and becomes Un-recommend", async () => {
    const { menu, runtime, schedule } = await watch();

    await press(menu, schedule, "Recommend");

    assert.deepEqual(listChanges(runtime), [{ recommend: "LibertyCity" }]);
    assert.deepEqual(listButtons(menu), ["likes", "Un-recommend", "Share"]);
  });

  it("un-recommends the video when pressed again, and becomes Recommend", async () => {
    const { menu, runtime, schedule } = await watch();

    await press(menu, schedule, "Recommend");
    await press(menu, schedule, "Un-recommend");

    assert.deepEqual(listChanges(runtime), [{ recommend: "LibertyCity" }, { unrecommend: "LibertyCity" }]);
    assert.deepEqual(listButtons(menu), ["likes", "Recommend", "Share"]);
    assert.notEqual(findButton(menu, "Recommend").querySelector("svg[connoisseur-icon]"), null);
  });

  it("asks about a video once, and writes YouTube's data only when the button must change", async () => {
    const { page, written, runtime, schedule } = await watch();

    page.document.body.insertAdjacentHTML("beforeend", "<span></span>");
    await schedule.settle();
    page.document.body.insertAdjacentHTML("beforeend", "<span></span>");
    await schedule.settle();

    assert.equal(runtime.sentMessages.filter((message) => message.isRecommended).length, 1);
    assert.equal(written.length, 2);
  });

  it("shows the Friendly icon as soon as YouTube redraws the button, before the next pass", async () => {
    const { menu, schedule } = await watch();

    menu.data = structuredClone(menu.data);
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(schedule.countWaiting(), 1);
    assert.notEqual(findButton(menu, "Recommend").querySelector("svg[connoisseur-icon]"), null);
  });

  it("is drawn again when YouTube redraws the row without it", async () => {
    const { menu, schedule } = await watch();

    menu.data = { topLevelButtons: structuredClone(youtubeButtons) };
    await schedule.settle();

    assert.deepEqual(listButtons(menu), ["likes", "Recommend", "Share"]);
  });
});
