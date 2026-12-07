(ns connoisseur.integration-spec
  (:require [c3kit.apron.app :as app]
            [c3kit.apron.log :as log]
            [c3kit.apron.time :as time]
            [clojure.java.io :as io]
            [connoisseur.config :as config]
            [connoisseur.gta :as gta]
            [connoisseur.helpers.fake-friendly :as fake]
            [connoisseur.helpers.temp-dir :refer [with-temp-dir]]
            [connoisseur.main :as main]
            [jsonista.core :as j]
            [org.httpkit.client :as client]
            [speclj.core :refer [around describe it should= tags]])
  (:import (java.net ServerSocket)))

(def ^:dynamic *dir*)
(def ^:dynamic *port*)
(def ^:dynamic *fake*)

(def liberty-city-path (str "/recommendations/" gta/liberty-city-video))
(def liberty-city-status-path (str "/video-statuses/" gta/liberty-city-video))

(def settings
  {:replacementRatio 0.5 :mutedFriends [gta/roman-id] :avatarAlign "right"})

(defn- find-free-port []
  (with-open [socket (ServerSocket. 0)]
    (.getLocalPort socket)))

(defn- build-env []
  {:port                  *port*
   :bind                  "127.0.0.1"
   :friendly-url          (fake/read-url *fake*)
   :refresh-after-minutes 180})

(defn- database-file []
  (io/file *dir* "connoisseur.db"))

(defn- run-server [f]
  (with-redefs [config/env              (build-env)
                config/bucket-overrides {:dbname (str (database-file))}
                time/now                (constantly gta/morning)]
    (app/start! main/services)
    (try
      (f)
      (finally
        (app/stop! main/services)))))

(defn- call [method path & {:keys [secret body]}]
  @(client/request
     {:method  method
      :url     (str "http://127.0.0.1:" *port* path)
      :headers (cond-> {}
                 secret (assoc "Authorization" (str "Bearer " secret))
                 body   (assoc "Content-Type" "application/json"))
      :body    (some-> body j/write-value-as-string)}))

(defn- call-status [& arguments]
  (:status (apply call arguments)))

(defn- read-json [response]
  (j/read-value (:body response) j/keyword-keys-object-mapper))

(defn- log-in [account]
  (call :post "/session/code" :body {:email (:email account)})
  (let [code (:code (fake/read-mail *fake* (:email account)))]
    (:secret (read-json (call :post "/session"
                          :body {:email (:email account) :code code})))))

(defn- recommend [video-id secret]
  (call-status :post "/recommendations"
    :secret secret :body {:videoIds [video-id]}))

(describe "integration"
  (tags :integration)

  (around [it]
    (with-temp-dir
      (fn [dir]
        (fake/with-fake-friendly
          (fn [fake]
            (fake/add-account! fake gta/niko-account)
            (fake/add-account! fake gta/roman-account)
            (fake/befriend! fake gta/niko-id gta/roman-id)
            (binding [*dir*  dir
                      *port* (find-free-port)
                      *fake* fake]
              (log/capture-logs
                (it))))))))

  (it "answers repeated writes on SQLite as it does on the memory store"
    (run-server
      (fn []
        (let [roman (log-in gta/roman-account)
              again (log-in gta/roman-account)]
          (should= [204 204]
            [(recommend gta/liberty-city-video roman)
             (recommend gta/liberty-city-video again)])
          (should= [204 204]
            [(call-status :delete liberty-city-path :secret roman)
             (call-status :delete liberty-city-path :secret again)])
          (should= [204 204]
            [(call-status :put "/settings" :secret roman :body settings)
             (call-status :put "/settings"
               :secret again :body {:mutedFriends []})])
          (should= (assoc settings :mutedFriends [])
            (read-json (call :get "/settings" :secret roman)))))))

  (it "keeps what each route stored on a migrated database, after a restart"
    (let [[niko roman] (run-server
                         #(mapv log-in [gta/niko-account gta/roman-account]))]
      (run-server
        (fn []
          (recommend gta/liberty-city-video roman)
          (recommend gta/bohan-bridge-video niko)
          (call :get "/recommendations" :secret niko)
          (call :put liberty-city-status-path
            :secret niko :body {:status "seen"})
          (call :put "/settings" :secret niko :body settings)))
      (run-server
        (fn []
          (should= {:friends         [(gta/->json gta/roman-account)]
                    :recommendations [{:videoId       gta/liberty-city-video
                                       :friendId      gta/roman-id
                                       :recommendedAt "2026-11-27T04:10:00Z"
                                       :status        "seen"}]
                    :ownVideoIds     [gta/bohan-bridge-video]}
            (read-json (call :get "/recommendations" :secret niko)))
          (should= {:friends [(gta/->json gta/roman-account)]}
            (read-json (call :get "/friends" :secret niko)))
          (should= settings (read-json (call :get "/settings" :secret niko)))
          (should= 204 (call-status :delete "/session" :secret niko))
          (should= 401 (call-status :get "/settings" :secret niko)))))))
