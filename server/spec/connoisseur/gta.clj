(ns connoisseur.gta
  (:require [clojure.set :as set]
            [clojure.string :as str])
  (:import (java.time Instant)
           (java.util Date)))

(defn- ->date [iso-8601]
  (Date/from (Instant/parse iso-8601)))

(def morning (->date "2026-11-27T04:10:00Z"))
(def noon (->date "2026-11-27T12:00:00.250Z"))
(def evening (->date "2026-11-27T19:30:00Z"))

(def liberty-city-video "LibertyCity")
(def bohan-bridge-video "BohanBridge")

(def production-url "https://api.getfriend.ly")

(defn- ->auth [{:keys [id email]}]
  {:id id :token (str (first (str/split email #"@")) "-friendly-token")})

(defn ->avatar-url [friendly-url {{:keys [id access-hash]} :avatar}]
  (str friendly-url "/files/download/" id "/" access-hash))

(defn- ->user [account]
  (assoc (select-keys account [:id :nickname])
    :avatar-url (when (:avatar account)
                  (->avatar-url production-url account))))

(defn- ->json [account]
  (set/rename-keys (->user account) {:avatar-url :avatarUrl}))

(def niko-account {:email    "niko@liberty-city.example"
                   :id       1
                   :nickname "Niko Bellic"})
(def niko-auth (->auth niko-account))
(def niko-user (->user niko-account))
(def niko-json (->json niko-account))

(def roman-account {:email    "roman@liberty-city.example"
                    :id       2184
                    :nickname "Roman Bellic"
                    :avatar   {:id 724 :access-hash "roman-avatar-hash"}})
(def roman-user (->user roman-account))
(def roman-json (->json roman-account))

(def jacob-account {:email    "jacob@liberty-city.example"
                    :id       17
                    :nickname "Little Jacob"})
(def jacob-user (->user jacob-account))
(def jacob-json (->json jacob-account))

(def dimitri-account {:email    "dimitri@liberty-city.example"
                      :id       99
                      :nickname "Dimitri Rascalov"})
(def dimitri-user (->user dimitri-account))

(def darko-account {:email    "darko@liberty-city.example"
                    :id       7
                    :nickname "Darko Brevic"})
(def darko-user (->user darko-account))

(def karen-account {:email    "karen@liberty-city.example"
                    :id       6
                    :nickname "Karen Daniels"})
(def karen-user (->user karen-account))

(def paper-contact-account {:email "paper-contact@liberty-city.example"
                            :id    5})
(def paper-contact-user (->user paper-contact-account))
