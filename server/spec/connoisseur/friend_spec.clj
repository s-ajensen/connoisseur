(ns connoisseur.friend-spec
  (:require [connoisseur.friend :as friend]
            [speclj.core :refer [describe it should=]]))

(def roman-avatar "https://api.getfriend.ly/files/download/2184/abc")

(def users {1    {:nickname   "Niko Bellic"
                  :avatar-url "https://api.getfriend.ly/files/download/1/a"
                  :friends    [2184 17]}
            2184 {:nickname   "Roman Bellic"
                  :avatar-url roman-avatar
                  :friends    [1]}
            17   {:nickname "Little Jacob" :friends [1]}
            7    {:nickname "Darko Brevic"}})

(describe "friend"
  (it "lists no friends for a user who has none"
    (should= [] (friend/list-friends users {:id 7})))

  (it "lists no friends for a user it does not know"
    (should= [] (friend/list-friends users {:id 404})))

  (it "lists each friend with an id, a nickname and an avatar address or nil"
    (should= [{:id 2184 :nickname "Roman Bellic" :avatar-url roman-avatar}
              {:id 17 :nickname "Little Jacob" :avatar-url nil}]
      (friend/list-friends users {:id 1}))))
