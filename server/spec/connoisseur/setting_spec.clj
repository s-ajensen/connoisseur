(ns connoisseur.setting-spec
  (:require [c3kit.bucket.api :as db]
            [c3kit.bucket.spec-helperc :as helperc]
            [connoisseur.gta :as gta]
            [connoisseur.schema.full :as full]
            [connoisseur.setting :as sut]
            [malli.core :as m]
            [speclj.core :refer [describe it should should=]]))

(def half-with-roman-muted
  {:replacement-ratio 0.5
   :muted-friends     #{gta/roman-id}
   :avatar-align      :right})

(describe "setting"
  (helperc/with-schemas full/full-schema)

  (it "answers the defaults, which are whole settings, before a user saves"
    (should (m/validate sut/Settings sut/defaults))
    (should= sut/defaults (sut/by-user-id gta/niko-id)))

  (it "reads saved settings whole, with the muted friends as a set"
    (sut/save! gta/niko-id half-with-roman-muted)
    (should= half-with-roman-muted (sut/by-user-id gta/niko-id)))

  (it "fills what a first save leaves out with the defaults"
    (sut/save! gta/niko-id {:muted-friends #{gta/roman-id}})
    (should= (assoc sut/defaults :muted-friends #{gta/roman-id})
      (sut/by-user-id gta/niko-id)))

  (it "fills a setting that a saved row lacks with its default"
    (sut/save! gta/niko-id half-with-roman-muted)
    (db/tx (assoc (db/entity :setting gta/niko-id) :avatar-align nil))
    (should= (assoc half-with-roman-muted
               :avatar-align (:avatar-align sut/defaults))
      (sut/by-user-id gta/niko-id)))

  (it "changes only the settings it is given"
    (sut/save! gta/niko-id half-with-roman-muted)
    (sut/save! gta/niko-id {:muted-friends #{gta/jacob-id}})
    (should= (assoc half-with-roman-muted :muted-friends #{gta/jacob-id})
      (sut/by-user-id gta/niko-id)))

  (it "keeps each user's settings apart"
    (sut/save! gta/niko-id half-with-roman-muted)
    (should= sut/defaults (sut/by-user-id gta/roman-id)))

  (it "answers the caller's settings"
    (sut/save! gta/niko-id half-with-roman-muted)
    (should= {:status 200 :body half-with-roman-muted}
      (sut/web-read {:user gta/niko-auth})))

  (it "saves the caller's changes and answers 204"
    (should= {:status 204}
      (sut/web-save {:user       gta/niko-auth
                     :parameters {:body {:replacement-ratio 1.0}}}))
    (should= 1.0 (:replacement-ratio (sut/by-user-id gta/niko-id)))))
