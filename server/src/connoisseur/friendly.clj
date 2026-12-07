(ns connoisseur.friendly
  (:require [connoisseur.config :as config]
            [jsonista.core :as json]
            [malli.core :as m]
            [org.httpkit.client :as http]))

(def timeout-ms 10000)

(def Auth
  [:map
   [:id :int]
   [:token :string]])

(def User
  [:map
   [:id :int]
   [:nickname :string]
   [:avatar-url [:maybe :string]]])

(defn- throw-unavailable [status]
  (throw (ex-info "Friendly is unavailable"
           (cond-> {:type :friendly/unavailable}
             status (assoc :status status)))))

(defn- send-request! [request]
  (let [response @(http/request (assoc request :timeout timeout-ms :as :text))]
    (when (:error response)
      (throw-unavailable nil))
    response))

(defn- ->url [path]
  (str (:friendly-url config/env) path))

(defn- post-json! [path headers body]
  (send-request!
    {:method  :post
     :url     (->url path)
     :headers (assoc headers "Content-Type" "application/json")
     :body    (json/write-value-as-string body)}))

(defn- read-json [response]
  (try
    (json/read-value (:body response) json/keyword-keys-object-mapper)
    (catch Exception _
      (throw-unavailable nil))))

(defn- check-shape [shape value]
  (if (m/validate shape value)
    value
    (throw-unavailable nil)))

(defn- ->auth-headers [{:keys [id token]}]
  {"X-User-Id" (str id) "X-Token" token})

(defn- get-json! [path auth]
  (let [response (send-request!
                   {:method  :get
                    :url     (->url path)
                    :headers (->auth-headers auth)})]
    (case (:status response)
      200 (read-json response)
      401 (throw (ex-info "Friendly rejected the token"
                   {:type :friendly/unauthorized}))
      (throw-unavailable (:status response)))))

(defn- ->user [{:keys [id nickname avatar]}]
  (let [{file-id :id access-hash :accessHash} avatar]
    {:id         id
     :nickname   nickname
     :avatar-url (when avatar
                   (->url (str "/files/download/" file-id "/" access-hash)))}))

(defn ->locale [lang-tag]
  (if (= "ru" (re-find #"^[a-z]+" (str lang-tag))) "ru" "en"))

(def ^:private permission "read")

(defn request-code! [email locale]
  (let [{:keys [status]} (post-json! "/auth/email" {"X-Locale" locale}
                           {:email email :permission permission})]
    (case status
      200 true
      401 false
      (throw-unavailable status))))

(defn valid? [code]
  (re-matches #"[1-9]\d{7}" code))

(defn log-in! [email code]
  (when (valid? code)
    (let [response (post-json! "/auth/login" {}
                     {:email      email
                      :code       (parse-long code)
                      :permission permission})
          identity (-> (read-json response) (select-keys [:id :token]) delay)]
      (case (:status response)
        200 (check-shape Auth @identity)
        403 nil
        (throw-unavailable (:status response))))))

(defn find-self [auth]
  (->> (get-json! "/users/details2" auth)
       :user
       ->user
       (check-shape User)))

(defn list-friends [auth]
  (->> (get-json! "/network/details" auth)
       :friends
       (mapv ->user)
       (check-shape [:sequential User])))

(defn log-out! [auth]
  (let [{:keys [status]} (send-request!
                           {:method  :post
                            :url     (->url "/auth/logout")
                            :headers (->auth-headers auth)})]
    (when-not (= 200 status)
      (throw-unavailable status))))
