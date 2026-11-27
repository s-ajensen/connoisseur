(ns connoisseur.session)

(defn- read-bearer-secret [request]
  (some->> (get-in request [:headers "authorization"])
    (re-matches #"Bearer (\S+)")
    second))

(defn authenticate [user-ids-by-secret request]
  (if-let [id (get user-ids-by-secret (read-bearer-secret request))]
    {:user {:id id}}
    {:status 401}))

(defn wrap-authenticate [handler]
  (fn [request]
    (let [authenticate          (get-in request [:context :authenticate])
          {:keys [user status]} (authenticate request)]
      (if user
        (handler (assoc request :user user))
        {:status status}))))
