(ns connoisseur.http
  (:require [c3kit.apron.app :as app]
            [c3kit.apron.log :as log]
            [connoisseur.config :as config]
            [connoisseur.web :as web]
            [org.httpkit.server :as httpkit]))

(defn start [app]
  (let [port    (:port config/env)
        bind    (:bind config/env)
        options {:port port :ip bind :legacy-return-value? false}
        server  (httpkit/run-server web/handler options)]
    (log/report (str "connoisseur listening on http://" bind ":" port "/"))
    (assoc app :http server)))

(defn stop [app]
  (when-let [server (:http app)]
    @(httpkit/server-stop! server))
  (dissoc app :http))

(def service (app/service 'connoisseur.http/start 'connoisseur.http/stop))
