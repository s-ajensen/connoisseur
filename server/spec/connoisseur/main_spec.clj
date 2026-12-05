(ns connoisseur.main-spec
  (:require [c3kit.apron.app :as app]
            [c3kit.apron.log :as log]
            [clojure.java.io :as io]
            [connoisseur.config :as config]
            [connoisseur.gta :as gta]
            [connoisseur.helpers.fake-friendly :as fake]
            [connoisseur.helpers.temp-dir :refer [with-temp-dir]]
            [connoisseur.main :as main]
            [connoisseur.user :as user]
            [jsonista.core :as j]
            [org.httpkit.client :as client]
            [speclj.core :refer [around describe it should should=]])
  (:import (java.net ServerSocket)))

(def ^:dynamic *dir*)
(def ^:dynamic *port*)
(def ^:dynamic *fake*)

(defn- find-free-port []
  (with-open [socket (ServerSocket. 0)]
    (.getLocalPort socket)))

(defn- build-env []
  {:port                  *port*
   :bind                  "127.0.0.1"
   :friendly-url          (fake/read-url *fake*)
   :refresh-after-minutes 180})

(def liberty-city-path (str "/recommendations/" gta/liberty-city-video))

(defn- database-file []
  (io/file *dir* "connoisseur.db"))

(defn- run-server [f]
  (with-redefs [config/env              (build-env)
                config/bucket-overrides {:dbname (str (database-file))}]
    (app/start! main/services)
    (try
      (f)
      (finally
        (app/stop! main/services)))))

(defn- ->url [path]
  (str "http://127.0.0.1:" *port* path))

(defn- request [method path secret]
  @(client/request {:method  method
                    :url     (->url path)
                    :headers {"Authorization" (str "Bearer " secret)}}))

(defn- send-json [method path body & {:keys [secret]}]
  @(client/request {:method  method
                    :url     (->url path)
                    :headers (cond-> {"Content-Type" "application/json"}
                               secret (assoc "Authorization"
                                        (str "Bearer " secret)))
                    :body    (j/write-value-as-string body)}))

(defn- post-json [path body & options]
  (apply send-json :post path body options))

(defn- read-json [response]
  (j/read-value (:body response) j/keyword-keys-object-mapper))

(defn- log-in [account]
  (post-json "/session/code" {:email (:email account)})
  (let [code (:code (fake/read-mail *fake* (:email account)))]
    (:secret (read-json (post-json "/session" {:email (:email account)
                                               :code  code})))))

(defn- request-status [method path secret]
  (:status (request method path secret)))

(defn- read-recommender-ids [secret]
  (->> (read-json (request :get "/recommendations" secret))
       :recommendations
       (map :friendId)))

(describe "main"
  (around [it]
    (with-temp-dir
      (fn [dir]
        (fake/with-fake-friendly
          (fn [fake]
            (doseq [account [gta/niko-account gta/roman-account
                             gta/dimitri-account]]
              (fake/add-account! fake account))
            (fake/befriend! fake gta/niko-id gta/roman-id)
            (binding [*dir*  dir
                      *port* (find-free-port)
                      *fake* fake]
              (log/capture-logs
                (it))))))))

  (it "refuses a request without a known session secret"
    (run-server
      #(should= 401 (request-status :get "/recommendations" "unknown-secret"))))

  (it "creates and migrates the database it is configured with"
    (run-server
      #(should (.isFile (database-file)))))

  (it "answers 204 to DELETE when there is nothing to withdraw"
    (run-server
      #(should= 204 (request-status :delete liberty-city-path
                      (log-in gta/roman-account)))))

  (it "keeps the saved friend ids as a set, after restart"
    (let [niko-secret (run-server #(log-in gta/niko-account))]
      (run-server #(request :get "/recommendations" niko-secret))
      (run-server
        #(should= #{gta/roman-id}
           (:friend-ids (user/by-id gta/niko-id))))))

  (it "keeps saved settings, after restart"
    (let [niko-secret (run-server #(log-in gta/niko-account))
          settings    {:replacementRatio 0.5 :mutedFriends [gta/roman-id]}]
      (run-server
        #(should= 204 (:status (send-json :put "/settings" settings
                                 :secret niko-secret))))
      (run-server
        #(should= settings
           (read-json (request :get "/settings" niko-secret))))))

  (it "shows a recommendation to a friend but not to a stranger, after restart"
    (let [[niko-secret roman-secret dimitri-secret]
          (run-server #(mapv log-in [gta/niko-account gta/roman-account
                                     gta/dimitri-account]))]
      (run-server
        #(should= 204 (:status (post-json "/recommendations"
                                 {:videoIds [gta/liberty-city-video]}
                                 :secret roman-secret))))
      (run-server
        (fn []
          (should= [gta/roman-id] (read-recommender-ids niko-secret))
          (should= [] (read-recommender-ids dimitri-secret)))))))
