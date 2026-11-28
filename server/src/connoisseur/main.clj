(ns connoisseur.main
  (:require [c3kit.apron.app :as app]
            [c3kit.apron.log :as log]
            [c3kit.bucket.api :as db]
            [c3kit.bucket.migration :as migration]
            [connoisseur.http :as http]))

(def services [db/service migration/service http/service])

(defn -main []
  (log/set-level! :info)
  (app/start! services)
  (.addShutdownHook (Runtime/getRuntime)
                    (Thread. ^Runnable #(app/stop! services))))
