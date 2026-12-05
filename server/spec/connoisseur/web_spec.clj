(ns connoisseur.web-spec
  (:require [c3kit.apron.time :as time]
            [c3kit.bucket.api :as db]
            [c3kit.bucket.spec-helperc :as helperc]
            [connoisseur.config :as config]
            [connoisseur.gta :as gta]
            [connoisseur.helpers.fake-friendly :as fake]
            [connoisseur.schema.full :as full]
            [connoisseur.session :as session]
            [connoisseur.user :as user]
            [connoisseur.web :as web]
            [jsonista.core :as j]
            [speclj.core :refer [around describe it should-contain
                                 should-not-contain should-start-with
                                 should=]])
  (:import (java.io ByteArrayInputStream)))

(def ^:dynamic *fake*)

(defn- start-session [account]
  (user/save! (gta/->user account))
  (session/start! (fake/authorize! *fake* (:id account)) (time/now)))

(defn- ->bearer [secret]
  {"authorization" (str "Bearer " secret)})

(defn- request [method uri & {:keys [account secret]}]
  (let [secret (or secret (some-> account start-session))]
    (web/handler {:request-method method
                  :uri            uri
                  :headers        (if secret (->bearer secret) {})})))

(defn- send-bytes [method uri ^bytes body & {:keys [secret]}]
  (web/handler {:request-method method
                :uri            uri
                :headers        (merge {"content-type" "application/json"}
                                  (some-> secret ->bearer))
                :body           (ByteArrayInputStream. body)}))

(defn- post-bytes [uri body & options]
  (apply send-bytes :post uri body options))

(defn- post-json [uri body & options]
  (apply post-bytes uri (j/write-value-as-bytes body) options))

(defn- put-json [uri body & options]
  (apply send-bytes :put uri (j/write-value-as-bytes body) options))

(defn- request-code [email]
  (post-json "/session/code" {:email email}))

(defn- log-in [email code]
  (post-json "/session" {:email email :code code}))

(defn- read-mailed-code [account]
  (request-code (:email account))
  (:code (fake/read-mail *fake* (:email account))))

(defn- recommend [video-ids account]
  (post-json "/recommendations" {:videoIds video-ids}
    :secret (some-> account start-session)))

(defn- mark [status video-id account]
  (put-json (str "/video-statuses/" video-id) {:status status}
    :secret (some-> account start-session)))

(defn- save-settings [settings account]
  (put-json "/settings" settings :secret (some-> account start-session)))

