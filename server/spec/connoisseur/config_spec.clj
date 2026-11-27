(ns connoisseur.config-spec
  (:require [connoisseur.config :as config]
            [speclj.core :refer [describe it should-not-contain should=
                                 should-throw]]))

(def profiles
  {:base      {:city "Liberty City" :borough "Broker"}
   :algonquin {:borough "Algonquin" :safehouse "Middle Park East"}
   :alderney  {:borough "Alderney"
               :prison  "Alderney State Correctional Facility"}})

(describe "config"
  (it "fails for an environment with no profile, naming the environment"
    (should-throw clojure.lang.ExceptionInfo #"bohan"
      (config/merge-profile profiles "bohan")))

  (it "fails for base, which is shared and not an environment"
    (should-throw clojure.lang.ExceptionInfo #"base"
      (config/merge-profile profiles "base")))

  (it "keeps a base value the profile does not set"
    (should= "Liberty City"
      (:city (config/merge-profile profiles "algonquin"))))

  (it "takes the profile's value over the base value"
    (should= "Algonquin"
      (:borough (config/merge-profile profiles "algonquin"))))

  (it "leaves out a key that only another profile sets"
    (should-not-contain :prison (config/merge-profile profiles "algonquin"))))
