import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openPage, readFixture, watcherScripts } from "./helpers/page.js";
import { createFakeRuntime } from "./helpers/fake-runtime.js";
import { createManualSchedule } from "./helpers/manual-schedule.js";
import { wrapInHomePage } from "./helpers/home-page.js";
import { drawTileMenuLikeYouTube, popupContainer } from "./helpers/tile-menu.js";
import { drawMenuLikeYouTube, watchPage } from "./helpers/watch-page.js";

const homeTile = readFixture("home-tile");
const subscriptionsTile = readFixture("subscriptions-tile");
const shelfTile = readFixture("shelf-tile");
const idlePreview = `<ytd-app>${readFixture("idle-preview")}</ytd-app>`;
const playingPreview = `<ytd-app>${readFixture("playing-preview")}</ytd-app>`;

const niko = { nickname: "Niko Bellic", avatarUrl: "https://avatars.example/niko.jpg" };
const roman = { nickname: "Roman Bellic", avatarUrl: "https://avatars.example/roman.jpg" };
const brucie = { nickname: "Brucie Kibbutz", avatarUrl: "https://avatars.example/brucie.jpg" };
const packie = { nickname: "Packie McReary", avatarUrl: "https://avatars.example/packie.jpg" };

const recommendations = { Bg9LC73_SDo: [niko, roman], nPEbCUHV5HM: [brucie], Sj_FRA8TM5g: [packie] };

async function startOnPage(bodyHtml, { path, recommended = recommendations, ownVideoIds, avatarAlign } = {}) {
  const page = openPage(bodyHtml, { scripts: watcherScripts, path });
  const runtime = createFakeRuntime(recommended, { ownVideoIds, avatarAlign });
  const schedule = createManualSchedule();
  page.watchPage({ document: page.document, runtime, schedule });
  await schedule.settle();
  return { page, runtime, schedule };
}

async function startOnWatchPage(ownVideoIds) {
  const started = await startOnPage(watchPage, { path: "/watch?v=LibertyCity", ownVideoIds });
  const { menu } = drawMenuLikeYouTube(started.page);
  await started.schedule.settle();
  return { ...started, menu };
}

function tellToAskAgain(runtime) {
  runtime.deliverFromWorker({ askAgain: true });
}

function listButtons(menu) {
  return Array.from(menu.querySelectorAll("button"), (button) => button.getAttribute("aria-label"));
}

function listMenuRows(list) {
  return Array.from(list.querySelectorAll(".ytListItemViewModelTitle"), (title) => title.textContent);
}

function countAvatarAlignQuestions(runtime) {
  return runtime.sentMessages.filter((message) => message.whichAvatarAlign).length;
}

function readAvatarAlign(page) {
  return page.document.documentElement.getAttribute("connoisseur-avatar-align");
}

function countPickQuestions(runtime) {
  return runtime.sentMessages.filter((message) => message.pickVideos).length;
}

function readShownNicknames(page) {
  return Array.from(page.document.querySelectorAll("yt-thumbnail-view-model"), readNicknames);
}

function readPreviewNicknames(page) {
  return readNicknames(findPreviewLink(page));
}

function readNicknames(element) {
  const shown = element.querySelector("connoisseur-recommenders");
  return shown ? Array.from(shown.querySelectorAll(".friend .label"), (label) => label.textContent) : null;
}

function finishMicrotasks() {
  return new Promise((resolve) => setImmediate(resolve));
}

function readAskedVideoIds(runtime) {
  return runtime.sentMessages.filter((message) => message.videoIds).map((message) => message.videoIds);
}

function appendTiles(page, ...tiles) {
  for (const tile of tiles) page.document.body.insertAdjacentHTML("beforeend", tile);
}

function findPreviewLink(page) {
  return page.document.querySelector("a.ytdVideoPreviewMediaContainerLink");
}

function playPreview(page, videoId) {
  findPreviewLink(page).setAttribute("href", `/watch?v=${videoId}`);
}

function stopPreview(page) {
  findPreviewLink(page).removeAttribute("href");
}

function relinkTile(page, index, videoId) {
  const link = page.document.querySelectorAll("a.ytLockupViewModelContentImage")[index];
  link.setAttribute("href", `/watch?v=${videoId}`);
}

