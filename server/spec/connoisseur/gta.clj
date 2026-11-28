(ns connoisseur.gta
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

(defn ->avatar-url [friendly-url {{:keys [id access-hash]} :avatar}]
  (str friendly-url "/files/download/" id "/" access-hash))

(def niko-account {:email    "niko@liberty-city.example"
                   :id       1
                   :nickname "Niko Bellic"})
(def niko-auth {:id 1 :token "niko-friendly-token"})
(def niko-user {:id 1 :nickname "Niko Bellic" :avatar-url nil})
(def niko-json {:id 1 :nickname "Niko Bellic" :avatarUrl nil})

(def roman-account {:email    "roman@liberty-city.example"
                    :id       2184
                    :nickname "Roman Bellic"
                    :avatar   {:id 724 :access-hash "roman-avatar-hash"}})
(def roman-user {:id         2184
                 :nickname   "Roman Bellic"
                 :avatar-url (->avatar-url production-url roman-account)})
(def roman-json {:id        2184
                 :nickname  "Roman Bellic"
                 :avatarUrl (->avatar-url production-url roman-account)})

(def jacob-account {:email    "jacob@liberty-city.example"
                    :id       17
                    :nickname "Little Jacob"})
(def jacob-user {:id 17 :nickname "Little Jacob" :avatar-url nil})
(def jacob-json {:id 17 :nickname "Little Jacob" :avatarUrl nil})

(def dimitri-account {:email    "dimitri@liberty-city.example"
                      :id       99
                      :nickname "Dimitri Rascalov"})
(def dimitri-user {:id 99 :nickname "Dimitri Rascalov" :avatar-url nil})

(def darko-user {:id 7 :nickname "Darko Brevic" :avatar-url nil})

(def karen-user {:id 6 :nickname "Karen Daniels" :avatar-url nil})

(def paper-contact-account {:email "paper-contact@liberty-city.example"
                            :id    5})
(def paper-contact-user {:id 5 :avatar-url nil})
