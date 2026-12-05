(ns connoisseur.setting-spec
  (:require [c3kit.bucket.spec-helperc :as helperc]
            [connoisseur.gta :as gta]
            [connoisseur.schema.full :as full]
            [connoisseur.setting :as setting]
            [malli.core :as m]
            [speclj.core :refer [describe it should should=]]))

(def half-with-roman-muted
  {:replacement-ratio 0.5 :muted-friends #{gta/roman-id}})

(describe "setting"
  (helperc/with-schemas full/full-schema)

  (it "answers the defaults, which are whole settings, before a user saves"
    (should (m/validate setting/Settings setting/defaults))
    (should= setting/defaults (setting/by-user-id gta/niko-id)))

  (it "reads saved settings whole, with the muted friends as a set"
    (setting/save! gta/niko-id half-with-roman-muted)
    (should= half-with-roman-muted (setting/by-user-id gta/niko-id)))

  (it "fills what a first save leaves out with the defaults"
    (setting/save! gta/niko-id {:muted-friends #{gta/roman-id}})
    (should= (assoc setting/defaults :muted-friends #{gta/roman-id})
      (setting/by-user-id gta/niko-id)))

  (it "changes only the settings it is given"
    (setting/save! gta/niko-id half-with-roman-muted)
    (setting/save! gta/niko-id {:muted-friends #{gta/jacob-id}})
    (should= {:replacement-ratio 0.5 :muted-friends #{gta/jacob-id}}
      (setting/by-user-id gta/niko-id)))

  (it "keeps each user's settings apart"
    (setting/save! gta/niko-id half-with-roman-muted)
    (should= setting/defaults (setting/by-user-id gta/roman-id)))

  (it "answers the caller's settings"
    (setting/save! gta/niko-id half-with-roman-muted)
    (should= {:status 200 :body half-with-roman-muted}
      (setting/web-read {:user gta/niko-auth})))

  (it "saves the caller's changes and answers 204"
    (should= {:status 204}
      (setting/web-save {:user       gta/niko-auth
                         :parameters {:body {:replacement-ratio 1.0}}}))
    (should= 1.0 (:replacement-ratio (setting/by-user-id gta/niko-id)))))
