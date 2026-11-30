(ns connoisseur.migrations.20261130-video-status
  (:require [c3kit.apron.schema :as s]
            [c3kit.bucket.api :as db]
            [c3kit.bucket.jdbc :as jdbc]
            [c3kit.bucket.migrator :as m]))

(def video-status
  {:kind     (assoc (s/kind :video-status) :db {:table "video_status"})
   :id       {:type     :string
              :strategy :pre-populated
              :db       {:type "TEXT PRIMARY KEY"}}
   :user-id  {:type :long :db {:column "user_id"}}
   :video-id {:type :string :db {:column "video_id"}}
   :status   {:type :keyword}})

(defn up []
  (m/install-schema! video-status))

(defn down []
  (jdbc/drop-table @db/impl "video_status"))