describe("watchPage", () => {
  it("asks nothing on a page without video tiles", async () => {
    const { runtime } = await startOnPage("<ytd-app></ytd-app>");

    assert.deepEqual(readAskedVideoIds(runtime), []);
  });

  it("shows nothing on a tile whose video no friend recommended", async () => {
    const { page } = await startOnPage(shelfTile);

    assert.deepEqual(readShownNicknames(page), [null]);
  });

  it("shows nothing on a tile whose video id names a built-in object property", async () => {
    const page = openPage(homeTile, { scripts: watcherScripts });
    relinkTile(page, 0, "constructor");
    const schedule = createManualSchedule();
    page.watchPage({ document: page.document, runtime: createFakeRuntime(recommendations), schedule });

    await schedule.settle();

    assert.deepEqual(readShownNicknames(page), [null]);
  });

  it("removes the avatars when YouTube reuses a tile for a video no friend recommended", async () => {
    const { page, schedule } = await startOnPage(homeTile);

    relinkTile(page, 0, "1a1xzIdZdA8");
    await schedule.settle();

    assert.deepEqual(readShownNicknames(page), [null]);
  });

  it("stops quietly and removes its avatars when the extension reloads", async () => {
    const { page, runtime, schedule } = await startOnPage(homeTile);

    runtime.reloadExtension();
    appendTiles(page, subscriptionsTile);
    await schedule.settle();
    appendTiles(page, homeTile);
    await schedule.settle();

    assert.deepEqual(readAskedVideoIds(runtime), [["Bg9LC73_SDo"]]);
    assert.deepEqual(readShownNicknames(page), [null, null, null]);
  });

  it("stops quietly when the extension reloads while an answer is on its way", async () => {
    const page = openPage(homeTile, { scripts: watcherScripts });
    const runtime = createFakeRuntime(recommendations);
    const schedule = createManualSchedule();
    page.watchPage({ document: page.document, runtime, schedule });

    schedule.runWaiting();
    runtime.reloadExtension();
    await schedule.settle();
    appendTiles(page, subscriptionsTile);
    await schedule.settle();

    assert.deepEqual(readAskedVideoIds(runtime), [["Bg9LC73_SDo"]]);
    assert.deepEqual(readShownNicknames(page), [null, null]);
  });

  it("shows nothing extra in a preview of a video no friend recommended", async () => {
    const { page, schedule } = await startOnPage(homeTile + idlePreview);

    playPreview(page, "1a1xzIdZdA8");
    await schedule.settle();

    assert.equal(readPreviewNicknames(page), null);
  });

  it("removes the preview's avatars when the preview moves to a video no friend recommended", async () => {
    const { page, schedule } = await startOnPage(homeTile + playingPreview);

    playPreview(page, "1a1xzIdZdA8");
    await schedule.settle();

    assert.equal(readPreviewNicknames(page), null);
  });

  it("removes the preview's avatars when the preview stops", async () => {
    const { page, schedule } = await startOnPage(homeTile + playingPreview);

    stopPreview(page);
    await schedule.settle();

    assert.equal(readPreviewNicknames(page), null);
  });

  it("removes the preview's avatars with the tiles' avatars when the extension reloads", async () => {
    const { page, runtime, schedule } = await startOnPage(homeTile + playingPreview);

    runtime.reloadExtension();
    appendTiles(page, subscriptionsTile);
    await schedule.settle();

    assert.equal(readPreviewNicknames(page), null);
    assert.deepEqual(readShownNicknames(page), [null, null]);
  });

  it("ignores a message from the worker that does not tell it to ask again", async () => {
    const { runtime, schedule } = await startOnPage(homeTile);

    runtime.deliverFromWorker({ videoIds: ["Bg9LC73_SDo"] });
    await schedule.settle();

    assert.deepEqual(readAskedVideoIds(runtime), [["Bg9LC73_SDo"]]);
  });

  it("asks nothing again once it has stopped", async () => {
    const { page, runtime, schedule } = await startOnPage(homeTile);
    runtime.reloadExtension();
    appendTiles(page, subscriptionsTile);
    await schedule.settle();

    tellToAskAgain(runtime);

    assert.equal(schedule.countWaiting(), 0);
  });

  it("stops when the extension is gone by the time it asks for the side of the avatars", async () => {
    const { page, runtime } = await startOnPage(homeTile);
    runtime.reloadExtension();

    tellToAskAgain(runtime);
    await finishMicrotasks();

    assert.deepEqual(readShownNicknames(page), [null]);
  });

  it("keeps the page's mark and keeps watching when it gets no answer about the side of the avatars", async () => {
    const { page, runtime, schedule } = await startOnPage(homeTile, { avatarAlign: "right" });
    runtime.changeAnswers({ avatarAlign: Promise.reject(new Error("Could not establish connection.")) });

    tellToAskAgain(runtime);
    appendTiles(page, subscriptionsTile);
    await schedule.settle();

    assert.equal(readAvatarAlign(page), "right");
    assert.deepEqual(readShownNicknames(page), [["Niko Bellic", "Roman Bellic"], ["Brucie Kibbutz"]]);
  });

  it("keeps its avatars until the new answer arrives, then removes those of a video no friend recommends now", async () => {
    const { page, runtime, schedule } = await startOnPage(homeTile + subscriptionsTile);
    runtime.changeAnswers({ recommendations: { nPEbCUHV5HM: [brucie] } });

    tellToAskAgain(runtime);
    schedule.runWaiting();
    const shownMeanwhile = readShownNicknames(page);
    await schedule.settle();

    assert.deepEqual(shownMeanwhile, [["Niko Bellic", "Roman Bellic"], ["Brucie Kibbutz"]]);
    assert.deepEqual(readShownNicknames(page), [null, ["Brucie Kibbutz"]]);
  });

  it("keeps the Recommend button until the new answer arrives, then removes it when nobody is logged in", async () => {
    const { menu, runtime, schedule } = await startOnWatchPage([]);
    runtime.changeAnswers({ ownVideoIds: null });

    tellToAskAgain(runtime);
    schedule.runWaiting();
    const shownMeanwhile = listButtons(menu);
    await schedule.settle();

    assert.deepEqual(shownMeanwhile, ["Recommend", "Share"]);
    assert.deepEqual(listButtons(menu), ["Share"]);
  });

  it("removes the Friendly rows from an open tile menu when the new answer says nobody is logged in", async () => {
    const { page, runtime, schedule } = await startOnPage(homeTile + popupContainer, { ownVideoIds: [] });
    page.document.querySelector(".ytLockupMetadataViewModelMenuButton button").click();
    const list = drawTileMenuLikeYouTube(page);
    await schedule.settle();
    runtime.changeAnswers({ ownVideoIds: null });

    tellToAskAgain(runtime);
    await schedule.settle();

    assert.deepEqual(listMenuRows(list), ["Add to queue", "Share"]);
  });

  it("schedules no further pass because of the avatars it added itself", async () => {
    const page = openPage(homeTile, { scripts: watcherScripts });
    const schedule = createManualSchedule();
    page.watchPage({ document: page.document, runtime: createFakeRuntime(recommendations), schedule });

    schedule.runWaiting();
    await finishMicrotasks();
    schedule.runWaiting();
    await finishMicrotasks();

    assert.deepEqual(readShownNicknames(page), [["Niko Bellic", "Roman Bellic"]]);
    assert.equal(schedule.countWaiting(), 0);
  });

  it("schedules no further pass because of the avatars it added to the preview", async () => {
    const page = openPage(playingPreview, { scripts: watcherScripts });
    const schedule = createManualSchedule();
    page.watchPage({ document: page.document, runtime: createFakeRuntime(recommendations), schedule });

    schedule.runWaiting();
    await finishMicrotasks();
    schedule.runWaiting();
    await finishMicrotasks();

    assert.deepEqual(readPreviewNicknames(page), ["Packie McReary"]);
    assert.equal(schedule.countWaiting(), 0);
  });

  it("changes nothing and schedules nothing more when a pass finds the right avatars already shown", async () => {
    const { page, schedule } = await startOnPage(homeTile);
    const changes = new page.MutationObserver(() => {});
    changes.observe(page.document.querySelector("yt-thumbnail-view-model"), { subtree: true, childList: true });

    appendTiles(page, "<ytd-continuation-item-renderer></ytd-continuation-item-renderer>");
    await finishMicrotasks();
    schedule.runWaiting();
    await finishMicrotasks();

    assert.equal(changes.takeRecords().length, 0);
    assert.equal(schedule.countWaiting(), 0);
  });

  it("shows the friends who recommended a tile's video", async () => {
    const { page } = await startOnPage(homeTile);

    assert.deepEqual(readShownNicknames(page), [["Niko Bellic", "Roman Bellic"]]);
  });

  it("asks once about all the videos on the visible page and the page YouTube keeps hidden", async () => {
    const { page, runtime } = await startOnPage(`
      <ytd-browse page-subtype="home">${homeTile}${shelfTile}</ytd-browse>
      <ytd-browse page-subtype="subscriptions" hidden>${subscriptionsTile}</ytd-browse>
    `);

    assert.deepEqual(readAskedVideoIds(runtime), [["Bg9LC73_SDo", "1a1xzIdZdA8", "nPEbCUHV5HM"]]);
    assert.deepEqual(readShownNicknames(page), [["Niko Bellic", "Roman Bellic"], null, ["Brucie Kibbutz"]]);
  });

  it("asks once about the new videos among tiles that appear later", async () => {
    const { page, runtime, schedule } = await startOnPage(homeTile);

    appendTiles(page, shelfTile);
    appendTiles(page, subscriptionsTile);
    appendTiles(page, homeTile);
    await schedule.settle();

    assert.deepEqual(readAskedVideoIds(runtime), [["Bg9LC73_SDo"], ["1a1xzIdZdA8", "nPEbCUHV5HM"]]);
    assert.deepEqual(readShownNicknames(page), [
      ["Niko Bellic", "Roman Bellic"],
      null,
      ["Brucie Kibbutz"],
      ["Niko Bellic", "Roman Bellic"],
    ]);
  });

  it("changes the avatars when YouTube reuses a tile for another recommended video", async () => {
    const { page, schedule } = await startOnPage(homeTile);

    relinkTile(page, 0, "nPEbCUHV5HM");
    await schedule.settle();

    assert.deepEqual(readShownNicknames(page), [["Brucie Kibbutz"]]);
  });

  it("shows the friends who recommended the video the preview starts to play", async () => {
    const { page, schedule } = await startOnPage(homeTile + idlePreview);

    playPreview(page, "Sj_FRA8TM5g");
    await schedule.settle();

    assert.deepEqual(readPreviewNicknames(page), ["Packie McReary"]);
  });

  it("keeps the tile's avatars in place while the preview plays the tile's video", async () => {
    const { page, schedule } = await startOnPage(homeTile + idlePreview);
    const tileAvatars = page.document.querySelector("yt-thumbnail-view-model connoisseur-recommenders");

    playPreview(page, "Bg9LC73_SDo");
    await schedule.settle();

    assert.equal(page.document.querySelector("yt-thumbnail-view-model connoisseur-recommenders"), tileAvatars);
    assert.deepEqual(readShownNicknames(page), [["Niko Bellic", "Roman Bellic"]]);
    assert.deepEqual(readPreviewNicknames(page), ["Niko Bellic", "Roman Bellic"]);
  });

  it("marks the avatars in the preview apart from the avatars on the tile", async () => {
    const { page } = await startOnPage(homeTile + playingPreview);

    const shown = [...page.document.querySelectorAll("connoisseur-recommenders")];

    assert.deepEqual(shown.map((element) => element.getAttribute("place")), ["tile", "preview"]);
  });

  it("changes the preview's avatars when the preview moves to another recommended video", async () => {
    const { page, schedule } = await startOnPage(homeTile + playingPreview);

    playPreview(page, "nPEbCUHV5HM");
    await schedule.settle();

    assert.deepEqual(readPreviewNicknames(page), ["Brucie Kibbutz"]);
  });

  it("asks once for the side of the avatars, and marks the page with the answer when it arrives", async () => {
    const page = openPage(homeTile, { scripts: watcherScripts });
    const runtime = createFakeRuntime(recommendations, { avatarAlign: "right" });
    const schedule = createManualSchedule();

    page.watchPage({ document: page.document, runtime, schedule });
    const markedMeanwhile = readAvatarAlign(page);
    await schedule.settle();

    assert.equal(markedMeanwhile, null);
    assert.equal(readAvatarAlign(page), "right");
    assert.equal(countAvatarAlignQuestions(runtime), 1);
  });

  it("asks about every video again when the worker says to, and shows the friends the new answer names", async () => {
    const { page, runtime, schedule } = await startOnPage(homeTile + shelfTile, { recommended: { Bg9LC73_SDo: [niko] } });
    runtime.changeAnswers({ recommendations });

    tellToAskAgain(runtime);
    await schedule.settle();

    assert.deepEqual(readAskedVideoIds(runtime), [
      ["Bg9LC73_SDo", "1a1xzIdZdA8"],
      ["Bg9LC73_SDo", "1a1xzIdZdA8"],
    ]);
    assert.deepEqual(readShownNicknames(page), [["Niko Bellic", "Roman Bellic"], null]);
  });

  it("asks for the side again when the worker says to, and marks the page with the new answer", async () => {
    const { page, runtime, schedule } = await startOnPage(homeTile, { avatarAlign: "right" });
    runtime.changeAnswers({ avatarAlign: "left" });

    tellToAskAgain(runtime);
    await schedule.settle();

    assert.equal(readAvatarAlign(page), "left");
    assert.equal(countAvatarAlignQuestions(runtime), 2);
  });

  it("draws the Recommend button when the new answer says somebody is logged in", async () => {
    const { menu, runtime, schedule } = await startOnWatchPage(null);
    runtime.changeAnswers({ ownVideoIds: [] });

    tellToAskAgain(runtime);
    await schedule.settle();

    assert.deepEqual(listButtons(menu), ["Recommend", "Share"]);
  });

  it("asks what to place on the home page again, once the new answers about its tiles' videos arrive", async () => {
    const { runtime, schedule } = await startOnPage(wrapInHomePage(homeTile));

    tellToAskAgain(runtime);
    schedule.runWaiting();
    const askedMeanwhile = countPickQuestions(runtime);
    await schedule.settle();

    assert.equal(askedMeanwhile, 1);
    assert.equal(countPickQuestions(runtime), 2);
  });
});
