(ns connoisseur.session-spec
  (:require [connoisseur.session :as session]
            [speclj.core :refer [context describe it should=]]))

(def user-ids-by-secret {"roman-secret" 2184 "niko-secret" 1})

(defn- build-request [authorization]
  {:headers (cond-> {} authorization (assoc "authorization" authorization))})

(defn- authenticate [authorization]
  (session/authenticate user-ids-by-secret (build-request authorization)))

(defn- respond-with-user [request]
  {:status 200 :body (:user request)})

(defn- call-wrapped [authorization]
  (let [handler (session/wrap-authenticate respond-with-user)
        request (build-request authorization)]
    (handler (assoc-in request [:context :authenticate]
               (partial session/authenticate user-ids-by-secret)))))

(describe "session"
  (context "authenticate"
    (it "refuses a request with no Authorization header"
      (should= {:status 401} (authenticate nil)))

    (it "refuses a request with another scheme"
      (should= {:status 401} (authenticate "Basic roman-secret")))

    (it "refuses a secret it does not know"
      (should= {:status 401} (authenticate "Bearer unknown-secret")))

    (it "authenticates the user whose session secret the request carries"
      (should= {:user {:id 2184}} (authenticate "Bearer roman-secret"))))

  (context "wrap-authenticate"
    (it "answers with the refusal and never calls the handler"
      (should= {:status 401} (call-wrapped "Bearer unknown-secret")))

    (it "hands the authenticated user to the handler"
      (should= {:status 200 :body {:id 2184}}
        (call-wrapped "Bearer roman-secret")))))
