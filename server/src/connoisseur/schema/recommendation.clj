(ns connoisseur.schema.recommendation
  (:require [c3kit.apron.schema :as s]))

(def recommendation
  {:kind           (s/kind :recommendation)
   :id             {:type     :string
                    :strategy :pre-populated
                    :db       {:type "TEXT PRIMARY KEY"}}
   :user-id        {:type :long}
   :video-id       {:type :string}
   :recommended-at {:type :instant}})
