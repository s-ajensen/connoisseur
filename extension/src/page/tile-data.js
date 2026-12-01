const PER_VIDEO_KEYS = ["playerParams", "watchEndpointSupportedOnesieConfig"];
const LENGTH_BADGE_STYLE = "THUMBNAIL_OVERLAY_BADGE_STYLE_DEFAULT";
const WATCH_ADDRESS_PATTERN = /^(\/watch\?v=[A-Za-z0-9_-]{11}).*$/;

function buildTileData(template, video) {
  const templateVideoId = template.content.lockupViewModel.contentId;
  const data = JSON.parse(JSON.stringify(template).replaceAll(templateVideoId, video.videoId));
  forgetTemplateVideo(data);
  const lockup = data.content.lockupViewModel;
  const metadata = lockup.metadata.lockupMetadataViewModel;
  delete lockup.themedPalette;
  delete metadata.menuButton;
  showThumbnail(lockup.contentImage.thumbnailViewModel, video);
  showTitle(lockup, metadata, video.title);
  showChannel(metadata, video.channel);
  showCounts(metadata, video);
  return data;
}

function forgetTemplateVideo(node) {
  if (node === null || typeof node !== "object") return;
  for (const key of PER_VIDEO_KEYS) delete node[key];
  if (typeof node.url === "string") node.url = node.url.replace(WATCH_ADDRESS_PATTERN, "$1");
  Object.values(node).forEach(forgetTemplateVideo);
}

function showThumbnail(thumbnail, video) {
  thumbnail.image.sources = video.thumbnails;
  const bottom = thumbnail.overlays.map((overlay) => overlay.thumbnailBottomOverlayViewModel).find(Boolean);
  if (!bottom) return;
  delete bottom.progressBar;
  bottom.badges = [{ thumbnailBadgeViewModel: { text: video.length, badgeStyle: LENGTH_BADGE_STYLE } }];
}

function showTitle(lockup, metadata, title) {
  metadata.title.content = title;
  lockup.rendererContext.accessibilityContext.label = title;
}

function showChannel(metadata, channel) {
  const avatar = metadata.image.decoratedAvatarViewModel;
  avatar.avatar.avatarViewModel.image.sources = [{ url: channel.avatarUrl, width: 68, height: 68 }];
  avatar.a11yLabel = `Go to channel ${channel.name}`;
  pointAtChannel(avatar.rendererContext.commandContext.onTap.innertubeCommand, channel);
  const { text } = findMetadataParts(metadata)[0];
  text.content = channel.name;
  text.styleRuns.forEach((run) => (run.length = channel.name.length));
  text.commandRuns.forEach((run) => {
    run.length = channel.name.length;
    pointAtChannel(run.onTap.innertubeCommand, channel);
  });
}

function pointAtChannel(command, channel) {
  command.commandMetadata.webCommandMetadata.url = channel.url;
  command.browseEndpoint.browseId = channel.browseId;
  command.browseEndpoint.canonicalBaseUrl = channel.url;
}

function showCounts(metadata, video) {
  const [, views, age] = findMetadataParts(metadata);
  views.text.content = video.views;
  views.accessibilityLabel = `${video.views} views`;
  age.text.content = video.age;
  age.accessibilityLabel = video.age;
}

function findMetadataParts(metadata) {
  return metadata.metadata.contentMetadataViewModel.metadataRows[0].metadataParts;
}
