(ns connoisseur.config-spec
  (:require [clojure.java.io :as io]
            [connoisseur.config :as config]
            [connoisseur.helpers.temp-dir :refer [with-temp-dir]]
            [speclj.core :refer [around describe it should= should-throw]]))

(def ^:dynamic *dir*)

(defn- load-written [config]
  (let [file (io/file *dir* "config.edn")]
    (spit file (pr-str config))
    (config/load-config file)))

(describe "config"
  (around [it]
    (with-temp-dir
      (fn [dir]
        (binding [*dir* dir]
          (it)))))

  (it "throws when there is no config file"
    (should-throw clojure.lang.ExceptionInfo
      (config/load-config (io/file *dir* "missing.edn"))))

  (it "binds to 127.0.0.1 when the config names no address"
    (should= "127.0.0.1" (:bind (load-written {:port 3200}))))

  (it "keeps the address the config names"
    (should= "0.0.0.0" (:bind (load-written {:bind "0.0.0.0"}))))

  (it "keeps the port, the sessions and the users"
    (let [written {:port     3200
                   :sessions {"roman-secret" 2184}
                   :users    {2184 {:nickname "Roman Bellic" :friends [1]}}}]
      (should= written (dissoc (load-written written) :bind)))))
