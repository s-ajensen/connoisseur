export const watchPage = `
  <ytd-watch-metadata>
    <ytd-menu-renderer><div id="top-level-buttons-computed"></div></ytd-menu-renderer>
  </ytd-watch-metadata>
`;

export const youtubeButtons = [
  { segmentedLikeDislikeButtonViewModel: { likeCountEntity: { key: "likes" } } },
  {
    buttonViewModel: {
      iconName: "SHARE",
      onTap: { innertubeCommand: { shareEntityServiceEndpoint: { serializedShareEntity: "share" } } },
      accessibilityText: "Share",
      style: "BUTTON_VIEW_MODEL_STYLE_MONO",
      type: "BUTTON_VIEW_MODEL_TYPE_TONAL",
      buttonSize: "BUTTON_VIEW_MODEL_SIZE_DEFAULT",
      state: "BUTTON_VIEW_MODEL_STATE_ACTIVE",
      accessibilityId: "id.video.share.button",
      tooltip: "Share",
    },
  },
];

export function drawMenuLikeYouTube(page) {
  const menu = page.document.querySelector("ytd-menu-renderer");
  const written = [];
  let data;
  Object.defineProperty(menu, "data", {
    get: () => data,
    set: (value) => {
      data = value;
      written.push(value);
      drawButtons(page.document, menu, value.topLevelButtons);
    },
  });
  menu.data = { topLevelButtons: structuredClone(youtubeButtons), trackingParams: "tracking" };
  return { menu, written };
}

function drawButtons(document, menu, buttons) {
  menu.querySelector("#top-level-buttons-computed").replaceChildren(
    ...buttons.map((button) =>
      button.buttonViewModel
        ? drawButton(document, button.buttonViewModel)
        : document.createElement("segmented-like-dislike-button-view-model"),
    ),
  );
}

function drawButton(document, { accessibilityText, iconName, type }) {
  const host = document.createElement("yt-button-view-model");
  const button = host.appendChild(document.createElement("button"));
  button.setAttribute("aria-label", accessibilityText);
  button.setAttribute("drawn-type", type);
  let holder = button;
  for (const [tag, className] of [["div", "ytSpecButtonShapeNextIcon"], ["span", "ytIconWrapperHost"], ["span", "yt-icon-shape"], ["div", ""]]) {
    holder = holder.appendChild(document.createElement(tag));
    holder.className = className;
  }
  holder.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "svg")).setAttribute("drawn-icon", iconName);
  return host;
}
