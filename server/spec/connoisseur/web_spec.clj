(ns connoisseur.web-spec
  (:require [c3kit.bucket.spec-helperc :as helperc]
            [connoisseur.schema.full :as full]
            [connoisseur.web :as web]
            [jsonista.core :as j]
            [speclj.core :refer [around describe it should-contain
                                 should-start-with should=]])
  (:import (java.time Instant)
           (java.util Date)))

(def roman-avatar "https://api.getfriend.ly/files/download/2184/abc")

(def niko {:id 1 :nickname "Niko Bellic" :avatar-url nil})
(def roman {:id 2184 :nickname "Roman Bellic" :avatar-url roman-avatar})
(def jacob {:id 17 :nickname "Little Jacob" :avatar-url nil})
(def paper-contact {:id 5 :avatar-url nil})
(def karen {:id 6})

(def friendships {1    [roman jacob]
                  2184 [niko]
                  17   [niko]
                  6    [paper-contact]})

(def ^:dynamic *handler*)
(def ^:dynamic *clock*)

(defn- ->date [iso-8601]
  (Date/from (Instant/parse iso-8601)))

(defn- authenticate [request]
  (if-let [id (get-in request [:headers "x-test-user"])]
    {:user {:id (parse-long id)}}
    {:status 401}))

(defn- friends-of [{:keys [id]}]
  (get friendships id []))

(defn- request [method uri & {:keys [user]}]
  (*handler* (cond-> {:request-method method :uri uri :headers {}}
               user (assoc-in [:headers "x-test-user"] (str (:id user))))))

(defn- recommend [video-id user]
  (request :put (str "/recommendations/" video-id) :user user))

(defn- withdraw [video-id user]
  (request :delete (str "/recommendations/" video-id) :user user))

(defn- read-json [response]
  (j/read-value (:body response) j/keyword-keys-object-mapper))

(defn- read-content-type [response]
  (get-in response [:headers "Content-Type"]))

(describe "web"
  (helperc/with-schemas full/full-schema)

  (around [it]
    (binding [*clock*   (atom (->date "2026-11-27T04:10:00Z"))
              *handler* (web/handler {:authenticate authenticate
                                      :friends-of   friends-of
                                      :now          #(deref *clock*)})]
      (it)))

  (it "answers 404 for an unknown path"
    (should= 404 (:status (request :get "/nowhere"))))

  (it "answers 405 for a known path with the wrong method"
    (should= 405 (:status (request :post "/recommendations")))
    (should= 405 (:status (request :get "/recommendations/LibertyCity"))))

  (it "answers 401 when the caller is not authenticated"
    (should= 401 (:status (request :get "/recommendations")))
    (should= 401 (:status (recommend "LibertyCity" nil)))
    (should= 401 (:status (withdraw "LibertyCity" nil))))

  (it "answers 401 before it checks the video id"
    (should= 401 (:status (recommend "short" nil)))
    (should= 401 (:status (withdraw "short" nil))))

  (it "answers 400 for a video id that is not 11 characters of [A-Za-z0-9_-]"
    (should= 400 (:status (recommend "LibertyCityX" niko)))
    (should= 400 (:status (recommend "LibertyCit%21" niko)))
    (should= 400 (:status (recommend "aLibertyCity" niko)))
    (should= 400 (:status (withdraw "LibertyCit." niko))))

  (it "explains a malformed video id in JSON, echoing only the path"
    (let [response (recommend "short" niko)
          body     (read-json response)]
      (should= 400 (:status response))
      (should-start-with "application/json" (read-content-type response))
      (should= {:videoId "short"} (:value body))
      (should-contain :videoId (:humanized body))))

  (it "answers 204 to recommending and withdrawing"
    (should= 204 (:status (recommend "LibertyCity" roman)))
    (should= 204 (:status (withdraw "LibertyCity" roman))))

  (it "writes the listing as JSON with camelCase keys and ISO-8601 times"
    (recommend "LibertyCity" roman)
    (reset! *clock* (->date "2026-11-27T12:00:00.250Z"))
    (recommend "BohanBridge" jacob)
    (let [response (request :get "/recommendations" :user niko)]
      (should= 200 (:status response))
      (should-start-with "application/json" (read-content-type response))
      (should= {:friends         [{:id        2184
                                   :nickname  "Roman Bellic"
                                   :avatarUrl roman-avatar}
                                  {:id        17
                                   :nickname  "Little Jacob"
                                   :avatarUrl nil}]
                :recommendations [{:videoId       "BohanBridge"
                                   :friendId      17
                                   :recommendedAt "2026-11-27T12:00:00.250Z"}
                                  {:videoId       "LibertyCity"
                                   :friendId      2184
                                   :recommendedAt "2026-11-27T04:10:00Z"}]}
        (read-json response))))

  (it "writes avatar addresses without escaping their slashes"
    (recommend "LibertyCity" roman)
    (should-contain (str "\"" roman-avatar "\"")
      (slurp (:body (request :get "/recommendations"
                      :user niko)))))

  (it "answers 500 when the listing does not match its declared shape"
    (recommend "LibertyCity" paper-contact)
    (should= 500 (:status (request :get "/recommendations" :user karen)))))
