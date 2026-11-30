(ns connoisseur.schema.full
  (:require [connoisseur.schema.recommendation :as recommendation]
            [connoisseur.schema.session :as session]
            [connoisseur.schema.user :as user]
            [connoisseur.schema.video-status :as video-status]))

(def full-schema
  [recommendation/recommendation
   session/session
   user/user
   video-status/video-status])
