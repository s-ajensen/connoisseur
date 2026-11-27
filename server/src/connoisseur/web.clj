(ns connoisseur.web
  (:require [clojure.string :as str]
            [connoisseur.recommendation :as recommendation]
            [connoisseur.session :as session]
            [muuntaja.core :as muuntaja]
            [muuntaja.middleware :as format]
            [reitit.coercion.malli :as malli]
            [reitit.ring :as ring]
            [reitit.ring.coercion :as coercion])
  (:import (com.fasterxml.jackson.core JsonGenerator)
           (java.util Date)))

(defn- ->camel-case [key]
  (let [[head & tail] (str/split (name key) #"-")]
    (apply str head (map str/capitalize tail))))

(defn- write-instant [^Date date ^JsonGenerator generator]
  (.writeString generator (str (.toInstant date))))

(def ^:private json-options
  {:encode-key-fn ->camel-case
   :encoders      {Date write-instant}})

(def ^:private formats
  (muuntaja/create
    (-> muuntaja/default-options
        (muuntaja/select-formats ["application/json"])
        (assoc-in [:formats "application/json" :encoder-opts] json-options))))

(def ^:private malli-coercion
  (malli/create
    (assoc-in malli/default-options [:transformers :response :formats] {})))

(defn- wrap-context [handler context]
  (fn [request]
    (handler (assoc request :context context))))

(defn- build-middleware [context]
  [[wrap-context context]
   [format/wrap-format formats]
   coercion/coerce-exceptions-middleware
   session/wrap-authenticate
   coercion/coerce-request-middleware
   coercion/coerce-response-middleware])

(defn- routes []
  [["/recommendations"
    {:get {:responses {200 {:body recommendation/Listing}}
           :handler   recommendation/web-list}}]
   ["/recommendations/:video-id"
    {:parameters {:path recommendation/VideoPath}
     :put        recommendation/web-recommend
     :delete     recommendation/web-withdraw}]])

(defn handler [context]
  (ring/ring-handler
    (ring/router (routes) {:data {:coercion   malli-coercion
                                  :middleware (build-middleware context)}})
    (ring/create-default-handler)))
