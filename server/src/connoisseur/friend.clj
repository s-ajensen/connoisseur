(ns connoisseur.friend
  (:require [c3kit.apron.time :as time]
            [connoisseur.config :as config]
            [connoisseur.friendly :as friendly]
            [connoisseur.response :as response]
            [connoisseur.user :as user])
  (:import (clojure.lang ExceptionInfo)))

(def Friends
  [:map [:friends [:sequential friendly/User]]])

(defn- refresh-due? [refreshed-at]
  (or (nil? refreshed-at)
    (<= (time/minutes (:refresh-after-minutes config/env))
        (time/millis-between (time/now) refreshed-at))))

(defn- refresh-user! [auth]
  (let [profile (friendly/find-self auth)
        friends (friendly/list-friends auth)]
    (user/save! (assoc profile
                  :friend-ids (set (map :id friends))
                  :refreshed-at (time/now)))
    (user/update-profiles! friends)))

(defn- try-refresh-user! [auth refreshed-at]
  (try
    (refresh-user! auth)
    (catch ExceptionInfo e
      (when-not (and refreshed-at
                  (= :friendly/unavailable (:type (ex-data e))))
        (throw e)))))

(defn maybe-refresh-user! [auth]
  (let [refreshed-at (:refreshed-at (user/by-id (:id auth)))]
    (when (refresh-due? refreshed-at)
      (try-refresh-user! auth refreshed-at))))

(defn web-list [request]
  (let [auth (:user request)]
    (maybe-refresh-user! auth)
    (response/ok
      {:friends (user/find-profiles (user/friend-ids (:id auth)))})))
