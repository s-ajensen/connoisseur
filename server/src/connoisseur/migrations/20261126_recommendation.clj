(ns connoisseur.migrations.20261126-recommendation
  (:require [c3kit.apron.schema :as s]
            [c3kit.bucket.api :as db]
            [c3kit.bucket.jdbc :as jdbc]
            [c3kit.bucket.migrator :as m]))

(def recommendation
  {:kind           (s/kind :recommendation)
   :id             {:type     :string
                    :strategy :pre-populated
                    :db       {:type "TEXT PRIMARY KEY"}}
   :user-id        {:type :long}
   :video-id       {:type :string}
   :recommended-at {:type :instant}})

(defn up []
  (m/install-schema! recommendation))

(defn down []
  (jdbc/drop-table @db/impl "recommendation"))
