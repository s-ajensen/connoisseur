(ns connoisseur.friendly-spec
  (:require [connoisseur.friendly :as friendly]
            [connoisseur.helpers.fake-friendly :as fake]
            [speclj.core :refer [around context describe it should=]])
  (:import (clojure.lang ExceptionInfo)
           (java.net ServerSocket)))

(def ^:dynamic *fake*)

(def niko {:email    "niko@liberty-city.example"
           :id       1
           :nickname "Niko Bellic"})

(def roman {:email    "roman@liberty-city.example"
            :id       2184
            :nickname "Roman Bellic"
            :avatar   {:id 724 :access-hash "roman-avatar-hash"}})

(def jacob {:email    "jacob@liberty-city.example"
            :id       17
            :nickname "Little Jacob"})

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

(defn- read-thrown-data [f]
  (try
    (f)
    nil
    (catch ExceptionInfo e
      (ex-data e))))

(defn- request-code [email locale]
  (friendly/request-code! (fake/read-url *fake*) email locale))

(defn- log-in [email code]
  (friendly/log-in! (fake/read-url *fake*) email code))

(defn- read-mailed-code [email]
  (request-code email "en")
  (:code (fake/read-mail *fake* email)))

(defn- read-roman-avatar-url []
  (str (fake/read-url *fake*) "/files/download/724/roman-avatar-hash"))

(defn- find-self [account]
  (friendly/find-self (fake/read-url *fake*)
    (fake/authorize! *fake* (:id account))))

(defn- list-friends [account]
  (friendly/list-friends (fake/read-url *fake*)
    (fake/authorize! *fake* (:id account))))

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
      (should= "en" (friendly/->locale "rus"))))

  (context "with a fake Friendly"
    (around [it]
      (fake/with-fake-friendly
        (fn [fake]
          (binding [*fake* fake]
            (fake/add-account! fake niko)
            (fake/add-account! fake roman)
            (fake/add-account! fake jacob)
            (it)))))

    (context "request-code!"
      (it "throws unavailable when Friendly is unreachable"
        (should= unavailable
          (read-thrown-data
            #(friendly/request-code! (find-closed-url) (:email niko) "en"))))

      (it "throws unavailable when Friendly does not answer in time"
        (with-redefs [friendly/timeout-ms 50]
          (with-silent-url
            (fn [url]
              (should= unavailable
                (read-thrown-data
                  #(friendly/request-code! url (:email niko) "en")))))))

      (it "throws unavailable with the status Friendly answers unexpectedly"
        (fake/fail-requests! *fake* 503)
        (should= (assoc unavailable :status 503)
          (read-thrown-data #(request-code (:email niko) "en"))))

      (it "returns false for an address Friendly does not know"
        (should= false (request-code "dimitri@liberty-city.example" "en"))
        (should= nil (fake/read-mail *fake* "dimitri@liberty-city.example")))

      (it "has Friendly mail a code in the locale asked for"
        (should= true (request-code (:email niko) "ru"))
        (should= "ru" (:locale (fake/read-mail *fake* (:email niko))))))

    (context "log-in!"
      (it "throws unavailable with the status Friendly answers unexpectedly"
        (fake/fail-requests! *fake* 503)
        (should= (assoc unavailable :status 503)
          (read-thrown-data #(log-in (:email niko) "12345678"))))

      (it "returns nil for a code Friendly could never send, asking nothing"
        (should= nil (log-in (:email niko) "1234567"))
        (should= nil (log-in (:email niko) "01234567"))
        (should= nil (log-in (:email niko) "123456789"))
        (should= nil (log-in (:email niko) "12e45678"))
        (should= [] (fake/read-requests *fake*)))

      (it "returns nil when Friendly mailed no code to the address"
        (should= nil (log-in (:email niko) "12345678")))

      (it "returns a working authorization for the code Friendly mailed"
        (let [authorization (log-in (:email niko)
                              (read-mailed-code (:email niko)))]
          (should= [:id :token] (sort (keys authorization)))
          (should= 1 (:id authorization))
          (should= 1 (:id (friendly/find-self (fake/read-url *fake*)
                            authorization))))))

    (context "find-self"
      (it "throws unavailable with the status Friendly answers unexpectedly"
        (fake/fail-requests! *fake* 503)
        (should= (assoc unavailable :status 503)
          (read-thrown-data #(find-self niko))))

      (it "throws unauthorized for a token Friendly rejects"
        (let [authorization (fake/authorize! *fake* (:id niko))]
          (fake/revoke! *fake* authorization)
          (should= unauthorized
            (read-thrown-data
              #(friendly/find-self (fake/read-url *fake*) authorization)))))

      (it "finds the user an authorization belongs to"
        (should= {:id 1 :nickname "Niko Bellic" :avatar-url nil}
          (find-self niko)))

      (it "addresses the user's avatar on Friendly"
        (should= (read-roman-avatar-url) (:avatar-url (find-self roman)))))

    (context "list-friends"
      (it "throws unavailable with the status Friendly answers unexpectedly"
        (fake/fail-requests! *fake* 503)
        (should= (assoc unavailable :status 503)
          (read-thrown-data #(list-friends niko))))

      (it "throws unauthorized for a token Friendly rejects"
        (let [authorization (fake/authorize! *fake* (:id niko))]
          (fake/revoke! *fake* authorization)
          (should= unauthorized
            (read-thrown-data
              #(friendly/list-friends (fake/read-url *fake*)
                 authorization)))))

      (it "lists no friends for a user who has none"
        (should= [] (list-friends jacob)))

      (it "lists each friend with an id, a nickname and an avatar address"
        (fake/befriend! *fake* (:id niko) (:id roman))
        (fake/befriend! *fake* (:id niko) (:id jacob))
        (should= [{:id         2184
                   :nickname   "Roman Bellic"
                   :avatar-url (read-roman-avatar-url)}
                  {:id 17 :nickname "Little Jacob" :avatar-url nil}]
          (list-friends niko))
        (should= [1] (map :id (list-friends roman)))))

    (context "log-out!"
      (it "throws unavailable with the status Friendly answers unexpectedly"
        (fake/fail-requests! *fake* 503)
        (should= (assoc unavailable :status 503)
          (read-thrown-data
            #(friendly/log-out! (fake/read-url *fake*)
               (fake/authorize! *fake* (:id niko))))))

      (it "makes Friendly reject the token"
        (let [url           (fake/read-url *fake*)
              authorization (fake/authorize! *fake* (:id niko))]
          (should= nil (friendly/log-out! url authorization))
          (should= unauthorized
            (read-thrown-data #(friendly/find-self url authorization))))))))
