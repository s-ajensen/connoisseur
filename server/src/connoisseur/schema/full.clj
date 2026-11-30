(ns connoisseur.schema.full
  (:require [connoisseur.schema.recommendation :as recommendation]
            [connoisseur.schema.session :as session]
            [connoisseur.schema.user :as user]))

(def full-schema
  [recommendation/recommendation
   session/session
   user/user])
