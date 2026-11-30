(ns connoisseur.schema.video-status
  (:require [c3kit.apron.schema :as s]))

(def video-status
  {:kind     (assoc (s/kind :video-status) :db {:table "video_status"})
   :id       {:type     :string
              :strategy :pre-populated
              :db       {:type "TEXT PRIMARY KEY"}}
   :user-id  {:type :long :db {:column "user_id"}}
   :video-id {:type :string :db {:column "video_id"}}
   :status   {:type :keyword}})
