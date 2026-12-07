(ns connoisseur.schema.setting
  (:require [c3kit.apron.schema :as s]))

(def setting
  {:kind              (s/kind :setting)
   :id                {:type     :long
                       :strategy :pre-populated
                       :db       {:type "INTEGER PRIMARY KEY"}}
   :replacement-ratio {:type :double :db {:column "replacement_ratio"}}
   :muted-friends     {:type :string :db {:column "muted_friends"}}
   :avatar-align      {:type :keyword :db {:column "avatar_align"}}})
