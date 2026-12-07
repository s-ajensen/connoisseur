import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openPage, readFixture } from "./helpers/page.js";

const AVATAR_SCRIPTS = ["page/avatars.js"];
const AVATAR_STYLESHEETS = ["page/avatars.css"];

const homeTile = readFixture("home-tile");
const subscriptionsTile = readFixture("subscriptions-tile");
const playingPreview = `<ytd-app>${readFixture("playing-preview")}</ytd-app>`;

const niko = { nickname: "Niko Bellic", avatarUrl: "https://avatars.example/niko.jpg" };
const roman = { nickname: "Roman Bellic", avatarUrl: "https://avatars.example/roman.jpg" };
const jacob = { nickname: "Little Jacob", avatarUrl: "https://avatars.example/jacob.jpg" };
const brucie = { nickname: "Brucie Kibbutz", avatarUrl: "https://avatars.example/brucie.jpg" };
const packie = { nickname: "Packie McReary", avatarUrl: "https://avatars.example/packie.jpg" };
const dwayne = { nickname: "Dwayne Forge", avatarUrl: "https://avatars.example/dwayne.jpg" };

const partsNamedLikeAvatars = `
  <div class="row">
    <div class="friend"><img class="avatar"><span class="label"></span></div>
    <div class="more"><span class="count"></span><span class="label"></span></div>
  </div>
`;

function openTile(bodyHtml = homeTile) {
  const page = openPage(bodyHtml, { scripts: AVATAR_SCRIPTS });
  return { page, thumbnail: page.document.querySelector("yt-thumbnail-view-model") };
}

function openPreview() {
  const page = openPage(playingPreview, { scripts: AVATAR_SCRIPTS });
  return { page, link: page.document.querySelector("a.ytdVideoPreviewMediaContainerLink") };
}

function findShown(thumbnail) {
  return thumbnail.querySelector("connoisseur-recommenders");
}

function drawOnTileAndPreview(stylesheets) {
  const page = openPage(homeTile + playingPreview, { scripts: AVATAR_SCRIPTS, stylesheets });
  const thumbnail = page.document.querySelector("yt-thumbnail-view-model");
  const link = page.document.querySelector("a.ytdVideoPreviewMediaContainerLink");
  page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Sj_FRA8TM5g" }, [niko, roman, jacob, brucie]);
  page.showRecommenders({ place: "preview", element: link, videoId: "Sj_FRA8TM5g" }, [niko, roman, jacob, brucie]);
  return { page, thumbnail, link };
}

function drawBesidePartsNamedLikeAvatars(stylesheets) {
  const { page, thumbnail, link } = drawOnTileAndPreview(stylesheets);
  markAvatarAlign(page, "right");
  const parents = [page.document.body, thumbnail, link];
  parents.forEach((element) => element.insertAdjacentHTML("beforeend", partsNamedLikeAvatars));
  return page;
}

function markAvatarAlign(page, avatarAlign) {
  page.document.documentElement.setAttribute("connoisseur-avatar-align", avatarAlign);
}

function readSides(page, element) {
  const shown = findShown(element);
  const [row, label] = [".row", ".label"].map((part) => page.getComputedStyle(shown.querySelector(part)));
  return { row: { left: row.left, right: row.right }, label: { left: label.left, right: label.right } };
}

function readStylesOutsideAvatars(page) {
  return Array.from(page.document.body.querySelectorAll("*"))
    .filter((element) => element.closest("connoisseur-recommenders") === null)
    .map((element) => readComputedStyle(page, element));
}

function readComputedStyle(page, element) {
  const style = page.getComputedStyle(element);
  return { element, values: Object.fromEntries(Array.from(style, (property) => [property, style.getPropertyValue(property)])) };
}

function findChangedStyles(before, after) {
  return after.flatMap(({ element, values }, index) =>
    Object.keys(values)
      .filter((property) => values[property] !== before[index].values[property])
      .map((property) => `${element.tagName.toLowerCase()}.${element.className} ${property}: ${values[property]}`),
  );
}

function readShown(thumbnail) {
  const shown = findShown(thumbnail);
  if (!shown) return null;
  return {
    friends: Array.from(shown.querySelectorAll(".friend"), (friend) => ({
      avatarUrl: friend.querySelector("img").src,
      nickname: friend.querySelector(".label").textContent,
    })),
    more: Array.from(shown.querySelectorAll(".more"), (more) => ({
      count: more.querySelector(".count").textContent,
      nicknames: more.querySelector(".label").textContent,
    })),
  };
}

