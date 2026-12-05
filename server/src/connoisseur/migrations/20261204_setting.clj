(ns connoisseur.migrations.20261204-setting
  (:require [c3kit.apron.schema :as s]
            [c3kit.bucket.api :as db]
            [c3kit.bucket.jdbc :as jdbc]
            [c3kit.bucket.migrator :as m]))

(def setting
  {:kind              (s/kind :setting)
   :id                {:type     :long
                       :strategy :pre-populated
                       :db       {:type "INTEGER PRIMARY KEY"}}
   :replacement-ratio {:type :double :db {:column "replacement_ratio"}}
   :muted-friends     {:type :string :db {:column "muted_friends"}}})

(defn up []
  (m/install-schema! setting))

(defn down []
  (jdbc/drop-table @db/impl "setting"))
