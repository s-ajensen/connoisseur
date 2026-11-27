(ns connoisseur.config
  (:require [c3kit.apron.app :as app]
            [c3kit.apron.util :as util]))

(def bucket-overrides {})

(defn- find-profile [profiles environment]
  (or (get (dissoc profiles :base) (keyword environment))
    (throw (ex-info (str "No config profile for environment " environment)
             {:environment environment}))))

(defn merge-profile [profiles environment]
  (merge (:base profiles) (find-profile profiles environment)))

(def environment (app/find-env "connoisseur.env" "CONNOISSEUR_ENV"))

(def env
  (merge-profile (util/read-edn-resource "config/connoisseur.edn") environment))
