(ns connoisseur.helpers.fake-friendly
  (:require [clojure.string :as str]
            [jsonista.core :as json]
            [org.httpkit.server :as http]))

(def ^:private max-email-length 2048)
(def ^:private min-code 10000000)
(def ^:private max-code 99999999)
(def ^:private token-length 256)
(def ^:private token-alphabet
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-")

(defn- read-json [request]
  (try
    (json/read-value (:body request))
    (catch Exception _
      nil)))

(defn- read-fields [request fields]
  (let [body (read-json request)
        body (when (map? body) (merge {"permission" "write"} body))]
    (when (= (set fields) (set (keys body)))
      body)))

(defn- valid-email? [email]
  (and (string? email)
    (str/includes? email "@")
    (str/includes? email ".")
    (<= (count email) max-email-length)))

(defn- valid-locale? [locale]
  (contains? #{"en" "ru"} locale))

(defn- valid-permission? [permission]
  (contains? #{"read" "write"} permission))

(defn- generate-code []
  (str (+ min-code (rand-int (- (inc max-code) min-code)))))

(defn- mail-code! [state email mail]
  (if (get-in @state [:accounts email])
    (do
      (swap! state assoc-in [:mail email] (assoc mail :code (generate-code)))
      {:status 200})
    {:status 401}))

(defn- answer-email [state request]
  (let [locale                     (get-in request [:headers "x-locale"])
        {:strs [email permission]} (read-fields request
                                     ["email" "permission"])]
    (if (and (valid-locale? locale)
          (valid-email? email)
          (valid-permission? permission))
      (mail-code! state email {:locale locale :permission permission})
      {:status 400})))

(defn- ->user-access-hash [id]
  (str "user-access-hash-" id))

(defn- generate-token []
  (apply str (repeatedly token-length #(rand-nth token-alphabet))))

(defn- issue-token! [state id]
  (let [token (generate-token)]
    (swap! state assoc-in [:tokens token] id)
    token))

(defn- valid-code? [code]
  (and (int? code) (<= min-code code max-code)))

(defn- accept-code! [state email code permission]
  (if (= {:code (str code) :permission permission}
         (select-keys (get-in @state [:mail email]) [:code :permission]))
    (let [id (get-in @state [:accounts email :id])]
      {:status 200
       :body   (json/write-value-as-string
                 {:token      (issue-token! state id)
                  :id         id
                  :accessHash (->user-access-hash id)})})
    {:status 403}))

(defn- answer-login [state request]
  (let [{:strs [email code permission]} (read-fields request
                                          ["email" "code" "permission"])]
    (if (and (valid-email? email)
          (valid-code? code)
          (valid-permission? permission))
      (accept-code! state email code permission)
      {:status 400})))

(defn- find-account [state id]
  (some #(when (= id (:id %)) %) (vals (:accounts @state))))

(defn- ->file-json [{:keys [id access-hash]}]
  {:id id :accessHash access-hash})

(defn- ->user-json [{:keys [id email nickname avatar]}]
  {:id          id
   :accessHash  (->user-access-hash id)
   :nickname    nickname
   :email       email
   :description ""
   :interests   []
   :avatar      (some-> avatar ->file-json)
   :socialLink  nil
   :friendship  "none"})

(defn- read-authorization [request]
  {:id    (some-> (get-in request [:headers "x-user-id"]) parse-long)
   :token (get-in request [:headers "x-token"])})

(defn- authorized? [state {:keys [id token]}]
  (= id (get-in @state [:tokens token])))

(defn- answer-authorized [state request respond]
  (let [{:keys [id token] :as authorization} (read-authorization request)]
    (cond
      (not (and id token))              {:status 400}
      (authorized? state authorization) (respond id)
      :else                             {:status 401})))

(defn- ->json-response [body]
  {:status 200 :body (json/write-value-as-string body)})

(defn- answer-self [state request]
  (answer-authorized state request
    (fn [id]
      (->json-response {:user          (->user-json (find-account state id))
                        :commonFriends nil}))))

(defn- find-friend-ids [state id]
  (keep (fn [[one other]]
          (cond
            (= id one)   other
            (= id other) one))
    (:friendships @state)))

(defn- ->friend-json [state id]
  (assoc (->user-json (find-account state id)) :friendship "friends"))

(defn- answer-network [state request]
  (answer-authorized state request
    (fn [id]
      (->json-response {:friends (map #(->friend-json state %)
                                   (find-friend-ids state id))}))))

(defn- revoke-token! [state token]
  (swap! state update :tokens dissoc token))

(defn- answer-logout [state request]
  (let [{:keys [id token]} (read-authorization request)]
    (if (and id token)
      (do
        (revoke-token! state token)
        (->json-response {}))
      {:status 400})))

(defn- route [state request]
  (case [(:request-method request) (:uri request)]
    [:post "/auth/email"] (answer-email state request)
    [:post "/auth/login"] (answer-login state request)
    [:post "/auth/logout"] (answer-logout state request)
    [:get "/users/details2"] (answer-self state request)
    [:get "/network/details"] (answer-network state request)
    {:status 404}))

(defn- record-request [request]
  (-> (select-keys request [:request-method :uri :headers :body])
      (update :body #(some-> % slurp))))

(defn- find-answer [state request]
  (get-in @state [:answers [(:request-method request) (:uri request)]]))

(defn- answer [state request]
  (let [request (record-request request)]
    (swap! state update :requests conj request)
    (if-let [status (:failure @state)]
      {:status status}
      (or (find-answer state request) (route state request)))))

(defn- start-server [state]
  (http/run-server (partial answer state)
    {:ip                   "127.0.0.1"
     :port                 0
     :legacy-return-value? false}))

(defn read-url [fake]
  (str "http://127.0.0.1:" (http/server-port (:server fake))))

(defn add-account! [fake account]
  (swap! (:state fake) assoc-in [:accounts (:email account)] account))

(defn read-mail [fake email]
  (get-in @(:state fake) [:mail email]))

(defn befriend! [fake id other-id]
  (swap! (:state fake) update :friendships conj [id other-id]))

(defn unfriend! [fake id other-id]
  (swap! (:state fake) update :friendships
    (fn [friendships]
      (filterv (complement #{[id other-id] [other-id id]}) friendships))))

(defn authorize! [fake id]
  {:id id :token (issue-token! (:state fake) id)})

(defn revoke! [fake authorization]
  (revoke-token! (:state fake) (:token authorization)))

(defn list-tokens [fake id]
  (keep (fn [[token owner]] (when (= id owner) token))
    (:tokens @(:state fake))))

(defn read-requests [fake]
  (:requests @(:state fake)))

(defn fail-requests! [fake status]
  (swap! (:state fake) assoc :failure status))

(defn answer-with! [fake method uri response]
  (swap! (:state fake) assoc-in [:answers [method uri]] response))

(defn with-fake-friendly [f]
  (let [state  (atom {:accounts {} :friendships [] :mail {} :requests []})
        server (start-server state)]
    (try
      (f {:state state :server server})
      (finally
        @(http/server-stop! server)))))
