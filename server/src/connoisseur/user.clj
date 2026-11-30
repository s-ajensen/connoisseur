(ns connoisseur.user
  (:require [c3kit.bucket.api :as db]
            [clojure.edn :as edn]
            [malli.core :as m]
            [malli.transform :as mt]))

(def User
  [:map
   [:id :int]
   [:nickname :string]
   [:avatar-url {:optional true} [:maybe :string]]
   [:friend-ids {:optional true}
    [:set {:decode/db edn/read-string :encode/db pr-str} :int]]
   [:refreshed-at {:optional true} inst?]])

(def ^:private db-transformer (mt/transformer {:name :db}))

(defn- decode [row]
  (m/decode User row db-transformer))

(defn by-id [user-id]
  (decode (db/entity :user user-id)))

(defn- by-ids [user-ids]
  (map decode
    (db/find :user :where {:id (vec user-ids)} :order-by {:id :asc})))

(defn save! [user]
  (db/tx (m/encode User
           (merge (by-id (:id user)) {:kind :user} user)
           db-transformer)))

(defn update-profiles! [profiles]
  (let [saved-ids (set (map :id (by-ids (map :id profiles))))]
    (run! save! (filter (comp saved-ids :id) profiles))))

(defn friend-ids [user-id]
  (set (:friend-ids (by-id user-id))))

(defn- ->profile [{:keys [id nickname avatar-url]}]
  {:id id :nickname nickname :avatar-url avatar-url})

(defn find-profiles [user-ids]
  (map ->profile (by-ids user-ids)))
