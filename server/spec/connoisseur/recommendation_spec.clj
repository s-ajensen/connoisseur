(ns connoisseur.recommendation-spec
  (:require [c3kit.apron.time :as time]
            [c3kit.bucket.spec-helperc :as helperc]
            [connoisseur.config :as config]
            [connoisseur.gta :as gta]
            [connoisseur.helpers.fake-friendly :as fake]
            [connoisseur.recommendation :as recommendation]
            [connoisseur.schema.full :as full]
            [connoisseur.user :as user]
            [speclj.core :refer [around context describe it should=]]))

(def ^:dynamic *fake*)

(def refresh-after-minutes 180)
(def refresh-due
  (time/after gta/morning (time/minutes refresh-after-minutes)))
(def before-refresh-due (time/before refresh-due 1))

(def nothing-recommended
  {:status 200
   :body   {:friends [] :recommendations [] :own-video-ids []}})

(defn- find-by-users [user-ids]
  (map #(select-keys % [:user-id :video-id :recommended-at])
    (recommendation/find-by-users user-ids)))

(defn- befriend [account other]
  (fake/befriend! *fake* (:id account) (:id other)))

(defn- log-in [account]
  (user/save! (gta/->user account))
  (fake/authorize! *fake* (:id account)))

(defn- build-request [account & {:as parameters}]
  {:user       (log-in account)
   :parameters parameters})

(defn- recommend [video-ids account now]
  (with-redefs [time/now (constantly now)]
    (recommendation/web-recommend
      (build-request account :body {:video-ids video-ids}))))

(defn- withdraw [video-id account]
  (recommendation/web-withdraw
    (build-request account :path {:video-id video-id})))

(defn- list-for [account now]
  (with-redefs [time/now (constantly now)]
    (recommendation/web-list (build-request account))))

(defn- list-recommender-ids [account now]
  (map :friend-id (get-in (list-for account now) [:body :recommendations])))

(defn- count-friendly-requests []
  (count (fake/read-requests *fake*)))

