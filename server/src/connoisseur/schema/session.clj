(ns connoisseur.schema.session
  (:require [c3kit.apron.schema :as s]))

(def session
  {:kind            (s/kind :session)
   :id              {:type     :string
                     :strategy :pre-populated
                     :db       {:type "TEXT PRIMARY KEY"}}
   :user-id         {:type :long}
   :encrypted-token {:type :string}
   :started-at      {:type :instant}})
