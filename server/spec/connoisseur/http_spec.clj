(ns connoisseur.http-spec
  (:require [c3kit.apron.log :as log]
            [connoisseur.config :as config]
            [connoisseur.http :as http]
            [org.httpkit.client :as client]
            [org.httpkit.server :as httpkit]
            [speclj.core :refer [around describe it should should-not-contain
                                 should=]]))

(defn- request-nowhere [port]
  @(client/get (str "http://127.0.0.1:" port "/nowhere")))

(describe "http"
  (around [it]
    (with-redefs [config/env {:port 0 :bind "127.0.0.1"}]
      (log/capture-logs
        (it))))

  (it "changes nothing when it stops with no server running"
    (should= {:env "liberty-city"} (http/stop {:env "liberty-city"})))

  (it "refuses connections once it has stopped"
    (let [app  (http/start {})
          port (httpkit/server-port (:http app))]
      (http/stop app)
      (should (:error (request-nowhere port)))))

  (it "removes its server from the app when it stops"
    (should-not-contain :http (http/stop (http/start {:env "liberty-city"}))))

  (it "serves the web handler"
    (let [app (http/start {})]
      (try
        (should= 404
          (:status (request-nowhere (httpkit/server-port (:http app)))))
        (finally
          (http/stop app)))))

  (it "keeps the rest of the app when it starts"
    (let [app (http/start {:env "liberty-city"})]
      (try
        (should= "liberty-city" (:env app))
        (finally
          (http/stop app))))))
