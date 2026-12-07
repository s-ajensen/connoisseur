(ns connoisseur.migrations.20261206-setting-avatar-align
  (:require [c3kit.bucket.migrator :as m]))

(defn up []
  (m/add-attribute! :setting :avatar_align {:type :keyword}))

(defn down []
  (m/remove-attribute! :setting :avatar_align))
