const CLIENT_VERSION_PATTERN = /"INNERTUBE_CLIENT_VERSION":"([^"]+)"/;

async function fetchVideoDetails(document, fetch, videoId) {
  const context = { client: { clientName: "WEB", clientVersion: readClientVersion(document) } };
  const ask = (name) => askYouTube(fetch, name, { context, videoId });
  const [next, player] = await Promise.all([ask("next"), ask("player")]);
  return next && player ? readVideoDetails(videoId, next, player) : null;
}

function readClientVersion(document) {
  for (const script of document.scripts) {
    const found = CLIENT_VERSION_PATTERN.exec(script.textContent);
    if (found) return found[1];
  }
  return null;
}

async function askYouTube(fetch, name, body) {
  try {
    const response = await fetch(`/youtubei/v1/${name}?prettyPrint=false`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

function readVideoDetails(videoId, next, player) {
  const shown = next.contents?.twoColumnWatchNextResults?.results?.results?.contents ?? [];
  const counts = shown.map((part) => part.videoPrimaryInfoRenderer).find(Boolean);
  const owner = shown.map((part) => part.videoSecondaryInfoRenderer).find(Boolean)?.owner?.videoOwnerRenderer;
  const details = player.videoDetails;
  if (!counts || !owner || !details) return null;
  return {
    videoId,
    title: details.title,
    length: formatLength(Number(details.lengthSeconds)),
    thumbnails: details.thumbnail.thumbnails,
    views: (counts.viewCount?.videoViewCountRenderer?.shortViewCount?.simpleText ?? "").replace(/ views?$/, ""),
    age: counts.relativeDateText?.simpleText ?? "",
    channel: {
      name: owner.title.runs[0].text,
      url: owner.navigationEndpoint.commandMetadata.webCommandMetadata.url,
      browseId: owner.navigationEndpoint.browseEndpoint.browseId,
      avatarUrl: owner.thumbnail.thumbnails.at(-1).url,
    },
  };
}

function formatLength(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}
