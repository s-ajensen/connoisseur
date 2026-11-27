(ns connoisseur.migration-spec
  (:require [c3kit.apron.log :as log]
            [c3kit.bucket.api :as db]
            [c3kit.bucket.jdbc :as jdbc]
            [c3kit.bucket.spec-helperc :as helperc]
            [clojure.java.io :as io]
            [connoisseur.helpers.temp-dir :refer [with-temp-dir]]
            [connoisseur.migrations.20261126-recommendation :as recommendation]
            [speclj.core :refer [around describe it should should-not]]))

(defn- sqlite-config [dir]
  {:impl    :jdbc
   :dialect :sqlite3
   :dbtype  "sqlite"
   :dbname  (str (io/file dir "connoisseur.db"))})

(defn- recommendation-table-exists? []
  (jdbc/table-exists? @db/impl "recommendation"))

(describe "migration"
  (around [it]
    (with-temp-dir
      (fn [dir]
        (helperc/with-impl (sqlite-config dir) []
          (log/capture-logs
            (it))))))

  (it "creates the recommendation table on the way up"
    (recommendation/up)
    (should (recommendation-table-exists?)))

  (it "drops the recommendation table on the way down"
    (recommendation/up)
    (recommendation/down)
    (should-not (recommendation-table-exists?))))
