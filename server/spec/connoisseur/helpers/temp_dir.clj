(ns connoisseur.helpers.temp-dir
  (:import (java.io File)
           (java.nio.file Files)
           (java.nio.file.attribute FileAttribute)))

(defn- create-temp-dir []
  (let [no-attributes (make-array FileAttribute 0)]
    (.toFile (Files/createTempDirectory "connoisseur" no-attributes))))

(defn- delete-tree [^File file]
  (doseq [child (.listFiles file)]
    (delete-tree child))
  (.delete file))

(defn with-temp-dir [f]
  (let [dir (create-temp-dir)]
    (try
      (f dir)
      (finally
        (delete-tree dir)))))
