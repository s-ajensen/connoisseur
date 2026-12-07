(ns connoisseur.setting
  (:require [c3kit.bucket.api :as db]
            [clojure.edn :as edn]
            [connoisseur.response :as response]
            [malli.core :as m]
            [malli.transform :as mt]
            [malli.util :as mu]))

(def Settings
  [:map
   [:replacement-ratio [:double {:min 0 :max 1}]]
   [:muted-friends
    [:set {:decode/db edn/read-string :encode/db pr-str} :int]]
   [:avatar-align [:enum :left :right]]])

(def Changes
  (mu/optional-keys Settings))

(def defaults
  {:replacement-ratio 0.25 :muted-friends #{} :avatar-align :left})

(def ^:private db-transformer (mt/transformer {:name :db}))

(defn by-user-id [user-id]
  (let [row (db/entity :setting user-id)]
    (merge defaults
      (select-keys (m/decode Settings row db-transformer) (keys defaults)))))

(defn web-read [request]
  (response/ok (by-user-id (get-in request [:user :id]))))

(defn save! [user-id changes]
  (db/tx (m/encode Settings
           (merge (by-user-id user-id) changes {:kind :setting :id user-id})
           db-transformer)))

(defn web-save [request]
  (save! (get-in request [:user :id]) (get-in request [:parameters :body]))
  (response/no-content))
