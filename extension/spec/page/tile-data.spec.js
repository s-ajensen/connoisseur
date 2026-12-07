import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openPage } from "./helpers/page.js";

const template = readFixture("home-tile-data").content;
const templateVideoId = template.lockupViewModel.contentId;
const templateBesideVideo = readFixture("watch-tile-data");

const video = {
  videoId: "LibertyCity",
  title: "The Cousins Bellic",
  length: "3:54",
  thumbnails: [{ url: "https://i.ytimg.com/vi/LibertyCity/hqdefault.jpg", width: 336, height: 188 }],
  views: "55K",
  age: "1y ago",
  channel: {
    name: "Roman's Taxi Depot",
    url: "/@RomansTaxiDepot",
    browseId: "UCx0_o_1-pt9emNVEmq_Rnug",
    avatarUrl: "https://yt3.ggpht.com/roman=s88",
  },
};

function readFixture(name) {
  return JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), "utf8"));
}

function build(given = template) {
  return JSON.parse(JSON.stringify(openPage("", { scripts: ["page/tile-data.js"] }).buildTileData(given, video)));
}

function giveMenu(...entries) {
  const given = structuredClone(template);
  const { menuButton } = given.lockupViewModel.metadata.lockupMetadataViewModel;
  menuButton.buttonViewModel.onTap.innertubeCommand.showSheetCommand = {
    panelLoadingStrategy: { inlineContent: { sheetViewModel: { content: { listViewModel: { listItems: entries } } } } },
  };
  return given;
}

function describeEntry(title, innertubeCommand) {
  return { listItemViewModel: { title: { content: title }, rendererContext: { commandContext: { onTap: { innertubeCommand } } } } };
}

function listMenuEntries(built) {
  const { menuButton } = built.lockupViewModel.metadata.lockupMetadataViewModel;
  const { innertubeCommand } = menuButton.buttonViewModel.onTap;
  return innertubeCommand.showSheetCommand.panelLoadingStrategy.inlineContent.sheetViewModel.content.listViewModel.listItems.map(
    (entry) => ({
      title: entry.listItemViewModel.title.content,
      command: entry.listItemViewModel.rendererContext.commandContext.onTap.innertubeCommand,
    }),
  );
}

const addToQueue = describeEntry("Add to queue", {
  signalServiceEndpoint: { actions: [{ addToPlaylistCommand: { videoId: templateVideoId } }] },
});
const share = describeEntry("Share", {
  shareEntityServiceEndpoint: { serializedShareEntity: encodeURIComponent(btoa(`\n\x0b${templateVideoId}`)) },
});
const notInterested = describeEntry("Not interested", { feedbackEndpoint: { feedbackToken: "token-for-the-copied-tile" } });

function findBottomOverlay(lockup) {
  return lockup.contentImage.thumbnailViewModel.overlays.map((overlay) => overlay.thumbnailBottomOverlayViewModel).find(Boolean);
}

function listMetadataRows(built) {
  const { metadataRows } = built.lockupViewModel.metadata.lockupMetadataViewModel.metadata.contentMetadataViewModel;
  return metadataRows.map((row) => row.metadataParts.map((part) => part.text.content));
}

