import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openPage } from "./helpers/page.js";

const template = JSON.parse(readFileSync(new URL("fixtures/home-tile-data.json", import.meta.url), "utf8"));
const templateVideoId = template.content.lockupViewModel.contentId;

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

function build(given = template) {
  return JSON.parse(JSON.stringify(openPage("", { scripts: ["page/tile-data.js"] }).buildTileData(given, video)));
}

function findBottomOverlay(lockup) {
  return lockup.contentImage.thumbnailViewModel.overlays.map((overlay) => overlay.thumbnailBottomOverlayViewModel).find(Boolean);
}

describe("buildTileData", () => {
  it("leaves the tile it copies unchanged", () => {
    const given = structuredClone(template);

    build(given);

    assert.deepEqual(given, template);
  });

  it("names the new video everywhere the copied tile named its own", () => {
    const built = build();

    assert.equal(built.content.lockupViewModel.contentId, "LibertyCity");
    assert.equal(JSON.stringify(built).includes(templateVideoId), false);
    assert.equal(built.content.lockupViewModel.rendererContext.commandContext.onTap.innertubeCommand.watchEndpoint.videoId, "LibertyCity");
  });

  it("drops the copied tile's preview token and playback address, keeping only the video to preview", () => {
    const { itemPlayback } = build().content.lockupViewModel;
    const { innertubeCommand } = itemPlayback.inlinePlayerData.onVisible;

    assert.equal(JSON.stringify(build()).includes("preview-token"), false);
    assert.equal(JSON.stringify(build()).includes("playback.example"), false);
    assert.equal(innertubeCommand.watchEndpoint.videoId, "LibertyCity");
    assert.equal(innertubeCommand.commandMetadata.webCommandMetadata.url, "/watch?v=LibertyCity");
  });

  it("drops the copied tile's menu, colours and watch progress", () => {
    const { lockupViewModel } = build().content;

    assert.equal("menuButton" in lockupViewModel.metadata.lockupMetadataViewModel, false);
    assert.equal("themedPalette" in lockupViewModel, false);
    assert.equal("progressBar" in findBottomOverlay(lockupViewModel), false);
  });

  it("shows the new video's thumbnail and length", () => {
    const { lockupViewModel } = build().content;

    assert.deepEqual(lockupViewModel.contentImage.thumbnailViewModel.image.sources, video.thumbnails);
    assert.deepEqual(
      findBottomOverlay(lockupViewModel).badges.map((badge) => badge.thumbnailBadgeViewModel.text),
      ["3:54"],
    );
  });

  it("shows the new video's title, views and age", () => {
    const metadata = build().content.lockupViewModel.metadata.lockupMetadataViewModel;
    const parts = metadata.metadata.contentMetadataViewModel.metadataRows[0].metadataParts;

    assert.equal(metadata.title.content, "The Cousins Bellic");
    assert.deepEqual(
      parts.map((part) => part.text.content),
      ["Roman's Taxi Depot", "55K", "1y ago"],
    );
  });

  it("shows the new video's channel, and links its name and avatar to it", () => {
    const metadata = build().content.lockupViewModel.metadata.lockupMetadataViewModel;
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
