(ns connoisseur.main-spec
  (:require [c3kit.apron.log :as log]
            [clojure.java.io :as io]
            [connoisseur.config :as config]
            [connoisseur.helpers.temp-dir :refer [with-temp-dir]]
            [connoisseur.main :as main]
            [jsonista.core :as j]
            [org.httpkit.client :as client]
            [speclj.core :refer [around describe it should should=]])
  (:import (java.net ServerSocket)))

(def ^:dynamic *dir*)
(def ^:dynamic *port*)

(defn- find-free-port []
  (with-open [socket (ServerSocket. 0)]
    (.getLocalPort socket)))

(def sessions {"roman-secret"   2184
               "niko-secret"    1
               "dimitri-secret" 99})

(def users {1    {:nickname "Niko Bellic" :friends [2184]}
            2184 {:nickname "Roman Bellic" :friends [1]}
            99   {:nickname "Dimitri Rascalov"}})

(defn- write-config [dir port]
  (let [file (io/file dir "config.edn")]
    (spit file (pr-str {:port port :sessions sessions :users users}))
    file))

(defn- database-file []
  (io/file *dir* "connoisseur.db"))

(defn- run-server [f]
  (with-redefs [config/bucket-overrides {:dbname (str (database-file))}]
    (let [stop (main/start (write-config *dir* *port*))]
      (try
        (f)
        (finally
          (stop))))))

(defn- request [method path secret]
  @(client/request {:method  method
                    :url     (str "http://127.0.0.1:" *port* path)
                    :headers {"Authorization" (str "Bearer " secret)}}))

(defn- request-status [method path secret]
  (:status (request method path secret)))

(defn- read-recommender-ids [secret]
  (->> (j/read-value (:body (request :get "/recommendations" secret))
         j/keyword-keys-object-mapper)
       :recommendations
       (map :friendId)))

(describe "main"
  (around [it]
    (with-temp-dir
      (fn [dir]
        (binding [*dir*  dir
                  *port* (find-free-port)]
          (log/capture-logs
            (it))))))

  (it "refuses a request without a known session secret"
    (run-server
      #(should= 401 (request-status :get "/recommendations" "unknown-secret"))))

  (it "creates and migrates the database it is configured with"
    (run-server
      #(should (.isFile (database-file)))))

  (it "answers 204 to DELETE when there is nothing to withdraw"
    (run-server
      #(should= 204 (request-status :delete "/recommendations/LibertyCity"
                      "roman-secret"))))

  (it "shows a recommendation to a friend but not to a stranger, after restart"
    (run-server
      #(should= 204 (request-status :put "/recommendations/LibertyCity"
                      "roman-secret")))
    (run-server
      (fn []
        (should= [2184] (read-recommender-ids "niko-secret"))
        (should= [] (read-recommender-ids "dimitri-secret"))))))