(defn- generate-video-ids [n]
  (map #(format "Video%06d" %) (range n)))

(defn- withdraw [video-id account]
  (request :delete (str "/recommendations/" video-id) :account account))

(defn- read-json [response]
  (j/read-value (:body response) j/keyword-keys-object-mapper))

(defn- read-content-type [response]
  (get-in response [:headers "Content-Type"]))

(defn- should-refuse [response video-ids]
  (let [body (:body response)
        text (if (string? body) body (slurp body))]
    (should= 400 (:status response))
    (should= [] (db/find :recommendation))
    (doseq [video-id video-ids]
      (should-not-contain video-id text))))

(defn- befriend [account other]
  (fake/befriend! *fake* (:id account) (:id other)))

(defn- with-fake-friendly [it]
  (fake/with-fake-friendly
    (fn [fake]
      (doseq [account [gta/niko-account gta/roman-account gta/jacob-account
                       gta/karen-account gta/paper-contact-account]]
        (fake/add-account! fake account))
      (binding [*fake* fake]
        (befriend gta/niko-account gta/roman-account)
        (befriend gta/niko-account gta/jacob-account)
        (with-redefs [config/env {:friendly-url          (fake/read-url fake)
                                  :refresh-after-minutes 180}]
          (it))))))

(describe "web"
  (helperc/with-schemas full/full-schema)

  (around [it]
    (with-redefs [time/now (constantly gta/morning)]
      (with-fake-friendly it)))

  (it "answers 404 for an unknown path"
    (should= 404 (:status (request :get "/nowhere"))))

  (it "answers 405 for a known path with the wrong method"
    (should= 405 (:status (request :put "/recommendations/LibertyCity")))
    (should= 405 (:status (request :get "/recommendations/LibertyCity")))
    (should= 405 (:status (request :get "/session"))))

  (it "answers 401 when the caller is not authenticated"
    (should= 401 (:status (request :get "/recommendations")))
    (should= 401 (:status (recommend [gta/liberty-city-video] nil)))
    (should= 401 (:status (withdraw gta/liberty-city-video nil)))
    (should= 401 (:status (mark "seen" gta/liberty-city-video nil)))
    (should= 401 (:status (request :get "/friends")))
    (should= 401 (:status (request :get "/settings")))
    (should= 401 (:status (save-settings {:replacementRatio 0.5} nil)))
    (should= 401 (:status (request :delete "/session"))))

  (it "answers 401 for a secret it does not know"
    (should= 401 (:status (request :get "/recommendations"
                            :secret "unknown-secret"))))

  (it "answers 401 and ends the session when Friendly rejects its token"
    (let [auth   (fake/authorize! *fake* gta/niko-id)
          secret (session/start! auth (time/now))]
      (fake/revoke! *fake* auth)
      (should= 401 (:status (request :get "/recommendations" :secret secret)))
      (should= [] (db/find :session))))

  (it "answers 401 and ends the session when Friendly rejects a later refresh"
    (let [auth   (fake/authorize! *fake* gta/niko-id)
          secret (session/start! auth (time/now))]
      (request :get "/recommendations" :secret secret)
      (fake/revoke! *fake* auth)
      (with-redefs [time/now (constantly gta/evening)]
        (should= 401
          (:status (request :get "/recommendations" :secret secret))))
      (should= [] (db/find :session))))

  (it "answers 401 before it checks the video id"
    (should= 401 (:status (recommend ["short"] nil)))
    (should= 401 (:status (recommend [] nil)))
    (should= 401
      (:status (post-bytes "/recommendations" (.getBytes "{videoIds"))))
    (should= 401 (:status (withdraw "short" nil))))

  (it "answers 400 for a video id that is not 11 characters of [A-Za-z0-9_-]"
    (should= 400 (:status (withdraw "LibertyCityX" gta/niko-account)))
    (should= 400 (:status (withdraw "LibertyCit%21" gta/niko-account)))
    (should= 400 (:status (withdraw "aLibertyCity" gta/niko-account)))
    (should= 400 (:status (recommend ["LibertyCit."] gta/niko-account)))
    (should= 400 (:status (recommend ["LibertyCity\n"] gta/niko-account))))

  (it "answers 400 to a status it cannot read, storing nothing"
    (let [video-id gta/liberty-city-video]
      (should= 400 (:status (mark "watched" video-id gta/niko-account)))
      (should= 400 (:status (mark nil video-id gta/niko-account)))
      (should= 400 (:status (mark "seen" "LibertyCit." gta/niko-account)))
      (should= [] (db/find :video-status))))

  (it "answers 404 to a status for a video no friend recommended"
    (request :get "/recommendations" :account gta/niko-account)
    (should= 404
      (:status (mark "seen" gta/liberty-city-video gta/niko-account)))
    (should= [] (db/find :video-status)))

  (it "answers 400 to settings it cannot read, saving none of them"
    (doseq [settings [{:replacementRatio 1.5}
                      {:replacementRatio -0.1}
                      {:replacementRatio "half"}
                      {:mutedFriends gta/roman-id}
                      {:mutedFriends ["roman"]}
                      {:replacementRatio 0.5 :mutedFriends ["roman"]}
                      {:replacementRatio 0.5 :avatarSide "left"}]]
      (should= 400 (:status (save-settings settings gta/niko-account))))
    (should= [] (db/find :setting)))

  (it "explains a malformed video id in JSON, echoing only the path"
    (let [response (withdraw "short" gta/niko-account)
          body     (read-json response)]
      (should= 400 (:status response))
      (should-start-with "application/json" (read-content-type response))
      (should= {:videoId "short"} (:value body))
      (should-contain :videoId (:humanized body))))

  (it "answers 400 for a body that is not JSON"
    (should= 400 (:status (post-bytes "/session/code" (.getBytes "{email")))))

  (it "answers 400 to an empty list of video ids, storing nothing"
    (should-refuse (recommend [] gta/niko-account) []))

  (it "answers 400 to 501 video ids, storing and echoing none of them"
    (let [video-ids (generate-video-ids 501)]
      (should-refuse (recommend video-ids gta/niko-account) video-ids)))

  (it "answers 400 to a body without videoIds, storing and echoing nothing"
    (should-refuse
      (post-json "/recommendations" {:videoId gta/liberty-city-video}
        :secret (start-session gta/niko-account))
      [gta/liberty-city-video]))

  (it "answers 400 to a list with one malformed id, storing and echoing none"
    (let [video-ids [gta/liberty-city-video "LibertyCit."
                     gta/bohan-bridge-video]]
      (should-refuse (recommend video-ids gta/niko-account) video-ids)))

  (it "answers 400 to a body that is not JSON, storing and echoing nothing"
    (should-refuse
      (post-bytes "/recommendations"
        (.getBytes "{\"videoIds\": [\"LibertyCity\"")
        :secret (start-session gta/niko-account))
      [gta/liberty-city-video]))

  (it "answers 400 for an email without @ or ., too long, or not a string"
    (let [long-email (str (apply str (repeat 2028 "n"))
                       "@liberty-city.example")]
      (doseq [email ["niko.liberty-city.example" "niko@liberty-city"
                     long-email 7 nil]]
        (should= 400 (:status (request-code email)))
        (should= 400 (:status (log-in email "12345678"))))))

  (it "answers 400 for a code that is not eight digits, or dashed elsewhere"
    (doseq [code ["1234567" "123456789" "1234-567" "123-45678" "12345-678"
                  "1234--5678" "abcdefgh" "1234 5678" "12345678\n" 12345678
                  nil]]
      (should= 400 (:status (log-in (:email gta/niko-account) code)))))

  (it "answers 400 without echoing the email or code it was sent"
    (let [body (slurp (:body (log-in "niko-at-liberty-city" "12345678")))]
      (should-not-contain "12345678" body)
      (should-not-contain "niko-at-liberty-city" body)))

  (it "answers 404 for an email Friendly does not know"
    (should= 404 (:status (request-code (:email gta/dimitri-account)))))

  (it "answers 403 for a code Friendly did not mail"
    (should= 403 (:status (log-in (:email gta/niko-account) "12345678"))))

  (it "answers 502 when Friendly is unavailable"
    (let [code   (read-mailed-code gta/niko-account)
          secret (start-session gta/niko-account)]
      (fake/fail-requests! *fake* 503)
      (should= 502 (:status (request-code (:email gta/niko-account))))
      (should= 502 (:status (log-in (:email gta/niko-account) code)))
      (should= 502 (:status (request :delete "/session" :secret secret)))))

  (it "answers 502 to the listing and keeps the session when Friendly is down"
    (let [secret (start-session gta/niko-account)]
      (fake/fail-requests! *fake* 503)
      (should= 502 (:status (request :get "/recommendations" :secret secret)))
      (should= gta/niko-id (:id (session/find-auth secret)))))

  (it "answers 502 to a listing with a friend who has no nickname"
    (befriend gta/karen-account gta/paper-contact-account)
    (should= 502
      (:status (request :get "/recommendations" :account gta/karen-account))))

  (it "answers 502, stores nothing and logs out when the user is malformed"
    (let [code     (read-mailed-code gta/paper-contact-account)
          response (log-in (:email gta/paper-contact-account) code)]
      (should= 502 (:status response))
      (should= [] (db/find :session))
      (should= [] (fake/list-tokens *fake* gta/paper-contact-id))))

  (it "answers 204 to a code request"
    (should= 204 (:status (request-code (:email gta/niko-account)))))

  (it "writes the login as JSON with camelCase keys"
    (let [response (log-in (:email gta/niko-account)
                     (read-mailed-code gta/niko-account))
          body     (read-json response)]
      (should= 201 (:status response))
      (should-start-with "application/json" (read-content-type response))
      (should= gta/niko-json (:user body))
      (should= 200 (:status (request :get "/recommendations"
                              :secret (:secret body))))))

  (it "answers 204 to logging out and refuses the secret afterwards"
    (let [code   (read-mailed-code gta/niko-account)
          secret (:secret (read-json (log-in (:email gta/niko-account) code)))]
      (should= 204 (:status (request :delete "/session" :secret secret)))
      (should= 401 (:status (request :get "/recommendations"
                              :secret secret)))))

  (it "answers 204 to recommending and withdrawing"
    (should= 204
      (:status (recommend [gta/liberty-city-video] gta/roman-account)))
    (should= 204 (:status (withdraw gta/liberty-city-video gta/roman-account))))

  (it "answers 204 to 500 video ids and stores them all"
    (should= 204
      (:status (recommend (generate-video-ids 500) gta/niko-account)))
    (should= 500 (count (db/find :recommendation))))

  (it "writes the listing as JSON with camelCase keys and ISO-8601 times"
    (recommend [gta/liberty-city-video] gta/roman-account)
    (with-redefs [time/now (constantly gta/noon)]
      (recommend [gta/bohan-bridge-video] gta/jacob-account))
    (request :get "/recommendations" :account gta/niko-account)
    (should= 204
      (:status (mark "seen" gta/bohan-bridge-video gta/niko-account)))
    (let [response (request :get "/recommendations" :account gta/niko-account)]
      (should= 200 (:status response))
      (should-start-with "application/json" (read-content-type response))
      (should= {:friends         [gta/jacob-json
                                  (gta/->json gta/roman-account)]
                :recommendations [{:videoId       gta/bohan-bridge-video
                                   :friendId      gta/jacob-id
                                   :recommendedAt "2026-11-27T12:00:00.250Z"
                                   :status        "seen"}
                                  {:videoId       gta/liberty-city-video
                                   :friendId      gta/roman-id
                                   :recommendedAt "2026-11-27T04:10:00Z"
                                   :status        nil}]
                :ownVideoIds     []}
        (read-json response))))

  (it "still lists a muted friend's video, and marks it seen"
    (save-settings {:mutedFriends [gta/roman-id]} gta/niko-account)
    (recommend [gta/liberty-city-video] gta/roman-account)
    (should= [gta/roman-id]
      (->> (request :get "/recommendations" :account gta/niko-account)
           read-json
           :recommendations
           (map :friendId)))
    (should= 204
      (:status (mark "seen" gta/liberty-city-video gta/niko-account))))

  (it "writes the settings as JSON with camelCase keys, saved in part"
    (should= 204
      (:status (save-settings {:replacementRatio 1} gta/niko-account)))
    (should= 204
      (:status (save-settings {:mutedFriends [gta/roman-id]}
                 gta/niko-account)))
    (let [response (request :get "/settings" :account gta/niko-account)]
      (should= 200 (:status response))
      (should-start-with "application/json" (read-content-type response))
      (should= {:replacementRatio 1.0 :mutedFriends [gta/roman-id]}
        (read-json response))))

  (it "writes the friends who have logged in as JSON"
    (start-session gta/roman-account)
    (let [response (request :get "/friends" :account gta/niko-account)]
      (should= 200 (:status response))
      (should-start-with "application/json" (read-content-type response))
      (should= {:friends [(gta/->json gta/roman-account)]}
        (read-json response))))

  (it "shares one saved friend list between the sessions of a user"
    (let [first-secret (start-session gta/niko-account)
          other-secret (start-session gta/niko-account)]
      (request :get "/recommendations" :secret first-secret)
      (let [asked (count (fake/read-requests *fake*))]
        (should= 200
          (:status (request :get "/recommendations" :secret other-secret)))
        (should= asked (count (fake/read-requests *fake*))))))

  (it "writes avatar addresses without escaping their slashes"
    (recommend [gta/liberty-city-video] gta/roman-account)
    (should-contain (str "\"" (:avatar-url (gta/->user gta/roman-account)) "\"")
      (slurp (:body (request :get "/recommendations"
                      :account gta/niko-account))))))
