import { createRecommendersListener } from "../../../src/worker/recommenders-listener.js";

export function createFakeRuntime(
  recommendations = {},
  { pickedVideoIds = [], ownVideoIds = null, acceptChanges = true, avatarAlign = "left" } = {},
) {
  const answers = { recommendations, pickedVideoIds, ownVideoIds, avatarAlign };
  const listener = createRecommendersListener(async () => answers.recommendations);
  const unanswered = new Set();
  const pageListeners = [];
  return {
    id: "connoisseur",
    sentMessages: [],
    onMessage: { addListener: (pageListener) => pageListeners.push(pageListener) },

    sendMessage(message) {
      if (!this.id) throw new Error("Extension context invalidated.");
      const sent = structuredClone(message);
      this.sentMessages.push(sent);
      if (sent.pickVideos) return Promise.resolve(choosePicks(answers.pickedVideoIds, sent.pickVideos));
      if (sent.whichRecommended) return Promise.resolve(chooseOwn(answers.ownVideoIds, sent.whichRecommended));
      if (sent.recommend || sent.unrecommend || sent.markVideo) return Promise.resolve(acceptChanges);
      if (sent.whichAvatarAlign) return Promise.resolve(answers.avatarAlign);
      return new Promise((resolve, reject) => {
        unanswered.add(reject);
        listener(sent, { id: this.id }, (response) => {
          unanswered.delete(reject);
          resolve(structuredClone(response));
        });
      });
    },

    changeAnswers(changed) {
      Object.assign(answers, changed);
    },

    deliverFromWorker(message) {
      pageListeners.forEach((pageListener) => pageListener(structuredClone(message), { id: this.id }, () => {}));
    },

    reloadExtension() {
      this.id = undefined;
      unanswered.forEach((reject) => reject(new Error("Extension context invalidated.")));
      unanswered.clear();
    },
  };
}

function chooseOwn(ownVideoIds, videoIds) {
  return ownVideoIds && videoIds.filter((videoId) => ownVideoIds.includes(videoId));
}

function choosePicks(pickedVideoIds, question) {
  if (typeof pickedVideoIds === "function") return { add: [], drop: [], ...pickedVideoIds(question) };
  return { add: [...pickedVideoIds], drop: [] };
}
