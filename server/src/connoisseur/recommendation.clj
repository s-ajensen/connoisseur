(ns connoisseur.recommendation
  (:require [c3kit.apron.time :as time]
            [c3kit.bucket.api :as db]
            [connoisseur.config :as config]
            [connoisseur.friendly :as friendly]
            [connoisseur.response :as response]
            [connoisseur.user :as user])
  (:import (clojure.lang ExceptionInfo)))

(def VideoPath
  [:map [:video-id [:re #"^[A-Za-z0-9_-]{11}$"]]])

(def Recommendation
  [:map
   [:video-id :string]
   [:friend-id :int]
   [:recommended-at inst?]])

(def Listing
  [:map
   [:friends [:sequential friendly/User]]
   [:recommendations [:sequential Recommendation]]])

(defn- ->recommendation-id [user-id video-id]
  (str user-id ":" video-id))

(defn recommend! [user-id video-id recommended-at]
  (let [id (->recommendation-id user-id video-id)]
    (when-not (db/entity :recommendation id)
      (db/tx {:kind           :recommendation
              :id             id
              :user-id        user-id
              :video-id       video-id
              :recommended-at recommended-at}))))

(defn withdraw! [user-id video-id]
  (let [id (->recommendation-id user-id video-id)]
    (when-let [recommendation (db/entity :recommendation id)]
      (db/delete recommendation))))

(defn find-by-users [user-ids]
  (db/find :recommendation
    :where {:user-id (vec user-ids)}
    :order-by {:recommended-at :desc}))

(defn- read-user-id [request]
  (get-in request [:user :id]))

(defn- read-video-id [request]
  (get-in request [:parameters :path :video-id]))

(defn- ->listed [{:keys [video-id user-id recommended-at]}]
  {:video-id video-id :friend-id user-id :recommended-at recommended-at})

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

(defn maybe-refresh-user! [auth refreshed-at]
  (when (refresh-due? refreshed-at)
    (try-refresh-user! auth refreshed-at)))

(defn web-list [request]
  (let [auth         (:user request)
        refreshed-at (:refreshed-at (user/by-id (:id auth)))]
    (maybe-refresh-user! auth refreshed-at)
    (let [found (find-by-users (user/friend-ids (:id auth)))]
      (response/ok {:friends         (user/find-profiles (map :user-id found))
                    :recommendations (map ->listed found)}))))

(defn web-recommend [request]
  (recommend! (read-user-id request) (read-video-id request) (time/now))
  (response/no-content))

(defn web-withdraw [request]
  (withdraw! (read-user-id request) (read-video-id request))
  (response/no-content))
