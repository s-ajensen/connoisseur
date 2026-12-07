const PER_VIDEO_KEYS = ["playerParams", "watchEndpointSupportedOnesieConfig"];
const LENGTH_BADGE_STYLE = "THUMBNAIL_OVERLAY_BADGE_STYLE_DEFAULT";
const WATCH_ADDRESS_PATTERN = /^(\/watch\?v=[A-Za-z0-9_-]{11}).*$/;

function buildTileData(template, video) {
  const templateVideoId = readItemVideoId(template);
  const item = JSON.parse(JSON.stringify(template), (key, value) =>
    typeof value === "string" ? renameVideo(value, templateVideoId, video.videoId) : value,
  );
  forgetTemplateVideo(item);
  const lockup = item.lockupViewModel;
  const metadata = lockup.metadata.lockupMetadataViewModel;
  delete lockup.themedPalette;
  keepMenuEntriesAbout(metadata, video.videoId);
  showThumbnail(lockup.contentImage.thumbnailViewModel, video);
  showTitle(lockup, metadata, video.title);
  showChannel(metadata, video.channel);
  showCounts(metadata, video);
  return item;
}

function readItemVideoId(item) {
  return item?.lockupViewModel?.contentId;
}

function renameVideo(text, from, to) {
  if (text.includes(from)) return text.replaceAll(from, to);
  const decoded = decodeBase64(text);
  return decoded?.includes(from) ? encodeBase64(decoded.replaceAll(from, to)) : text;
}

function decodeBase64(text) {
  try {
    return atob(decodeURIComponent(text).replaceAll("-", "+").replaceAll("_", "/"));
  } catch {
    return null;
  }
}

function encodeBase64(bytes) {
  return encodeURIComponent(btoa(bytes).replaceAll("+", "-").replaceAll("/", "_"));
}

function forgetTemplateVideo(node) {
  if (node === null || typeof node !== "object") return;
  for (const key of PER_VIDEO_KEYS) delete node[key];
  if (typeof node.url === "string") node.url = node.url.replace(WATCH_ADDRESS_PATTERN, "$1");
  Object.values(node).forEach(forgetTemplateVideo);
}

function keepMenuEntriesAbout(metadata, videoId) {
  const lists = findEntryLists(metadata.menuButton);
  for (const list of lists) list.listItems = list.listItems.filter((entry) => namesVideo(entry, videoId));
  if (lists.every((list) => list.listItems.length === 0)) delete metadata.menuButton;
}

function findEntryLists(node) {
  if (node === null || typeof node !== "object") return [];
  const own = Array.isArray(node.listItems) ? [node] : [];
  return [...own, ...Object.values(node).flatMap(findEntryLists)];
}

function namesVideo(node, videoId) {
  if (typeof node === "string") return node.includes(videoId) || Boolean(decodeBase64(node)?.includes(videoId));
  return node !== null && typeof node === "object" && Object.values(node).some((child) => namesVideo(child, videoId));
}

function showThumbnail(thumbnail, video) {
  thumbnail.image.sources = video.thumbnails;
  thumbnail.overlays = thumbnail.overlays.filter((overlay) => !overlay.animatedThumbnailOverlayViewModel);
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
  const [name] = findMetadataParts(metadata);
  const { text } = name;
  delete name.icon;
  text.content = channel.name;
  text.styleRuns?.forEach((run) => (run.length = channel.name.length));
  text.commandRuns?.forEach((run) => {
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
  return metadata.metadata.contentMetadataViewModel.metadataRows.flatMap((row) => row.metadataParts);
}
