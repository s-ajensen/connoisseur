export const popupContainer = "<ytd-popup-container></ytd-popup-container>";

const popup = `
  <tp-yt-iron-dropdown>
    <div id="contentWrapper">
      <yt-sheet-view-model>
        <yt-contextual-sheet-layout><div><yt-list-view-model></yt-list-view-model></div></yt-contextual-sheet-layout>
      </yt-sheet-view-model>
    </div>
  </tp-yt-iron-dropdown>
`;
const drawnLists = new WeakSet();

export function drawTileMenuLikeYouTube(page, titles = ["Add to queue", "Share"]) {
  const container = page.document.querySelector("ytd-popup-container");
  if (!container.querySelector("yt-list-view-model")) container.innerHTML = popup;
  const list = container.querySelector("yt-list-view-model");
  if (!drawnLists.has(list)) list.insertAdjacentHTML("afterbegin", titles.map(drawRow).join(""));
  drawnLists.add(list);
  return list;
}

function drawRow(title) {
  return `
    <yt-list-item-view-model class="ytListItemViewModelHost" role="presentation">
      <div class="ytListItemViewModelLayoutWrapper">
        <div class="ytListItemViewModelMainContainer">
          <div aria-hidden="true" class="ytListItemViewModelImageContainer">
            <span class="ytIconWrapperHost" role="img"><span class="yt-icon-shape"><div><svg></svg></div></span></span>
          </div>
          <button class="ytButtonOrAnchorHost" role="menuitem">
            <div>
              <div class="ytListItemViewModelTitleWrapper">
                <span class="ytListItemViewModelTitle" role="text">${title}</span>
              </div>
            </div>
          </button>
        </div>
      </div>
    </yt-list-item-view-model>
  `;
}
