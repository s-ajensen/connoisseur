(ns connoisseur.gta
  (:require [clojure.set :as set]
            [connoisseur.config :as config])
  (:import (java.time Instant)
           (java.util Date)))

(defn- ->date [iso-8601]
  (Date/from (Instant/parse iso-8601)))

(def morning (->date "2026-11-27T04:10:00Z"))
(def noon (->date "2026-11-27T12:00:00.250Z"))
(def evening (->date "2026-11-27T19:30:00Z"))

(def liberty-city-video "LibertyCity")
(def bohan-bridge-video "BohanBridge")

(defn ->user [{:keys [avatar] :as account}]
  (assoc (select-keys account [:id :nickname])
    :avatar-url (when avatar
                  (str (:friendly-url config/env) "/files/download/"
                    (:id avatar) "/" (:access-hash avatar)))))

(defn ->json [account]
  (set/rename-keys (->user account) {:avatar-url :avatarUrl}))

(def niko-account {:email    "niko@liberty-city.example"
                   :id       1
                   :nickname "Niko Bellic"})
(def niko-id (:id niko-account))
(def niko-auth {:id niko-id :token "niko-friendly-token"})
(def niko-user (->user niko-account))
(def niko-json (->json niko-account))

(def roman-account {:email    "roman@liberty-city.example"
                    :id       2184
                    :nickname "Roman Bellic"
                    :avatar   {:id 724 :access-hash "roman-avatar-hash"}})
(def roman-id (:id roman-account))
(def roman-user (->user roman-account))

(def jacob-account {:email    "jacob@liberty-city.example"
                    :id       17
                    :nickname "Little Jacob"})
(def jacob-id (:id jacob-account))
(def jacob-user (->user jacob-account))
(def jacob-json (->json jacob-account))

(def dimitri-account {:email    "dimitri@liberty-city.example"
                      :id       99
                      :nickname "Dimitri Rascalov"})
(def dimitri-id (:id dimitri-account))

(def darko-account {:email    "darko@liberty-city.example"
                    :id       7
                    :nickname "Darko Brevic"})

(def karen-account {:email    "karen@liberty-city.example"
                    :id       6
                    :nickname "Karen Daniels"})

(def paper-contact-account {:email "paper-contact@liberty-city.example"
                            :id    5})
(def paper-contact-id (:id paper-contact-account))
