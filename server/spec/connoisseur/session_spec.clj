(ns connoisseur.session-spec
  (:require [c3kit.bucket.api :as db]
            [c3kit.bucket.spec-helperc :as helperc]
            [connoisseur.config :as config]
            [connoisseur.friendly :as friendly]
            [connoisseur.gta :as gta]
            [connoisseur.helpers.fake-friendly :as fake]
            [connoisseur.schema.full :as full]
            [connoisseur.session :as session]
            [connoisseur.user :as user]
            [speclj.core :refer [around context describe it
                                 should-not-contain should=]])
  (:import (clojure.lang ExceptionInfo)))

(def ^:dynamic *fake*)

(def unavailable {:type :friendly/unavailable})
(def unauthorized {:type :friendly/unauthorized})

(defn- build-request [authorization]
  {:headers (cond-> {} authorization (assoc "authorization" authorization))})

(defn- ->bearer [secret]
  (str "Bearer " secret))

(defn- respond-with-user [request]
  {:status 200 :body (:user request)})

(defn- call-wrapped [authorization]
  ((session/wrap-authenticate respond-with-user)
   (build-request authorization)))

(defn- read-thrown-data [f]
  (try
    (f)
    nil
    (catch ExceptionInfo e
      (ex-data e))))

(defn- with-fake-friendly [it]
  (fake/with-fake-friendly
    (fn [fake]
      (binding [*fake* fake]
        (fake/add-account! fake gta/niko-account)
        (fake/add-account! fake gta/roman-account)
        (fake/add-account! fake gta/paper-contact-account)
        (with-redefs [config/env {:friendly-url (fake/read-url fake)}]
          (it))))))

(defn- request-code [email & {:keys [language]}]
  (session/web-request-code
    {:headers    (cond-> {} language (assoc "accept-language" language))
     :parameters {:body {:email email}}}))

(defn- read-mail [account]
  (fake/read-mail *fake* (:email account)))

(defn- read-mailed-code [account]
  (request-code (:email account))
  (:code (read-mail account)))

(defn- dash [code]
  (str (subs code 0 4) "-" (subs code 4)))

(defn- start [account code]
  (session/web-start
    {:parameters {:body {:email (:email account) :code code}}}))

(defn- log-in [account]
  (get-in (start account (read-mailed-code account)) [:body :secret]))

(defn- end [secret]
  ((session/wrap-authenticate session/web-end)
   (build-request (->bearer secret))))

(defn- respond-with-self [request]
  {:status 200 :body (friendly/find-self (:user request))})

(defn- call-unauthorized-wrapped [secret]
  ((session/wrap-authenticate (session/wrap-unauthorized respond-with-self))
   (build-request (->bearer secret))))

