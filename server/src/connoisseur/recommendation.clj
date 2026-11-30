(ns connoisseur.recommendation
  (:require [c3kit.apron.time :as time]
            [c3kit.bucket.api :as db]
            [connoisseur.config :as config]
            [connoisseur.friendly :as friendly]
            [connoisseur.response :as response]
            [connoisseur.user :as user])
  (:import (clojure.lang ExceptionInfo)))

(def VideoId
  [:re #"^[A-Za-z0-9_-]{11}\z"])

(def VideoPath
  [:map [:video-id VideoId]])

(def VideoList
  [:map [:video-ids [:sequential {:min 1 :max 500} VideoId]]])

(def Status
  [:enum :seen :skipped])

(def StatusReport
  [:map [:status Status]])

(def Recommendation
  [:map
   [:video-id :string]
   [:friend-id :int]
   [:recommended-at inst?]
   [:status [:maybe Status]]])

(def Listing
  [:map
   [:friends [:sequential friendly/User]]
   [:recommendations [:sequential Recommendation]]
   [:own-video-ids [:sequential VideoId]]])

(defn- ->id [user-id video-id]
  (str user-id ":" video-id))

(defn- read-user-id [request]
  (get-in request [:user :id]))

(defn recommend! [user-id video-ids recommended-at]
  (let [ids             (mapv #(->id user-id %) video-ids)
        known-ids       (set (map :id (db/find :recommendation
                                        :where {:id ids})))
        recommendations (for [[id video-id] (zipmap ids video-ids)
                              :when         (not (known-ids id))]
                          {:kind           :recommendation
                           :id             id
                           :user-id        user-id
                           :video-id       video-id
                           :recommended-at recommended-at})]
    (db/tx* recommendations)))

(defn web-recommend [request]
  (let [video-ids (get-in request [:parameters :body :video-ids])]
    (recommend! (read-user-id request) video-ids (time/now))
    (response/no-content)))

(defn withdraw! [user-id video-id]
  (let [id (->id user-id video-id)]
    (when-let [recommendation (db/entity :recommendation id)]
      (db/delete recommendation))))

(defn web-withdraw [request]
  (let [video-id (get-in request [:parameters :path :video-id])]
    (withdraw! (read-user-id request) video-id)
    (response/no-content)))

(defn- recommended-by? [user-ids video-id]
  (seq (db/find :recommendation
         :where {:user-id (vec user-ids) :video-id video-id})))

(defn- mark! [user-id video-id status]
  (db/tx {:kind     :video-status
          :id       (->id user-id video-id)
          :user-id  user-id
          :video-id video-id
          :status   status}))

(defn web-mark [request]
  (let [user-id  (read-user-id request)
        video-id (get-in request [:parameters :path :video-id])
        status   (get-in request [:parameters :body :status])]
    (if (recommended-by? (user/friend-ids user-id) video-id)
      (do
        (mark! user-id video-id status)
        (response/no-content))
      (response/not-found))))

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

(defn find-by-users [user-ids]
  (db/find :recommendation
    :where {:user-id (vec user-ids)}
    :order-by {:recommended-at :desc}))

(defn- find-statuses [user-id]
  (into {} (map (juxt :video-id :status))
    (db/find :video-status :where {:user-id user-id})))

(defn- ->listed [statuses {:keys [video-id user-id recommended-at]}]
  {:video-id       video-id
   :friend-id      user-id
   :recommended-at recommended-at
   :status         (statuses video-id)})

(defn list-recommendations [auth]
  (let [own?     #(= (:id auth) (:user-id %))
        found    (find-by-users (conj (user/friend-ids (:id auth)) (:id auth)))
        theirs   (remove own? found)
        statuses (find-statuses (:id auth))]
    {:friends         (user/find-profiles (map :user-id theirs))
     :recommendations (map (partial ->listed statuses) theirs)
     :own-video-ids   (map :video-id (filter own? found))}))

(defn web-list [request]
  (let [auth         (:user request)
        refreshed-at (:refreshed-at (user/by-id (:id auth)))]
    (maybe-refresh-user! auth refreshed-at)
    (response/ok (list-recommendations auth))))
