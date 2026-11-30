(ns connoisseur.migrations.20261130-snake-case-columns
  (:require [c3kit.bucket.migrator :as m]))

(def renames
  [[:recommendation :user-id :user_id]
   [:recommendation :video-id :video_id]
   [:recommendation :recommended-at :recommended_at]
   [:session :user-id :user_id]
   [:session :encrypted-token :encrypted_token]
   [:session :started-at :started_at]
   [:user :avatar-url :avatar_url]
   [:user :friend-ids :friend_ids]
   [:user :refreshed-at :refreshed_at]])

(defn up []
  (doseq [[kind kebab snake] renames]
    (m/rename-attribute! kind kebab kind snake)))

(defn down []
  (doseq [[kind kebab snake] renames]
    (m/rename-attribute! kind snake kind kebab)))
