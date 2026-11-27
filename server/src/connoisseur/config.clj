(ns connoisseur.config
  (:require [clojure.edn :as edn]
            [clojure.java.io :as io]))

(def bucket-overrides {})

(defn load-config [file]
  (let [file (io/file file)]
    (when-not (.isFile file)
      (throw (ex-info (str "No config file at " file) {:file file})))
    (update (edn/read-string (slurp file)) :bind #(or % "127.0.0.1"))))
