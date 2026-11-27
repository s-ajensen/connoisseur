(ns connoisseur.recommendation-spec
  (:require [c3kit.bucket.spec-helperc :as helperc]
            [connoisseur.recommendation :as recommendation]
            [connoisseur.schema.full :as full]
            [speclj.core :refer [context describe it should=]])
  (:import (java.time Instant)
           (java.util Date)))

(defn- ->date [iso-8601]
  (Date/from (Instant/parse iso-8601)))

(def morning (->date "2026-11-27T04:10:00Z"))
(def noon (->date "2026-11-27T12:00:00Z"))
(def evening (->date "2026-11-27T19:30:00Z"))

(def roman-avatar "https://api.getfriend.ly/files/download/2184/abc")

(def niko {:id 1 :nickname "Niko Bellic" :avatar-url nil})
(def roman {:id 2184 :nickname "Roman Bellic" :avatar-url roman-avatar})
(def jacob {:id 17 :nickname "Little Jacob" :avatar-url nil})
(def dimitri {:id 99 :nickname "Dimitri Rascalov" :avatar-url nil})
(def darko {:id 7 :nickname "Darko Brevic" :avatar-url nil})

(def friendships {1    [roman jacob]
                  2184 [niko]
                  17   [niko]})

(def nothing-recommended
  {:status 200 :body {:friends [] :recommendations []}})

(defn- find-by-users [user-ids]
  (map #(select-keys % [:user-id :video-id :recommended-at])
    (recommendation/find-by-users user-ids)))

(defn- friends-of [user]
  (get friendships (:id user) []))

(defn- build-request [user & {:keys [video-id now]}]
  {:user       {:id (:id user)}
   :parameters {:path {:video-id video-id}}
   :context    {:friends-of friends-of :now (constantly now)}})

(defn- recommend [video-id user now]
  (recommendation/web-recommend
    (build-request user :video-id video-id :now now)))

(defn- withdraw [video-id user]
  (recommendation/web-withdraw (build-request user :video-id video-id)))

(defn- list-for [user]
  (recommendation/web-list (build-request user)))

(describe "recommendation"
  (helperc/with-schemas full/full-schema)

  (context "storage"
    (it "finds no recommendations by users who recommended nothing"
      (should= [] (find-by-users [1 2])))

    (it "finds no recommendations for no users"
      (recommendation/recommend! 1 "LibertyCity" morning)
      (should= [] (find-by-users [])))

    (it "finds a recorded recommendation with its user, video and time"
      (recommendation/recommend! 1 "LibertyCity" morning)
      (should= [{:user-id 1 :video-id "LibertyCity" :recommended-at morning}]
        (find-by-users [1])))

    (it "finds only recommendations by the given users"
      (recommendation/recommend! 1 "LibertyCity" morning)
      (recommendation/recommend! 2 "BohanBridge" noon)
      (recommendation/recommend! 3 "RomansCabs1" evening)
      (should= ["LibertyCity" "RomansCabs1"]
        (sort (map :video-id (find-by-users [1 3])))))

    (it "keeps one recommendation with the first time when recorded again"
      (recommendation/recommend! 1 "LibertyCity" morning)
      (recommendation/recommend! 1 "LibertyCity" noon)
      (should= [morning] (map :recommended-at (find-by-users [1]))))

    (it "finds recommendations newest first"
      (recommendation/recommend! 2 "CluckinBell" morning)
      (recommendation/recommend! 1 "BurgerShot1" evening)
      (recommendation/recommend! 2 "ComradesBar" noon)
      (should= ["BurgerShot1" "ComradesBar" "CluckinBell"]
        (map :video-id (find-by-users [1 2]))))

    (it "withdraws a recommendation"
      (recommendation/recommend! 1 "LibertyCity" morning)
      (recommendation/recommend! 1 "BohanBridge" noon)
      (recommendation/withdraw! 1 "LibertyCity")
      (should= ["BohanBridge"] (map :video-id (find-by-users [1]))))

    (it "withdraws nothing when there is no recommendation"
      (recommendation/withdraw! 1 "LibertyCity")
      (should= [] (find-by-users [1])))

    (it "withdraws only the given user's recommendation"
      (recommendation/recommend! 1 "LibertyCity" morning)
      (recommendation/recommend! 2 "LibertyCity" noon)
      (recommendation/withdraw! 1 "LibertyCity")
      (should= [2] (map :user-id (find-by-users [1 2])))))

  (context "handlers"
    (it "lists nothing for a caller with no friends"
      (should= nothing-recommended (list-for darko)))

    (it "shows a caller what a friend recommended, and when"
      (should= {:status 204} (recommend "LibertyCity" roman morning))
      (should= {:status 200
                :body   {:friends         [roman]
                         :recommendations [{:video-id       "LibertyCity"
                                            :friend-id      2184
                                            :recommended-at morning}]}}
        (list-for niko)))

    (it "withdraws the caller's recommendation"
      (recommend "LibertyCity" roman morning)
      (should= {:status 204} (withdraw "LibertyCity" roman))
      (should= nothing-recommended (list-for niko)))

    (it "answers 204 when there is nothing to withdraw"
      (should= {:status 204} (withdraw "LibertyCity" roman)))

    (it "keeps the first time when a recommendation is repeated"
      (recommend "LibertyCity" roman morning)
      (recommend "LibertyCity" roman noon)
      (should= [morning]
        (map :recommended-at
          (get-in (list-for niko) [:body :recommendations]))))

    (it "never lists the caller's own recommendations or a stranger's"
      (recommend "LibertyCity" niko morning)
      (recommend "BohanBridge" dimitri morning)
      (should= nothing-recommended (list-for niko)))

    (it "never lets one user's withdrawal change another's recommendations"
      (recommend "LibertyCity" niko morning)
      (recommend "LibertyCity" jacob morning)
      (withdraw "LibertyCity" jacob)
      (should= [1]
        (map :friend-id
          (get-in (list-for roman) [:body :recommendations]))))

    (it "lists every recommendation by friends newest first, each friend once"
      (recommend "CluckinBell" roman morning)
      (recommend "BurgerShot1" jacob noon)
      (recommend "ComradesBar" roman evening)
      (should= {:status 200
                :body   {:friends         [roman jacob]
                         :recommendations [{:video-id       "ComradesBar"
                                            :friend-id      2184
                                            :recommended-at evening}
                                           {:video-id       "BurgerShot1"
                                            :friend-id      17
                                            :recommended-at noon}
                                           {:video-id       "CluckinBell"
                                            :friend-id      2184
                                            :recommended-at morning}]}}
        (list-for niko)))))