describe("showRecommenders", () => {
  it("shows nothing on a tile whose video no friend recommended", () => {
    const { page, thumbnail } = openTile();

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, []);

    assert.equal(findShown(thumbnail), null);
  });

  it("removes the avatars when the tile changes to a video no friend recommended", () => {
    const { page, thumbnail } = openTile();
    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko]);

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "nPEbCUHV5HM" }, []);

    assert.equal(findShown(thumbnail), null);
  });

  it("removes the avatars of another video at once, before the friends for the tile's video are known", () => {
    const { page, thumbnail } = openTile();
    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko]);

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "nPEbCUHV5HM" }, undefined);

    assert.equal(findShown(thumbnail), null);
  });

  it("removes the avatars when no friend recommends the tile's video any more", () => {
    const { page, thumbnail } = openTile();
    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko]);

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, []);

    assert.equal(findShown(thumbnail), null);
  });

  it("shows a nickname that looks like markup as plain text", () => {
    const { page, thumbnail } = openTile();
    const prankster = { nickname: '<img src="x" onerror="alert(1)">', avatarUrl: "https://avatars.example/x.jpg" };

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [prankster]);

    assert.equal(findShown(thumbnail).querySelectorAll("img").length, 1);
    assert.equal(readShown(thumbnail).friends[0].nickname, prankster.nickname);
  });

  it("shows the avatar and nickname of the one friend who recommended the video", () => {
    const { page, thumbnail } = openTile();

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko]);

    assert.deepEqual(readShown(thumbnail), { friends: [niko], more: [] });
  });

  it("shows a friend without an avatar as a plain circle, loading no picture", () => {
    const { page, thumbnail } = openTile();
    const jacobWithoutAvatar = { nickname: "Little Jacob", avatarUrl: null };

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [jacobWithoutAvatar]);

    assert.equal(findShown(thumbnail).querySelector("img.avatar").hasAttribute("src"), false);
    assert.equal(findShown(thumbnail).querySelector(".label").textContent, "Little Jacob");
  });

  it("shows every friend when three recommended the video", () => {
    const { page, thumbnail } = openTile();

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko, roman, jacob]);

    assert.deepEqual(readShown(thumbnail), { friends: [niko, roman, jacob], more: [] });
  });

  it("shows the first three friends and a count naming the rest when more recommended the video", () => {
    const { page, thumbnail } = openTile();

    page.showRecommenders(
      { place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" },
      [niko, roman, jacob, brucie, packie, dwayne],
    );

    assert.deepEqual(readShown(thumbnail), {
      friends: [niko, roman, jacob],
      more: [{ count: "+3", nicknames: "Brucie Kibbutz, Packie McReary, Dwayne Forge" }],
    });
  });

  it("keeps the same avatars when asked to show the same video again", () => {
    const { page, thumbnail } = openTile();
    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko]);
    const shown = findShown(thumbnail);

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko]);

    assert.equal(findShown(thumbnail), shown);
  });

  it("keeps the same avatars while the friends for the same video are not known", () => {
    const { page, thumbnail } = openTile();
    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko]);
    const shown = findShown(thumbnail);

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, undefined);

    assert.equal(findShown(thumbnail), shown);
  });

  it("replaces the avatars when the friends who recommended the same video change", () => {
    const { page, thumbnail } = openTile();
    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko, roman]);

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [roman]);

    assert.deepEqual(readShown(thumbnail), { friends: [roman], more: [] });
  });

  it("replaces the avatars when the tile changes to another recommended video", () => {
    const { page, thumbnail } = openTile();
    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko, roman]);

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "nPEbCUHV5HM" }, [brucie]);

    assert.deepEqual(readShown(thumbnail), { friends: [brucie], more: [] });
  });

  it("adds only its own element to the tile, and no style element to the page", () => {
    const { page, thumbnail } = openTile();
    const youtubeChildren = [...thumbnail.children];

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko]);

    assert.deepEqual([...thumbnail.children], [...youtubeChildren, findShown(thumbnail)]);
    assert.equal(page.document.querySelectorAll("style").length, 0);
  });

  it("styles no element outside the avatars, even one with the class names of the avatars' parts", () => {
    const unstyled = readStylesOutsideAvatars(drawBesidePartsNamedLikeAvatars([]));

    const styled = readStylesOutsideAvatars(drawBesidePartsNamedLikeAvatars(AVATAR_STYLESHEETS));

    assert.deepEqual(findChangedStyles(unstyled, styled), []);
  });

  it("lets a click on an avatar reach the tile's link to the video", () => {
    const { page, thumbnail } = openTile();
    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko]);
    const clicks = [];
    thumbnail.closest("a").addEventListener("click", (event) => {
      clicks.push(event.target);
      event.preventDefault();
    });
    const avatar = findShown(thumbnail).querySelector(".friend img");

    avatar.click();

    assert.deepEqual(clicks, [avatar]);
  });

  it("shows the friends' avatars, nicknames and count in the preview as on a tile", () => {
    const { page, link } = openPreview();

    page.showRecommenders({ place: "preview", element: link, videoId: "Sj_FRA8TM5g" }, [niko, roman, jacob, brucie]);

    assert.deepEqual(readShown(link), {
      friends: [niko, roman, jacob],
      more: [{ count: "+1", nicknames: "Brucie Kibbutz" }],
    });
  });

  it("marks the avatars with the place they are drawn in, for the style to read", () => {
    const page = openPage(homeTile + playingPreview, { scripts: AVATAR_SCRIPTS });
    const thumbnail = page.document.querySelector("yt-thumbnail-view-model");
    const link = page.document.querySelector("a.ytdVideoPreviewMediaContainerLink");

    page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Sj_FRA8TM5g" }, [niko]);
    page.showRecommenders({ place: "preview", element: link, videoId: "Sj_FRA8TM5g" }, [niko]);

    assert.deepEqual([findShown(thumbnail), findShown(link)].map((shown) => shown.getAttribute("place")), [
      "tile",
      "preview",
    ]);
  });

  it("lets a click on an avatar in the preview reach the preview's link to the video", () => {
    const { page, link } = openPreview();
    page.showRecommenders({ place: "preview", element: link, videoId: "Sj_FRA8TM5g" }, [niko]);
    const clicks = [];
    link.addEventListener("click", (event) => {
      clicks.push(event.target);
      event.preventDefault();
    });
    const avatar = findShown(link).querySelector(".friend img");

    avatar.click();

    assert.deepEqual(clicks, [avatar]);
  });

  it("puts a tile's avatars in the left corner while the page is not marked, and when it is marked left", () => {
    const { page, thumbnail } = drawOnTileAndPreview(AVATAR_STYLESHEETS);
    const left = { row: { left: "8px", right: "auto" }, label: { left: "0px", right: "auto" } };
    assert.deepEqual(readSides(page, thumbnail), left);

    markAvatarAlign(page, "left");

    assert.deepEqual(readSides(page, thumbnail), left);
  });

  it("puts a tile's avatars in the right corner, each name at its avatar's right edge, on a page marked right", () => {
    const { page, thumbnail } = drawOnTileAndPreview(AVATAR_STYLESHEETS);

    markAvatarAlign(page, "right");

    assert.deepEqual(readSides(page, thumbnail), {
      row: { left: "auto", right: "8px" },
      label: { left: "auto", right: "0px" },
    });
  });

  it("keeps the preview's avatars in the left corner on a page marked right", () => {
    const { page, link } = drawOnTileAndPreview(AVATAR_STYLESHEETS);

    markAvatarAlign(page, "right");

    assert.deepEqual(readSides(page, link), {
      row: { left: "8px", right: "auto" },
      label: { left: "0px", right: "auto" },
    });
  });
});

describe("removeRecommenders", () => {
  it("removes the avatars from every tile", () => {
    const page = openPage(homeTile + subscriptionsTile, { scripts: AVATAR_SCRIPTS });
    const thumbnails = [...page.document.querySelectorAll("yt-thumbnail-view-model")];
    thumbnails.forEach((thumbnail) =>
      page.showRecommenders({ place: "tile", element: thumbnail, videoId: "Bg9LC73_SDo" }, [niko]),
    );

    page.removeRecommenders(page.document);

    assert.deepEqual(thumbnails.map(findShown), [null, null]);
  });
});
