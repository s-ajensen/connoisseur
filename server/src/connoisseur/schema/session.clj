(ns connoisseur.schema.session
  (:require [c3kit.apron.schema :as s]))

(def session
  {:kind            (s/kind :session)
   :id              {:type     :string
                     :strategy :pre-populated
                     :db       {:type "TEXT PRIMARY KEY"}}
   :user-id         {:type :long :db {:column "user_id"}}
   :encrypted-token {:type :string :db {:column "encrypted_token"}}
   :started-at      {:type :instant :db {:column "started_at"}}})
