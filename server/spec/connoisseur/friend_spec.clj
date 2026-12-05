(ns connoisseur.friend-spec
  (:require [c3kit.apron.time :as time]
            [c3kit.bucket.spec-helperc :as helperc]
            [connoisseur.config :as config]
            [connoisseur.friend :as friend]
            [connoisseur.gta :as gta]
            [connoisseur.helpers.fake-friendly :as fake]
            [connoisseur.schema.full :as full]
            [connoisseur.user :as user]
            [speclj.core :refer [around describe it should=]])
  (:import (clojure.lang ExceptionInfo)))

(def ^:dynamic *fake*)

(defn- log-in [account]
  (user/save! (gta/->user account))
  (fake/authorize! *fake* (:id account)))

(defn- list-for [account now]
  (with-redefs [time/now (constantly now)]
    (friend/web-list {:user (log-in account)})))

(defn- list-friend-ids [account now]
  (map :id (get-in (list-for account now) [:body :friends])))

(defn- count-friendly-requests []
  (count (fake/read-requests *fake*)))

(describe "friend"
  (helperc/with-schemas full/full-schema)

  (around [it]
    (fake/with-fake-friendly
      (fn [fake]
        (binding [*fake* fake]
          (doseq [account [gta/niko-account gta/roman-account
                           gta/jacob-account gta/dimitri-account
                           gta/darko-account]]
            (fake/add-account! fake account))
          (fake/befriend! fake gta/niko-id gta/roman-id)
          (fake/befriend! fake gta/niko-id gta/jacob-id)
          (with-redefs [config/env {:friendly-url          (fake/read-url fake)
                                    :refresh-after-minutes 600}]
            (it))))))

  (it "throws unavailable when Friendly is down and no friends are saved"
    (fake/fail-requests! *fake* 503)
    (should= :friendly/unavailable
      (try
        (list-for gta/niko-account gta/morning)
        (catch ExceptionInfo e
          (:type (ex-data e))))))

  (it "serves saved friends and keeps the refresh time when Friendly is down"
    (log-in gta/roman-account)
    (list-for gta/niko-account gta/morning)
    (fake/fail-requests! *fake* 503)
    (should= [gta/roman-id] (list-friend-ids gta/niko-account gta/evening))
    (should= gta/morning (:refreshed-at (user/by-id gta/niko-id))))

  (it "lists no friends for a caller with none"
    (should= {:status 200 :body {:friends []}}
      (list-for gta/darko-account gta/morning)))

  (it "lists every friend who has logged in, and no friend who has not"
    (log-in gta/roman-account)
    (should= {:status 200 :body {:friends [(gta/->user gta/roman-account)]}}
      (list-for gta/niko-account gta/morning)))

  (it "asks Friendly at the first request and saves the friend ids and time"
    (list-for gta/niko-account gta/morning)
    (should= [#{gta/roman-id gta/jacob-id} gta/morning]
      ((juxt :friend-ids :refreshed-at) (user/by-id gta/niko-id))))

  (it "asks Friendly nothing inside the window, missing a new friendship"
    (log-in gta/dimitri-account)
    (list-for gta/niko-account gta/morning)
    (fake/befriend! *fake* gta/niko-id gta/dimitri-id)
    (let [asked (count-friendly-requests)]
      (should= [] (list-friend-ids gta/niko-account gta/noon))
      (should= asked (count-friendly-requests))))

  (it "asks Friendly again once the window ends, dropping an unfriended user"
    (log-in gta/roman-account)
    (should= [gta/roman-id] (list-friend-ids gta/niko-account gta/morning))
    (fake/unfriend! *fake* gta/niko-id gta/roman-id)
    (should= [] (list-friend-ids gta/niko-account gta/evening)))

  (it "updates the caller's own saved profile at a refresh"
    (let [renamed (assoc gta/niko-account :nickname "Nikolai")]
      (list-for gta/niko-account gta/morning)
      (fake/add-account! *fake* renamed)
      (list-for gta/niko-account gta/evening)
      (should= [(gta/->user renamed)] (user/find-profiles [gta/niko-id]))))

  (it "updates the saved profiles of friends at a refresh, creating no user"
    (let [renamed (-> gta/roman-account
                      (dissoc :avatar)
                      (assoc :nickname "Cousin Roman"))]
      (log-in gta/roman-account)
      (fake/add-account! *fake* renamed)
      (list-for gta/niko-account gta/morning)
      (should= [(gta/->user renamed)] (user/find-profiles [gta/roman-id]))
      (should= nil (user/by-id gta/jacob-id)))))
