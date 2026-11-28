(ns connoisseur.config
  (:require [c3kit.apron.app :as app]
            [c3kit.apron.util :as util]))

(def bucket-overrides {})

(defn merge-profile [profiles environment]
  (let [profile (get (dissoc profiles :base) (keyword environment))]
    (when-not profile
      (throw (ex-info (str "No config profile for environment " environment)
               {:environment environment})))
    (merge (:base profiles) profile)))

(def environment (app/find-env "connoisseur.env" "CONNOISSEUR_ENV"))

(def env
  (merge-profile (util/read-edn-resource "config/connoisseur.edn") environment))
