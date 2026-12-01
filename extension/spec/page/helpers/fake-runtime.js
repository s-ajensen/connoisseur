import { createRecommendersListener } from "../../../src/worker/recommenders-listener.js";

export function createFakeRuntime(recommendations = {}, { pickedVideoIds = [], ownVideoIds = null, acceptChanges = true } = {}) {
  const listener = createRecommendersListener(async () => recommendations);
  const unanswered = new Set();
  return {
    id: "connoisseur",
    sentMessages: [],

    sendMessage(message) {
      if (!this.id) throw new Error("Extension context invalidated.");
      const sent = structuredClone(message);
      this.sentMessages.push(sent);
      if (sent.pickVideos) return Promise.resolve(choosePicks(pickedVideoIds, sent.pickVideos));
      if (sent.whichRecommended) return Promise.resolve(chooseOwn(ownVideoIds, sent.whichRecommended));
      if (sent.recommend || sent.unrecommend || sent.markVideo) return Promise.resolve(acceptChanges);
      return new Promise((resolve, reject) => {
        unanswered.add(reject);
        listener(sent, { id: this.id }, (response) => {
          unanswered.delete(reject);
          resolve(structuredClone(response));
        });
      });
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
  return typeof pickedVideoIds === "function" ? pickedVideoIds(question) : [...pickedVideoIds];
}

