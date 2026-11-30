(ns connoisseur.migrations.20261129-user
  (:require [c3kit.apron.schema :as s]
            [c3kit.bucket.api :as db]
            [c3kit.bucket.jdbc :as jdbc]
            [c3kit.bucket.migrator :as m]))

(def user
  {:kind         (s/kind :user)
   :id           {:type     :long
                  :strategy :pre-populated
                  :db       {:type "INTEGER PRIMARY KEY"}}
   :nickname     {:type :string}
   :avatar-url   {:type :string}
   :friend-ids   {:type :string}
   :refreshed-at {:type :instant}})

(defn up []
  (m/install-schema! user))

(defn down []
  (jdbc/drop-table @db/impl "user"))
