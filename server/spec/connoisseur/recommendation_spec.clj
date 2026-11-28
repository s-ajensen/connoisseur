(ns connoisseur.recommendation-spec
  (:require [c3kit.apron.time :as time]
            [c3kit.bucket.spec-helperc :as helperc]
            [connoisseur.config :as config]
            [connoisseur.gta :as gta]
            [connoisseur.helpers.fake-friendly :as fake]
            [connoisseur.recommendation :as recommendation]
            [connoisseur.schema.full :as full]
            [speclj.core :refer [around context describe it should=]]))

(def ^:dynamic *fake*)

(def nothing-recommended
  {:status 200 :body {:friends [] :recommendations []}})

(defn- find-by-users [user-ids]
  (map #(select-keys % [:user-id :video-id :recommended-at])
    (recommendation/find-by-users user-ids)))

(defn- befriend [account other]
  (fake/befriend! *fake* (:id account) (:id other)))

(defn- build-request [user & {:keys [video-id]}]
  {:user       (fake/authorize! *fake* (:id user))
   :parameters {:path {:video-id video-id}}})

(defn- recommend [video-id user now]
  (with-redefs [time/now (constantly now)]
    (recommendation/web-recommend (build-request user :video-id video-id))))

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
      (recommendation/recommend! 1 gta/liberty-city-video gta/morning)
      (should= [] (find-by-users [])))

    (it "finds a recorded recommendation with its user, video and time"
      (recommendation/recommend! 1 gta/liberty-city-video gta/morning)
      (should= [{:user-id        1
                 :video-id       gta/liberty-city-video
                 :recommended-at gta/morning}]
        (find-by-users [1])))

    (it "finds only recommendations by the given users"
      (recommendation/recommend! 1 gta/liberty-city-video gta/morning)
      (recommendation/recommend! 2 gta/bohan-bridge-video gta/noon)
      (recommendation/recommend! 3 "RomansCabs1" gta/evening)
      (should= [gta/liberty-city-video "RomansCabs1"]
        (sort (map :video-id (find-by-users [1 3])))))

    (it "keeps one recommendation with the first time when recorded again"
      (recommendation/recommend! 1 gta/liberty-city-video gta/morning)
      (recommendation/recommend! 1 gta/liberty-city-video gta/noon)
      (should= [gta/morning] (map :recommended-at (find-by-users [1]))))

    (it "finds recommendations newest first"
      (recommendation/recommend! 2 "CluckinBell" gta/morning)
      (recommendation/recommend! 1 "BurgerShot1" gta/evening)
      (recommendation/recommend! 2 "ComradesBar" gta/noon)
      (should= ["BurgerShot1" "ComradesBar" "CluckinBell"]
        (map :video-id (find-by-users [1 2]))))

    (it "withdraws a recommendation"
      (recommendation/recommend! 1 gta/liberty-city-video gta/morning)
      (recommendation/recommend! 1 gta/bohan-bridge-video gta/noon)
      (recommendation/withdraw! 1 gta/liberty-city-video)
      (should= [gta/bohan-bridge-video] (map :video-id (find-by-users [1]))))

    (it "withdraws nothing when there is no recommendation"
      (recommendation/withdraw! 1 gta/liberty-city-video)
      (should= [] (find-by-users [1])))

    (it "withdraws only the given user's recommendation"
      (recommendation/recommend! 1 gta/liberty-city-video gta/morning)
      (recommendation/recommend! 2 gta/liberty-city-video gta/noon)
      (recommendation/withdraw! 1 gta/liberty-city-video)
      (should= [2] (map :user-id (find-by-users [1 2])))))

  (context "handlers"
    (around [it]
      (fake/with-fake-friendly
        (fn [fake]
          (binding [*fake* fake]
            (doseq [account [gta/niko-account gta/roman-account
                             gta/jacob-account]]
              (fake/add-account! fake account))
            (befriend gta/niko-account gta/roman-account)
            (befriend gta/niko-account gta/jacob-account)
            (with-redefs [config/env {:friendly-url (fake/read-url fake)}]
              (it))))))

    (it "lists nothing for a caller with no friends"
      (should= nothing-recommended (list-for gta/darko-user)))

    (it "shows a caller what a friend recommended, and when"
      (should= {:status 204}
        (recommend gta/liberty-city-video gta/roman-user gta/morning))
      (should= {:status 200
                :body   {:friends [(gta/->user gta/roman-account)]
                         :recommendations
                         [{:video-id       gta/liberty-city-video
                           :friend-id      2184
                           :recommended-at gta/morning}]}}
        (list-for gta/niko-user)))

    (it "withdraws the caller's recommendation"
      (recommend gta/liberty-city-video gta/roman-user gta/morning)
      (should= {:status 204} (withdraw gta/liberty-city-video gta/roman-user))
      (should= nothing-recommended (list-for gta/niko-user)))

    (it "answers 204 when there is nothing to withdraw"
      (should= {:status 204} (withdraw gta/liberty-city-video gta/roman-user)))

    (it "keeps the first time when a recommendation is repeated"
      (recommend gta/liberty-city-video gta/roman-user gta/morning)
      (recommend gta/liberty-city-video gta/roman-user gta/noon)
      (should= [gta/morning]
        (map :recommended-at
          (get-in (list-for gta/niko-user) [:body :recommendations]))))

    (it "never lists the caller's own recommendations or a stranger's"
      (recommend gta/liberty-city-video gta/niko-user gta/morning)
      (recommend gta/bohan-bridge-video gta/dimitri-user gta/morning)
      (should= nothing-recommended (list-for gta/niko-user)))

    (it "never lets one user's withdrawal change another's recommendations"
      (recommend gta/liberty-city-video gta/niko-user gta/morning)
      (recommend gta/liberty-city-video gta/jacob-user gta/morning)
      (withdraw gta/liberty-city-video gta/jacob-user)
      (should= [1]
        (map :friend-id
          (get-in (list-for gta/roman-user) [:body :recommendations]))))

    (it "lists every recommendation by friends newest first, each friend once"
      (recommend "CluckinBell" gta/roman-user gta/morning)
      (recommend "BurgerShot1" gta/jacob-user gta/noon)
      (recommend "ComradesBar" gta/roman-user gta/evening)
      (should= {:status 200
                :body   {:friends         [(gta/->user gta/roman-account)
                                           gta/jacob-user]
                         :recommendations [{:video-id       "ComradesBar"
                                            :friend-id      2184
                                            :recommended-at gta/evening}
                                           {:video-id       "BurgerShot1"
                                            :friend-id      17
                                            :recommended-at gta/noon}
                                           {:video-id       "CluckinBell"
                                            :friend-id      2184
                                            :recommended-at gta/morning}]}}
        (list-for gta/niko-user)))))
