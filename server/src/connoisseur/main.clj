(ns connoisseur.main
  (:require [c3kit.apron.app :as app]
            [c3kit.apron.log :as log]
            [c3kit.apron.time :as time]
            [c3kit.bucket.api :as db]
            [c3kit.bucket.migration :as migration]
            [connoisseur.config :as config]
            [connoisseur.friend :as friend]
            [connoisseur.session :as session]
            [connoisseur.web :as web]
            [org.httpkit.server :as http]))

(def services [db/service migration/service])

(defn- build-context [config]
  {:authenticate (partial session/authenticate (:sessions config))
   :friends-of   (partial friend/list-friends (:users config))
   :now          time/now})

(defn- build-server-options [config]
  {:port                 (:port config)
   :ip                   (:bind config)
   :legacy-return-value? false})

(defn- start-http [config]
  (let [handler (web/handler (build-context config))
        server  (http/run-server handler (build-server-options config))]
    (log/report (str "connoisseur listening on http://"
                  (:bind config) ":" (:port config) "/"))
    server))

(defn- stop-all [server]
  @(http/server-stop! server)
  (app/stop! services))

(defn start [config-file]
  (let [config (config/load-config config-file)]
    (app/start! services)
    (partial stop-all (start-http config))))

(defn -main [& [config-file]]
  (log/set-level! :info)
  (let [stop (start (or config-file "config.edn"))]
    (.addShutdownHook (Runtime/getRuntime) (Thread. ^Runnable stop))))
