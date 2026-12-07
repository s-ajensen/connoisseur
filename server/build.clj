(ns build
  (:require [clojure.tools.build.api :as b]))

(def class-dir "target/classes")
(def jar-file "target/connoisseur.jar")

(defn uber [_]
  (let [basis (b/create-basis {:project "deps.edn"})]
    (b/delete {:path "target"})
    (b/copy-dir {:src-dirs ["src" "resources"] :target-dir class-dir})
    (b/compile-clj {:basis      basis
                    :ns-compile '[connoisseur.main]
                    :class-dir  class-dir})
    (b/uber {:basis basis :class-dir class-dir :uber-file jar-file})))
