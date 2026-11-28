(ns connoisseur.friendly-spec
  (:require [connoisseur.config :as config]
            [connoisseur.friendly :as friendly]
            [connoisseur.gta :as gta]
            [connoisseur.helpers.fake-friendly :as fake]
            [speclj.core :refer [around context describe it should=]])
  (:import (clojure.lang ExceptionInfo)
           (java.net ServerSocket)))

(def ^:dynamic *fake*)

(def unavailable {:type :friendly/unavailable})
(def unauthorized {:type :friendly/unauthorized})

(defn- ->local-url [^ServerSocket socket]
  (str "http://127.0.0.1:" (.getLocalPort socket)))

(defn- find-closed-url []
  (with-open [socket (ServerSocket. 0)]
    (->local-url socket)))

(defn- with-silent-url [f]
  (with-open [socket (ServerSocket. 0)]
    (f (->local-url socket))))

(defn- with-friendly-url [url f]
  (with-redefs [config/env (assoc config/env :friendly-url url)]
    (f)))

(defn- request-code-at [url]
  (with-friendly-url url
    #(friendly/request-code! (:email gta/niko-account) "en")))

(defn- read-thrown-data [f]
  (try
    (f)
    nil
    (catch ExceptionInfo e
      (ex-data e))))

(defn- request-code [email locale]
  (friendly/request-code! email locale))

(defn- log-in [email code]
  (friendly/log-in! email code))

(defn- read-mailed-code [email]
  (request-code email "en")
  (:code (fake/read-mail *fake* email)))

(defn- read-roman-avatar-url []
  (gta/->avatar-url (fake/read-url *fake*) gta/roman-account))

(defn- find-self [account]
  (friendly/find-self (fake/authorize! *fake* (:id account))))

(defn- list-friends [account]
  (friendly/list-friends (fake/authorize! *fake* (:id account))))

(describe "friendly"
  (context "->locale"
    (it "chooses English when there is no language tag"
      (should= "en" (friendly/->locale nil)))

    (it "chooses Russian for the Russian language tag"
      (should= "ru" (friendly/->locale "ru")))

    (it "keeps only the language before the dash"
      (should= "ru" (friendly/->locale "ru-RU"))
      (should= "en" (friendly/->locale "en-US")))

    (it "chooses English for every other language"
      (should= "en" (friendly/->locale "de"))
      (should= "en" (friendly/->locale "rus")))

    (it "reads the first language of an Accept-Language list"
      (should= "ru" (friendly/->locale "ru,en;q=0.9"))
      (should= "ru" (friendly/->locale "ru-RU,ru;q=0.9,en;q=0.8"))
      (should= "en" (friendly/->locale "en-US,ru;q=0.9"))))

  (context "with a fake Friendly"
    (around [it]
      (fake/with-fake-friendly
        (fn [fake]
          (binding [*fake* fake]
            (fake/add-account! fake gta/niko-account)
            (fake/add-account! fake gta/roman-account)
            (fake/add-account! fake gta/jacob-account)
            (fake/add-account! fake gta/paper-contact-account)
            (with-friendly-url (fake/read-url fake) it)))))

    (context "request-code!"
      (it "throws unavailable when Friendly is unreachable"
        (should= unavailable
          (read-thrown-data #(request-code-at (find-closed-url)))))

      (it "throws unavailable when Friendly does not answer in time"
        (with-redefs [friendly/timeout-ms 50]
          (with-silent-url
            (fn [url]
              (should= unavailable
                (read-thrown-data #(request-code-at url)))))))

      (it "throws unavailable with the status Friendly answers unexpectedly"
        (fake/fail-requests! *fake* 503)
        (should= (assoc unavailable :status 503)
          (read-thrown-data #(request-code (:email gta/niko-account) "en"))))

      (it "returns false for an address Friendly does not know"
        (should= false (request-code (:email gta/dimitri-account) "en"))
        (should= nil (fake/read-mail *fake* (:email gta/dimitri-account))))

      (it "has Friendly mail a code in the locale asked for"
        (should= true (request-code (:email gta/niko-account) "ru"))
        (should= "ru"
          (:locale (fake/read-mail *fake* (:email gta/niko-account))))))

    (context "log-in!"
      (it "throws unavailable with the status Friendly answers unexpectedly"
        (fake/fail-requests! *fake* 503)
        (should= (assoc unavailable :status 503)
          (read-thrown-data #(log-in (:email gta/niko-account) "12345678"))))

      (it "throws unavailable when Friendly answers a body that is not JSON"
        (fake/answer-with! *fake* :post "/auth/login"
          {:status 200 :body "not JSON"})
        (should= unavailable
          (read-thrown-data #(log-in (:email gta/niko-account) "12345678"))))

      (it "throws unavailable when Friendly answers an auth without a token"
        (fake/answer-with! *fake* :post "/auth/login"
          {:status 200 :body "{\"id\": 1}"})
        (should= unavailable
          (read-thrown-data #(log-in (:email gta/niko-account) "12345678"))))

      (it "returns nil for a code Friendly could never send, asking nothing"
        (should= nil (log-in (:email gta/niko-account) "1234567"))
        (should= nil (log-in (:email gta/niko-account) "01234567"))
        (should= nil (log-in (:email gta/niko-account) "123456789"))
        (should= nil (log-in (:email gta/niko-account) "12e45678"))
        (should= [] (fake/read-requests *fake*)))

      (it "returns nil when Friendly mailed no code to the address"
        (should= nil (log-in (:email gta/niko-account) "12345678")))

      (it "returns a working authorization for the code Friendly mailed"
        (let [authorization (log-in (:email gta/niko-account)
                              (read-mailed-code (:email gta/niko-account)))]
          (should= [:id :token] (sort (keys authorization)))
          (should= 1 (:id authorization))
          (should= 1 (:id (friendly/find-self authorization))))))

    (context "find-self"
      (it "throws unavailable with the status Friendly answers unexpectedly"
        (fake/fail-requests! *fake* 503)
        (should= (assoc unavailable :status 503)
          (read-thrown-data #(find-self gta/niko-account))))

      (it "throws unavailable when Friendly answers a user without a nickname"
        (should= unavailable
          (read-thrown-data #(find-self gta/paper-contact-account))))

      (it "throws unauthorized for a token Friendly rejects"
        (let [authorization (fake/authorize! *fake* (:id gta/niko-account))]
          (fake/revoke! *fake* authorization)
          (should= unauthorized
            (read-thrown-data
              #(friendly/find-self authorization)))))

      (it "finds the user an authorization belongs to"
        (should= gta/niko-user (find-self gta/niko-account)))

      (it "addresses the user's avatar on Friendly"
        (should= (read-roman-avatar-url)
          (:avatar-url (find-self gta/roman-account)))))

    (context "list-friends"
      (it "throws unavailable with the status Friendly answers unexpectedly"
        (fake/fail-requests! *fake* 503)
        (should= (assoc unavailable :status 503)
          (read-thrown-data #(list-friends gta/niko-account))))

      (it "throws unavailable when Friendly answers a friend without a nickname"
        (fake/befriend! *fake*
          (:id gta/niko-account) (:id gta/paper-contact-account))
        (should= unavailable
          (read-thrown-data #(list-friends gta/niko-account))))

      (it "throws unauthorized for a token Friendly rejects"
        (let [authorization (fake/authorize! *fake* (:id gta/niko-account))]
          (fake/revoke! *fake* authorization)
          (should= unauthorized
            (read-thrown-data
              #(friendly/list-friends authorization)))))

      (it "lists no friends for a user who has none"
        (should= [] (list-friends gta/jacob-account)))

      (it "lists each friend with an id, a nickname and an avatar address"
        (fake/befriend! *fake* (:id gta/niko-account) (:id gta/roman-account))
        (fake/befriend! *fake* (:id gta/niko-account) (:id gta/jacob-account))
        (should= [(assoc gta/roman-user :avatar-url (read-roman-avatar-url))
                  gta/jacob-user]
          (list-friends gta/niko-account))
        (should= [1] (map :id (list-friends gta/roman-account)))))

    (context "log-out!"
      (it "throws unavailable with the status Friendly answers unexpectedly"
        (fake/fail-requests! *fake* 503)
        (should= (assoc unavailable :status 503)
          (read-thrown-data
            #(friendly/log-out!
               (fake/authorize! *fake* (:id gta/niko-account))))))

      (it "makes Friendly reject the token"
        (let [authorization (fake/authorize! *fake* (:id gta/niko-account))]
          (should= nil (friendly/log-out! authorization))
          (should= unauthorized
            (read-thrown-data #(friendly/find-self authorization))))))))
