(ns connoisseur.http-spec
  (:require [c3kit.apron.log :as log]
            [connoisseur.config :as config]
            [connoisseur.http :as sut]
            [org.httpkit.server :as httpkit]
            [speclj.core :refer [around describe it should-not-contain
                                 should=]]))

(describe "http"
  (around [it]
    (with-redefs [config/env {:port 0 :bind "127.0.0.1"}]
      (log/capture-logs
        (it))))

  (it "changes nothing when it stops with no server running"
    (should= {:env "liberty-city"} (sut/stop {:env "liberty-city"})))

  (it "stops the server it started"
    (let [app (sut/start {})]
      (should= :running (httpkit/server-status (:http app)))
      (sut/stop app)
      (should= :stopped (httpkit/server-status (:http app)))))

  (it "removes its server from the app when it stops"
    (should-not-contain :http (sut/stop (sut/start {:env "liberty-city"}))))

  (it "keeps the rest of the app when it starts"
    (let [app (sut/start {:env "liberty-city"})]
      (try
        (should= "liberty-city" (:env app))
        (finally
          (sut/stop app))))))
