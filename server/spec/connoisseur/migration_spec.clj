(ns connoisseur.migration-spec
  (:require [c3kit.apron.log :as log]
            [c3kit.bucket.api :as db]
            [c3kit.bucket.jdbc :as jdbc]
            [c3kit.bucket.spec-helperc :as helperc]
            [clojure.java.io :as io]
            [connoisseur.helpers.temp-dir :refer [with-temp-dir]]
            [connoisseur.migrations.20261126-recommendation :as recommendation]
            [connoisseur.migrations.20261127-session :as session]
            [connoisseur.migrations.20261129-user :as user]
            [speclj.core :refer [around describe it should should-not]]))

(defn- sqlite-config [dir]
  {:impl    :jdbc
   :dialect :sqlite3
   :dbtype  "sqlite"
   :dbname  (str (io/file dir "connoisseur.db"))})

(defn- table-exists? [table]
  (jdbc/table-exists? @db/impl table))

(describe "migration"
  (around [it]
    (with-temp-dir
      (fn [dir]
        (helperc/with-impl (sqlite-config dir) []
          (log/capture-logs
            (it))))))

  (it "creates the recommendation table on the way up"
    (recommendation/up)
    (should (table-exists? "recommendation")))

  (it "drops the recommendation table on the way down"
    (recommendation/up)
    (recommendation/down)
    (should-not (table-exists? "recommendation")))

  (it "creates the session table on the way up"
    (session/up)
    (should (table-exists? "session")))

  (it "drops the session table on the way down"
    (session/up)
    (session/down)
    (should-not (table-exists? "session")))

  (it "creates the user table on the way up"
    (user/up)
    (should (table-exists? "user")))

  (it "drops the user table on the way down"
    (user/up)
    (user/down)
    (should-not (table-exists? "user"))))
