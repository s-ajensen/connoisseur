(ns connoisseur.schema.full
  (:require [connoisseur.schema.recommendation :as recommendation]
            [connoisseur.schema.session :as session]))

(def full-schema
  [recommendation/recommendation
   session/session])
