(ns connoisseur.friend-spec
  (:require [connoisseur.friend :as friend]
            [connoisseur.gta :as gta]
            [speclj.core :refer [describe it should=]]))

(def users {1    {:nickname   "Niko Bellic"
                  :avatar-url "https://api.getfriend.ly/files/download/1/a"
                  :friends    [2184 17]}
            2184 {:nickname   "Roman Bellic"
                  :avatar-url (:avatar-url gta/roman-user)
                  :friends    [1]}
            17   {:nickname "Little Jacob" :friends [1]}
            7    {:nickname "Darko Brevic"}})

(describe "friend"
  (it "lists no friends for a user who has none"
    (should= [] (friend/list-friends users gta/darko-user)))

  (it "lists no friends for a user it does not know"
    (should= [] (friend/list-friends users {:id 404})))

  (it "lists each friend with an id, a nickname and an avatar address or nil"
    (should= [gta/roman-user gta/jacob-user]
      (friend/list-friends users gta/niko-user))))
