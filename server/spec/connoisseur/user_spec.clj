(ns connoisseur.user-spec
  (:require [c3kit.bucket.spec-helperc :as helperc]
            [connoisseur.gta :as gta]
            [connoisseur.schema.full :as full]
            [connoisseur.user :as user]
            [malli.core :as m]
            [speclj.core :refer [describe it should should=]]))

(def cousin-roman
  (assoc gta/roman-user :nickname "Cousin Roman" :avatar-url nil))

(describe "user"
  (helperc/with-schemas full/full-schema)

  (it "finds no user who was never saved"
    (should= nil (user/by-id gta/niko-id)))

  (it "lists no friend ids for a user who was never saved"
    (should= #{} (user/friend-ids gta/niko-id)))

  (it "lists no friend ids for a user who was never refreshed"
    (user/save! gta/niko-user)
    (should= #{} (user/friend-ids gta/niko-id)))

  (it "finds no profiles for no user ids"
    (user/save! gta/niko-user)
    (should= [] (user/find-profiles [])))

  (it "creates no user when it updates the profile of a user with no row"
    (user/update-profiles! [gta/jacob-user])
    (should= nil (user/by-id gta/jacob-id)))

  (it "reads a saved user's friend ids as a set, with the refresh time"
    (user/save! (assoc gta/niko-user
                  :friend-ids #{gta/roman-id gta/jacob-id}
                  :refreshed-at gta/morning))
    (let [stored (user/by-id gta/niko-id)]
      (should (m/validate user/User stored))
      (should= #{gta/roman-id gta/jacob-id} (:friend-ids stored))
      (should= gta/morning (:refreshed-at stored))
      (should= #{gta/roman-id gta/jacob-id}
        (user/friend-ids gta/niko-id))))

  (it "replaces the friend ids and refresh time when it saves them again"
    (user/save! (assoc gta/niko-user
                  :friend-ids #{gta/roman-id gta/jacob-id}
                  :refreshed-at gta/morning))
    (user/save! {:id           gta/niko-id
                 :friend-ids   #{gta/jacob-id}
                 :refreshed-at gta/noon})
    (should= [#{gta/jacob-id} gta/noon]
      ((juxt :friend-ids :refreshed-at) (user/by-id gta/niko-id))))

  (it "keeps the friend ids and refresh time when it saves a profile"
    (user/save! (assoc gta/roman-user
                  :friend-ids #{gta/niko-id}
                  :refreshed-at gta/morning))
    (user/save! cousin-roman)
    (should= [cousin-roman] (user/find-profiles [gta/roman-id]))
    (should= [#{gta/niko-id} gta/morning]
      ((juxt :friend-ids :refreshed-at) (user/by-id gta/roman-id))))

  (it "updates the profiles of saved users only, keeping their friend ids"
    (user/save! (assoc gta/roman-user :friend-ids #{gta/niko-id}))
    (user/update-profiles! [cousin-roman gta/jacob-user])
    (should= [cousin-roman]
      (user/find-profiles [gta/roman-id gta/jacob-id]))
    (should= #{gta/niko-id} (user/friend-ids gta/roman-id)))

  (it "finds only the profiles of the given users, in ascending id order"
    (run! user/save! [gta/roman-user gta/niko-user gta/jacob-user])
    (should= [gta/jacob-user gta/roman-user]
      (user/find-profiles [gta/roman-id gta/jacob-id]))))
