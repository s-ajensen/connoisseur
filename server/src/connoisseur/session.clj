(ns connoisseur.session
  (:require [c3kit.apron.time :as time]
            [c3kit.bucket.api :as db]
            [clojure.string :as str]
            [connoisseur.friendly :as friendly]
            [connoisseur.response :as response]
            [connoisseur.secret :as secret]
            [connoisseur.user :as user])
  (:import (clojure.lang ExceptionInfo)))

(def Email
  [:and [:string {:max 2048}] [:re #"@"] [:re #"\."]])

(def Code
  [:re #"^\d{4}-?\d{4}\z"])

(def CodeRequest
  [:map [:email Email]])

(def Login
  [:map [:email Email] [:code Code]])

(def Session
  [:map [:secret :string] [:user friendly/User]])

(defn- find-session [secret]
  (db/entity :session (secret/derive-lookup-id secret)))

(defn start! [{:keys [id token]} started-at]
  (let [secret (secret/generate)]
    (db/tx {:kind            :session
            :id              (secret/derive-lookup-id secret)
            :user-id         id
            :encrypted-token (secret/encrypt-token secret id token)
            :started-at      started-at})
    secret))

(defn- try-start! [auth]
  (try
    (let [profile (friendly/find-self auth)]
      (user/save! profile)
      {:secret (start! auth (time/now)) :user profile})
    (catch Exception e
      (friendly/log-out! auth)
      (throw e))))

(defn find-auth [secret]
  (when-let [{:keys [user-id encrypted-token]} (find-session secret)]
    (when-let [token (secret/decrypt-token secret user-id encrypted-token)]
      {:id user-id :token token})))

(defn end! [secret]
  (when-let [session (find-session secret)]
    (db/delete session)))

(defn- read-bearer-secret [request]
  (some->> (get-in request [:headers "authorization"])
    (re-matches #"Bearer (\S+)")
    second))

(defn wrap-authenticate [handler]
  (fn [request]
    (if-let [auth (some-> (read-bearer-secret request) find-auth)]
      (handler (assoc request :user auth))
      (response/unauthorized))))

(defn wrap-unauthorized [handler]
  (fn [request]
    (try
      (handler request)
      (catch ExceptionInfo e
        (if (= :friendly/unauthorized (:type (ex-data e)))
          (do
            (end! (read-bearer-secret request))
            (response/unauthorized))
          (throw e))))))

(defn- read-body [request]
  (get-in request [:parameters :body]))

(defn web-request-code [request]
  (let [language (get-in request [:headers "accept-language"])
        email    (:email (read-body request))]
    (if (friendly/request-code! email (friendly/->locale language))
      (response/no-content)
      (response/not-found))))

(defn web-start [request]
  (let [{:keys [email code]} (read-body request)]
    (if-let [auth (friendly/log-in! email (str/replace code "-" ""))]
      (response/created (try-start! auth))
      (response/forbidden))))

(defn web-end [request]
  (friendly/log-out! (:user request))
  (end! (read-bearer-secret request))
  (response/no-content))