(describe "session"
  (helperc/with-schemas full/full-schema)

  (context "storage"
    (it "finds no auth for a secret it never issued"
      (should= nil (session/find-auth "unknown-secret")))

    (it "ends nothing when there is no session"
      (should= nil (session/end! "unknown-secret")))

    (it "finds no auth once the session ends"
      (let [secret (session/start! gta/niko-auth gta/morning)]
        (session/end! secret)
        (should= nil (session/find-auth secret))))

    (it "finds the auth a session started with"
      (should= gta/niko-auth
        (session/find-auth (session/start! gta/niko-auth gta/morning))))

    (it "keeps every session of one user"
      (let [first-secret (session/start! gta/niko-auth gta/morning)
            other-auth   (assoc gta/niko-auth :token "niko-second-token")
            other-secret (session/start! other-auth gta/morning)]
        (should= gta/niko-auth (session/find-auth first-secret))
        (should= other-auth (session/find-auth other-secret))))

    (it "stores the user id and start time, but not the secret or token"
      (let [secret (session/start! gta/niko-auth gta/morning)
            stored (db/ffind :session)]
        (should= [gta/niko-id gta/morning]
          ((juxt :user-id :started-at) stored))
        (should-not-contain secret (pr-str stored))
        (should-not-contain (:token gta/niko-auth) (pr-str stored)))))

  (context "wrap-authenticate"
    (it "refuses a request with no Authorization header"
      (should= {:status 401} (call-wrapped nil)))

    (it "refuses a request with another scheme"
      (let [secret (session/start! gta/niko-auth gta/morning)]
        (should= {:status 401} (call-wrapped (str "Basic " secret)))))

    (it "refuses a secret it does not know"
      (should= {:status 401} (call-wrapped (->bearer "unknown-secret"))))

    (it "refuses a session stored under another user id"
      (let [secret (session/start! gta/niko-auth gta/morning)]
        (db/tx (assoc (db/ffind :session) :user-id gta/roman-id))
        (should= {:status 401} (call-wrapped (->bearer secret)))))

    (it "hands the caller's auth to the handler"
      (let [secret (session/start! gta/niko-auth gta/morning)]
        (should= {:status 200 :body gta/niko-auth}
          (call-wrapped (->bearer secret))))))

  (context "wrap-unauthorized"
    (around [it]
      (with-fake-friendly it))

    (it "lets another failure through and keeps the session"
      (let [secret (log-in gta/niko-account)]
        (fake/fail-requests! *fake* 503)
        (should= (assoc unavailable :status 503)
          (read-thrown-data #(call-unauthorized-wrapped secret)))
        (should= gta/niko-id (:id (session/find-auth secret)))))

    (it "answers 401 and ends the session when Friendly rejects its token"
      (let [secret (log-in gta/niko-account)]
        (fake/revoke! *fake* (session/find-auth secret))
        (should= {:status 401} (call-unauthorized-wrapped secret))
        (should= [] (db/find :session))))

    (it "answers what the handler answers when Friendly accepts the token"
      (should= {:status 200 :body gta/niko-user}
        (call-unauthorized-wrapped (log-in gta/niko-account)))))

  (context "handlers"
    (around [it]
      (with-fake-friendly it))

    (context "web-request-code"
      (it "answers 404 for an address Friendly does not know"
        (should= {:status 404} (request-code (:email gta/dimitri-account))))

      (it "has Friendly mail a code in English when no language is asked"
        (should= {:status 204} (request-code (:email gta/niko-account)))
        (should= "en" (:locale (read-mail gta/niko-account))))

      (it "has Friendly mail the code in the first language the request asks"
        (request-code (:email gta/niko-account)
          :language "ru-RU,ru;q=0.9,en;q=0.8")
        (should= "ru" (:locale (read-mail gta/niko-account)))
        (request-code (:email gta/niko-account) :language "de;q=0.9, ru")
        (should= "en" (:locale (read-mail gta/niko-account)))))

    (context "web-start"
      (it "throws unavailable and starts nothing when Friendly is unavailable"
        (let [code (read-mailed-code gta/niko-account)]
          (fake/fail-requests! *fake* 503)
          (should= (assoc unavailable :status 503)
            (read-thrown-data #(start gta/niko-account code)))
          (should= [] (db/find :session))))

      (it "throws unavailable, starts nothing and logs out a malformed user"
        (let [code (read-mailed-code gta/paper-contact-account)]
          (should= unavailable
            (read-thrown-data #(start gta/paper-contact-account code)))
          (should= [] (db/find :session))
          (should= []
            (fake/list-tokens *fake* gta/paper-contact-id))))

      (it "answers 403 for a code Friendly did not mail"
        (should= {:status 403} (start gta/niko-account "12345678"))
        (should= [] (db/find :session)))

      (it "starts a session for the mailed code, answering secret and user"
        (let [code                  (read-mailed-code gta/roman-account)
              {:keys [status body]} (start gta/roman-account code)]
          (should= 201 status)
          (should= (gta/->user gta/roman-account) (:user body))
          (should= gta/roman-id
            (:id (session/find-auth (:secret body))))))

      (it "saves the user's nickname and avatar address at login"
        (log-in gta/roman-account)
        (should= [(gta/->user gta/roman-account)]
          (user/find-profiles [gta/roman-id])))

      (it "keeps the saved friend ids and refresh time at the next login"
        (log-in gta/roman-account)
        (user/save! {:id           gta/roman-id
                     :friend-ids   #{gta/niko-id}
                     :refreshed-at gta/morning})
        (log-in gta/roman-account)
        (should= [#{gta/niko-id} gta/morning]
          ((juxt :friend-ids :refreshed-at) (user/by-id gta/roman-id))))

      (it "accepts the mailed code with a dash after its fourth digit"
        (let [code (dash (read-mailed-code gta/niko-account))]
          (should= 201 (:status (start gta/niko-account code)))))

      (it "keeps the first session when the user logs in again"
        (let [first-secret (log-in gta/niko-account)
              other-secret (log-in gta/niko-account)]
          (should= gta/niko-id (:id (session/find-auth first-secret)))
          (should= gta/niko-id
            (:id (session/find-auth other-secret))))))

    (context "web-end"
      (it "throws unavailable and keeps the session when Friendly is down"
        (let [secret (log-in gta/niko-account)]
          (fake/fail-requests! *fake* 503)
          (should= (assoc unavailable :status 503)
            (read-thrown-data #(end secret)))
          (should= gta/niko-id (:id (session/find-auth secret)))))

      (it "logs the token out of Friendly and ends the session"
        (let [secret (log-in gta/niko-account)
              auth   (session/find-auth secret)]
          (should= {:status 204} (end secret))
          (should= unauthorized
            (read-thrown-data #(friendly/find-self auth)))
          (should= {:status 401} (call-wrapped (->bearer secret))))))))
