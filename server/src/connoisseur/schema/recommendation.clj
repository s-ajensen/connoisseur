(ns connoisseur.schema.recommendation
  (:require [c3kit.apron.schema :as s]))

(def recommendation
  {:kind           (s/kind :recommendation)
   :id             {:type     :string
                    :strategy :pre-populated
                    :db       {:type "TEXT PRIMARY KEY"}}
   :user-id        {:type :long :db {:column "user_id"}}
   :video-id       {:type :string :db {:column "video_id"}}
   :recommended-at {:type :instant :db {:column "recommended_at"}}})
