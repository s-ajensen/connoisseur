(ns connoisseur.schema.user
  (:require [c3kit.apron.schema :as s]))

(def user
  {:kind         (s/kind :user)
   :id           {:type     :long
                  :strategy :pre-populated
                  :db       {:type "INTEGER PRIMARY KEY"}}
   :nickname     {:type :string}
   :avatar-url   {:type :string :db {:column "avatar_url"}}
   :friend-ids   {:type :string :db {:column "friend_ids"}}
   :refreshed-at {:type :instant :db {:column "refreshed_at"}}})