(describe "recommendation"
  (helperc/with-schemas full/full-schema)

  (context "storage"
    (it "finds no recommendations by users who recommended nothing"
      (should= [] (find-by-users [1 2])))

    (it "finds no recommendations for no users"
      (recommendation/recommend! 1 [gta/liberty-city-video] gta/morning)
      (should= [] (find-by-users [])))

    (it "finds a recorded recommendation with its user, video and time"
      (recommendation/recommend! 1 [gta/liberty-city-video] gta/morning)
      (should= [{:user-id        1
                 :video-id       gta/liberty-city-video
                 :recommended-at gta/morning}]
        (find-by-users [1])))

    (it "finds only recommendations by the given users"
      (recommendation/recommend! 1 [gta/liberty-city-video] gta/morning)
      (recommendation/recommend! 2 [gta/bohan-bridge-video] gta/noon)
      (recommendation/recommend! 3 ["RomansCabs1"] gta/evening)
      (should= [gta/liberty-city-video "RomansCabs1"]
        (sort (map :video-id (find-by-users [1 3])))))

    (it "finds every video of one list with the one time"
      (recommendation/recommend! 1
        [gta/liberty-city-video gta/bohan-bridge-video] gta/morning)
      (should= [[gta/bohan-bridge-video gta/morning]
                [gta/liberty-city-video gta/morning]]
        (sort (map (juxt :video-id :recommended-at) (find-by-users [1])))))

    (it "keeps one recommendation of a video repeated in one list"
      (recommendation/recommend! 1
        [gta/liberty-city-video gta/liberty-city-video] gta/morning)
      (should= [gta/liberty-city-video] (map :video-id (find-by-users [1]))))

    (it "keeps the first time of a video listed again, giving others the new"
      (recommendation/recommend! 1 [gta/liberty-city-video] gta/morning)
      (recommendation/recommend! 1
        [gta/bohan-bridge-video gta/liberty-city-video] gta/noon)
      (should= [[gta/bohan-bridge-video gta/noon]
                [gta/liberty-city-video gta/morning]]
        (map (juxt :video-id :recommended-at) (find-by-users [1]))))

    (it "finds recommendations newest first"
      (recommendation/recommend! 2 ["CluckinBell"] gta/morning)
      (recommendation/recommend! 1 ["BurgerShot1"] gta/evening)
      (recommendation/recommend! 2 ["ComradesBar"] gta/noon)
      (should= ["BurgerShot1" "ComradesBar" "CluckinBell"]
        (map :video-id (find-by-users [1 2]))))

    (it "withdraws a recommendation"
      (recommendation/recommend! 1 [gta/liberty-city-video] gta/morning)
      (recommendation/recommend! 1 [gta/bohan-bridge-video] gta/noon)
      (recommendation/withdraw! 1 gta/liberty-city-video)
      (should= [gta/bohan-bridge-video] (map :video-id (find-by-users [1]))))

    (it "withdraws nothing when there is no recommendation"
      (recommendation/withdraw! 1 gta/liberty-city-video)
      (should= [] (find-by-users [1])))

    (it "withdraws only the given user's recommendation"
      (recommendation/recommend! 1 [gta/liberty-city-video] gta/morning)
      (recommendation/recommend! 2 [gta/liberty-city-video] gta/noon)
      (recommendation/withdraw! 1 gta/liberty-city-video)
      (should= [2] (map :user-id (find-by-users [1 2])))))

  (context "handlers"
    (around [it]
      (fake/with-fake-friendly
        (fn [fake]
          (binding [*fake* fake]
            (doseq [account [gta/niko-account gta/roman-account
                             gta/jacob-account gta/dimitri-account
                             gta/darko-account]]
              (fake/add-account! fake account))
            (befriend gta/niko-account gta/roman-account)
            (befriend gta/niko-account gta/jacob-account)
            (with-redefs [config/env {:friendly-url (fake/read-url fake)
                                      :refresh-after-minutes
                                      refresh-after-minutes}]
              (it))))))

    (it "serves the saved list and keeps its refresh time when Friendly is down"
      (recommend [gta/liberty-city-video] gta/roman-account gta/morning)
      (list-for gta/niko-account gta/morning)
      (fake/fail-requests! *fake* 503)
      (let [response (list-for gta/niko-account refresh-due)]
        (should= 200 (:status response))
        (should= [gta/roman-id]
          (map :friend-id (get-in response [:body :recommendations]))))
      (should= gta/morning (:refreshed-at (user/by-id gta/niko-id))))

    (it "lists nothing for a caller with no friends"
      (should= nothing-recommended (list-for gta/darko-account gta/morning)))

    (it "asks Friendly at the first listing and saves the friend ids and time"
      (list-for gta/niko-account gta/morning)
      (should= [#{gta/roman-id gta/jacob-id} gta/morning]
        ((juxt :friend-ids :refreshed-at) (user/by-id gta/niko-id))))

    (it "asks Friendly nothing inside the window, missing a new friendship"
      (list-for gta/niko-account gta/morning)
      (befriend gta/niko-account gta/dimitri-account)
      (recommend [gta/liberty-city-video] gta/dimitri-account gta/morning)
      (let [asked (count-friendly-requests)]
        (should= nothing-recommended
          (list-for gta/niko-account before-refresh-due))
        (should= asked (count-friendly-requests))))

    (it "asks Friendly again once the window ends, dropping an unfriended user"
      (recommend [gta/liberty-city-video] gta/roman-account gta/morning)
      (should= [gta/roman-id]
        (list-recommender-ids gta/niko-account gta/morning))
      (fake/unfriend! *fake* gta/niko-id gta/roman-id)
      (should= [] (list-recommender-ids gta/niko-account refresh-due)))

    (it "updates the caller's own saved profile at a refresh"
      (let [renamed (assoc gta/niko-account :nickname "Nikolai")]
        (list-for gta/niko-account gta/morning)
        (fake/add-account! *fake* renamed)
        (list-for gta/niko-account refresh-due)
        (should= [(gta/->user renamed)] (user/find-profiles [gta/niko-id]))))

    (it "updates the saved profiles of friends at a refresh, creating no user"
      (let [renamed (-> gta/roman-account
                        (dissoc :avatar)
                        (assoc :nickname "Cousin Roman"))]
        (user/save! (gta/->user gta/roman-account))
        (fake/add-account! *fake* renamed)
        (list-for gta/niko-account gta/morning)
        (should= [(gta/->user renamed)] (user/find-profiles [gta/roman-id]))
        (should= nil (user/by-id gta/jacob-id))))

    (it "shows a caller what a friend recommended, and when"
      (should= {:status 204}
        (recommend [gta/liberty-city-video] gta/roman-account gta/morning))
      (should= {:status 200
                :body   {:friends       [(gta/->user gta/roman-account)]
                         :recommendations
                         [{:video-id       gta/liberty-city-video
                           :friend-id      gta/roman-id
                           :recommended-at gta/morning}]
                         :own-video-ids []}}
        (list-for gta/niko-account gta/morning)))

    (it "shows a caller every video of a friend's list, with its one time"
      (should= {:status 204}
        (recommend [gta/liberty-city-video gta/bohan-bridge-video]
          gta/roman-account gta/noon))
      (should= #{[gta/liberty-city-video gta/roman-id gta/noon]
                 [gta/bohan-bridge-video gta/roman-id gta/noon]}
        (set (map (juxt :video-id :friend-id :recommended-at)
               (get-in (list-for gta/niko-account gta/noon)
                 [:body :recommendations])))))

    (it "withdraws the caller's recommendation"
      (recommend [gta/liberty-city-video] gta/roman-account gta/morning)
      (should= {:status 204}
        (withdraw gta/liberty-city-video gta/roman-account))
      (should= nothing-recommended (list-for gta/niko-account gta/morning)))

    (it "answers 204 when there is nothing to withdraw"
      (should= {:status 204}
        (withdraw gta/liberty-city-video gta/roman-account)))

    (it "keeps the first time when a recommendation is repeated"
      (recommend [gta/liberty-city-video] gta/roman-account gta/morning)
      (recommend [gta/liberty-city-video] gta/roman-account gta/noon)
      (should= [gta/morning]
        (map :recommended-at
          (get-in (list-for gta/niko-account gta/noon)
            [:body :recommendations]))))

    (it "lists the caller's own videos apart, and never a stranger's"
      (recommend [gta/liberty-city-video] gta/niko-account gta/morning)
      (recommend [gta/bohan-bridge-video] gta/dimitri-account gta/morning)
      (should= (assoc-in nothing-recommended [:body :own-video-ids]
                 [gta/liberty-city-video])
        (list-for gta/niko-account gta/morning)))

    (it "never lets one user's withdrawal change another's recommendations"
      (recommend [gta/liberty-city-video] gta/niko-account gta/morning)
      (recommend [gta/liberty-city-video] gta/jacob-account gta/morning)
      (withdraw gta/liberty-city-video gta/jacob-account)
      (should= [gta/niko-id]
        (list-recommender-ids gta/roman-account gta/morning)))

    (it "lists every recommendation by friends newest first, each friend once"
      (recommend ["CluckinBell"] gta/roman-account gta/morning)
      (recommend ["BurgerShot1"] gta/jacob-account gta/noon)
      (recommend ["ComradesBar"] gta/roman-account gta/evening)
      (should= {:status 200
                :body   {:friends         [(gta/->user gta/jacob-account)
                                           (gta/->user gta/roman-account)]
                         :recommendations [{:video-id       "ComradesBar"
                                            :friend-id      gta/roman-id
                                            :recommended-at gta/evening}
                                           {:video-id       "BurgerShot1"
                                            :friend-id      gta/jacob-id
                                            :recommended-at gta/noon}
                                           {:video-id       "CluckinBell"
                                            :friend-id      gta/roman-id
                                            :recommended-at gta/morning}]
                         :own-video-ids   []}}
        (list-for gta/niko-account gta/evening)))))