describe("buildTileData", () => {
  it("leaves the tile it copies unchanged", () => {
    const given = structuredClone(template);

    build(given);

    assert.deepEqual(given, template);
  });

  it("names the new video everywhere the copied tile named its own", () => {
    const built = build();

    assert.equal(built.lockupViewModel.contentId, "LibertyCity");
    assert.equal(JSON.stringify(built).includes(templateVideoId), false);
    assert.equal(built.lockupViewModel.rendererContext.commandContext.onTap.innertubeCommand.watchEndpoint.videoId, "LibertyCity");
  });

  it("drops the copied tile's preview token and playback address, keeping only the video to preview", () => {
    const { itemPlayback } = build().lockupViewModel;
    const { innertubeCommand } = itemPlayback.inlinePlayerData.onVisible;

    assert.equal(JSON.stringify(build()).includes("preview-token"), false);
    assert.equal(JSON.stringify(build()).includes("playback.example"), false);
    assert.equal(innertubeCommand.watchEndpoint.videoId, "LibertyCity");
    assert.equal(innertubeCommand.commandMetadata.webCommandMetadata.url, "/watch?v=LibertyCity");
  });

  it("drops the copied tile's colours and watch progress", () => {
    const { lockupViewModel } = build();

    assert.equal("themedPalette" in lockupViewModel, false);
    assert.equal("progressBar" in findBottomOverlay(lockupViewModel), false);
  });

  it("drops the animated thumbnail of the copied tile's video", () => {
    const given = structuredClone(templateBesideVideo);
    const animated = { thumbnail: { sources: [{ url: "https://i.ytimg.com/an_webp/xuXHrHRZzLk/mqdefault_6s.webp" }] } };
    given.lockupViewModel.contentImage.thumbnailViewModel.overlays.push({ animatedThumbnailOverlayViewModel: animated });

    const { overlays } = build(given).lockupViewModel.contentImage.thumbnailViewModel;

    assert.deepEqual(overlays.flatMap(Object.keys), ["thumbnailBottomOverlayViewModel"]);
  });

  it("drops the mark that says the copied tile's channel is verified", () => {
    const metadata = build(templateBesideVideo).lockupViewModel.metadata.lockupMetadataViewModel;
    const [channel] = metadata.metadata.contentMetadataViewModel.metadataRows[0].metadataParts;

    assert.equal("icon" in channel, false);
  });

  it("drops the menu when no entry in it names the video", () => {
    const { lockupViewModel } = build(giveMenu(notInterested));

    assert.equal("menuButton" in lockupViewModel.metadata.lockupMetadataViewModel, false);
  });

  it("keeps the menu entries that name the video, and points them at the new video", () => {
    const [queue, shared, ...others] = listMenuEntries(build(giveMenu(addToQueue, notInterested, share)));

    assert.deepEqual([queue.title, shared.title, others.length], ["Add to queue", "Share", 0]);
    assert.equal(queue.command.signalServiceEndpoint.actions[0].addToPlaylistCommand.videoId, "LibertyCity");
    assert.equal(atob(decodeURIComponent(shared.command.shareEntityServiceEndpoint.serializedShareEntity)), "\n\x0bLibertyCity");
  });

  it("shows the new video's thumbnail and length", () => {
    const { lockupViewModel } = build();

    assert.deepEqual(lockupViewModel.contentImage.thumbnailViewModel.image.sources, video.thumbnails);
    assert.deepEqual(
      findBottomOverlay(lockupViewModel).badges.map((badge) => badge.thumbnailBadgeViewModel.text),
      ["3:54"],
    );
  });

  it("shows the new video's title, views and age", () => {
    const built = build();

    assert.equal(built.lockupViewModel.metadata.lockupMetadataViewModel.title.content, "The Cousins Bellic");
    assert.deepEqual(listMetadataRows(built), [["Roman's Taxi Depot", "55K", "1y ago"]]);
  });

  it("shows the channel, views and age in reading order on a tile beside a video, which splits them over two rows", () => {
    assert.deepEqual(listMetadataRows(build(templateBesideVideo)), [["Roman's Taxi Depot"], ["55K", "1y ago"]]);
  });

  it("shows the new video's channel, and links its name and avatar to it", () => {
    const metadata = build().lockupViewModel.metadata.lockupMetadataViewModel;
    const avatar = metadata.image.decoratedAvatarViewModel;
    const [name] = metadata.metadata.contentMetadataViewModel.metadataRows[0].metadataParts;
    const commands = [avatar.rendererContext.commandContext.onTap.innertubeCommand, name.text.commandRuns[0].onTap.innertubeCommand];

    assert.deepEqual(avatar.avatar.avatarViewModel.image.sources.map((source) => source.url), [video.channel.avatarUrl]);
    assert.equal(name.text.commandRuns[0].length, "Roman's Taxi Depot".length);
    for (const command of commands) {
      assert.equal(command.commandMetadata.webCommandMetadata.url, "/@RomansTaxiDepot");
      assert.deepEqual(command.browseEndpoint, { browseId: video.channel.browseId, canonicalBaseUrl: "/@RomansTaxiDepot" });
    }
  });
});
