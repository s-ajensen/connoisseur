(ns connoisseur.user-spec
  (:require [c3kit.bucket.spec-helperc :as helperc]
            [connoisseur.gta :as gta]
            [connoisseur.schema.full :as full]
            [connoisseur.user :as sut]
            [malli.core :as m]
            [speclj.core :refer [describe it should should=]]))

(def cousin-roman
  (assoc gta/roman-user :nickname "Cousin Roman" :avatar-url nil))

(describe "user"
  (helperc/with-schemas full/full-schema)

  (it "finds no user who was never saved"
    (should= nil (sut/by-id gta/niko-id)))

  (it "lists no friend ids for a user who was never saved"
    (should= #{} (sut/friend-ids gta/niko-id)))

  (it "lists no friend ids for a user who was never refreshed"
    (sut/save! gta/niko-user)
    (should= #{} (sut/friend-ids gta/niko-id)))

  (it "finds no profiles for no user ids"
    (sut/save! gta/niko-user)
    (should= [] (sut/find-profiles [])))

  (it "creates no user when it updates the profile of a user with no row"
    (sut/update-profiles! [gta/jacob-user])
    (should= nil (sut/by-id gta/jacob-id)))

  (it "reads a saved user's friend ids as a set, with the refresh time"
    (sut/save! (assoc gta/niko-user
                  :friend-ids #{gta/roman-id gta/jacob-id}
                  :refreshed-at gta/morning))
    (let [stored (sut/by-id gta/niko-id)]
      (should (m/validate sut/User stored))
      (should= #{gta/roman-id gta/jacob-id} (:friend-ids stored))
      (should= gta/morning (:refreshed-at stored))
      (should= #{gta/roman-id gta/jacob-id}
        (sut/friend-ids gta/niko-id))))

  (it "replaces the friend ids and refresh time when it saves them again"
    (sut/save! (assoc gta/niko-user
                  :friend-ids #{gta/roman-id gta/jacob-id}
                  :refreshed-at gta/morning))
    (sut/save! {:id           gta/niko-id
                 :friend-ids   #{gta/jacob-id}
                 :refreshed-at gta/noon})
    (should= [#{gta/jacob-id} gta/noon]
      ((juxt :friend-ids :refreshed-at) (sut/by-id gta/niko-id))))

  (it "keeps the friend ids and refresh time when it saves a profile"
    (sut/save! (assoc gta/roman-user
                  :friend-ids #{gta/niko-id}
                  :refreshed-at gta/morning))
    (sut/save! cousin-roman)
    (should= [cousin-roman] (sut/find-profiles [gta/roman-id]))
    (should= [#{gta/niko-id} gta/morning]
      ((juxt :friend-ids :refreshed-at) (sut/by-id gta/roman-id))))

  (it "updates the profiles of saved users only, keeping their friend ids"
    (sut/save! (assoc gta/roman-user :friend-ids #{gta/niko-id}))
    (sut/update-profiles! [cousin-roman gta/jacob-user])
    (should= [cousin-roman]
      (sut/find-profiles [gta/roman-id gta/jacob-id]))
    (should= #{gta/niko-id} (sut/friend-ids gta/roman-id)))

  (it "finds only the profiles of the given users, in ascending id order"
    (run! sut/save! [gta/roman-user gta/niko-user gta/jacob-user])
    (should= [gta/jacob-user gta/roman-user]
      (sut/find-profiles [gta/roman-id gta/jacob-id]))))
