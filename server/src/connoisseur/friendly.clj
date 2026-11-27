(ns connoisseur.friendly
  (:require [clojure.string :as str]
            [jsonista.core :as json]
            [org.httpkit.client :as http]))

(def timeout-ms 10000)

(defn- read-language [language-tag]
  (first (str/split (str language-tag) #"-")))

(defn- throw-unavailable [status]
  (throw (ex-info "Friendly is unavailable"
           (cond-> {:type :friendly/unavailable}
             status (assoc :status status)))))

(defn- throw-unauthorized []
  (throw (ex-info "Friendly rejected the token"
           {:type :friendly/unauthorized})))

(defn- send-request! [request]
  (let [response @(http/request (assoc request :timeout timeout-ms :as :text))]
    (when (:error response)
      (throw-unavailable nil))
    response))

(defn- post-json! [url path headers body]
  (send-request!
    {:method  :post
     :url     (str url path)
     :headers (assoc headers "Content-Type" "application/json")
     :body    (json/write-value-as-string body)}))

(defn- read-json [response]
  (json/read-value (:body response) json/keyword-keys-object-mapper))

(defn- ->auth-headers [{:keys [id token]}]
  {"X-User-Id" (str id) "X-Token" token})

(defn- get-json! [url path auth]
  (let [response (send-request!
                   {:method  :get
                    :url     (str url path)
                    :headers (->auth-headers auth)})]
    (case (:status response)
      200 (read-json response)
      401 (throw-unauthorized)
      (throw-unavailable (:status response)))))

(defn- possible-code? [code]
  (re-matches #"[1-9]\d{7}" code))

(defn- send-code! [url email code]
  (let [response (post-json! url "/auth/login" {}
                   {:email email :code (parse-long code)})]
    (case (:status response)
      200 (select-keys (read-json response) [:id :token])
      403 nil
      (throw-unavailable (:status response)))))

(defn- ->avatar-url [url {:keys [id accessHash]}]
  (str url "/files/download/" id "/" accessHash))

(defn- ->user [url {:keys [id nickname avatar]}]
  {:id         id
   :nickname   nickname
   :avatar-url (some->> avatar (->avatar-url url))})

(defn ->locale [lang-tag]
  (if (= "ru" (read-language lang-tag)) "ru" "en"))

(defn request-code! [url email locale]
  (let [{:keys [status]} (post-json! url "/auth/email"
                           {"X-Locale" locale} {:email email})]
    (case status
      200 true
      401 false
      (throw-unavailable status))))

(defn log-in! [url email code]
  (when (possible-code? code)
    (send-code! url email code)))

(defn find-self [url auth]
  (->user url (:user (get-json! url "/users/details2" auth))))

(defn list-friends [url auth]
  (mapv #(->user url %)
    (:friends (get-json! url "/network/details" auth))))

(defn log-out! [url auth]
  (let [{:keys [status]} (send-request!
                           {:method  :post
                            :url     (str url "/auth/logout")
                            :headers (->auth-headers auth)})]
    (when-not (= 200 status)
      (throw-unavailable status))))
