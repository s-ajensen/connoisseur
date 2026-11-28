(ns connoisseur.response)

(defn ok [body]
  {:status 200 :body body})

(defn created [body]
  {:status 201 :body body})

(defn no-content []
  {:status 204})

(defn unauthorized []
  {:status 401})

(defn forbidden []
  {:status 403})

(defn not-found []
  {:status 404})

(defn bad-gateway []
  {:status 502})
