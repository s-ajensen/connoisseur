(ns connoisseur.migrations.20261127-session
  (:require [c3kit.apron.schema :as s]
            [c3kit.bucket.api :as db]
            [c3kit.bucket.jdbc :as jdbc]
            [c3kit.bucket.migrator :as m]))

(def session
  {:kind            (s/kind :session)
   :id              {:type     :string
                     :strategy :pre-populated
                     :db       {:type "TEXT PRIMARY KEY"}}
   :user-id         {:type :long}
   :encrypted-token {:type :string}
   :started-at      {:type :instant}})

(defn up []
  (m/install-schema! session))

(defn down []
  (jdbc/drop-table @db/impl "session"))
