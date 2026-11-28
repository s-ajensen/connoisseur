(ns connoisseur.recommendation
  (:require [c3kit.bucket.api :as db]
            [connoisseur.friend :as friend]
            [connoisseur.response :as response]))

(def VideoPath
  [:map [:video-id [:re #"^[A-Za-z0-9_-]{11}$"]]])

(def Recommendation
  [:map
   [:video-id :string]
   [:friend-id :int]
   [:recommended-at inst?]])

(def Listing
  [:map
   [:friends [:sequential friend/Friend]]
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

(defn- read-context [request key]
  (get-in request [:context key]))

(defn- read-user-id [request]
  (get-in request [:user :id]))

(defn- read-video-id [request]
  (get-in request [:parameters :path :video-id]))

(defn- select-recommenders [friends recommendations]
  (let [recommender-ids (set (map :user-id recommendations))]
    (filter (comp recommender-ids :id) friends)))

(defn- ->listed [{:keys [video-id user-id recommended-at]}]
  {:video-id video-id :friend-id user-id :recommended-at recommended-at})

(defn web-list [request]
  (let [friends-of (read-context request :friends-of)
        friends    (friends-of (:user request))
        found      (find-by-users (map :id friends))]
    (response/ok {:friends         (select-recommenders friends found)
                  :recommendations (map ->listed found)})))

(defn web-recommend [request]
  (let [now (read-context request :now)]
    (recommend! (read-user-id request) (read-video-id request) (now))
    (response/no-content)))

(defn web-withdraw [request]
  (withdraw! (read-user-id request) (read-video-id request))
  (response/no-content))
