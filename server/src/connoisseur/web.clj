(ns connoisseur.web
  (:require [clojure.string :as str]
            [connoisseur.recommendation :as recommendation]
            [connoisseur.response :as response]
            [connoisseur.session :as session]
            [muuntaja.core :as muuntaja]
            [muuntaja.middleware :as format]
            [reitit.coercion.malli :as malli]
            [reitit.ring :as ring]
            [reitit.ring.coercion :as coercion])
  (:import (clojure.lang ExceptionInfo)
           (com.fasterxml.jackson.core JsonGenerator)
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

(defn- conceal-value [error]
  (if (= [:request :path-params] (:in error))
    error
    (dissoc error :value)))

(def ^:private malli-coercion
  (malli/create
    (-> malli/default-options
        (assoc-in [:transformers :response :formats] {})
        (assoc :encode-error conceal-value))))

(defn- wrap-context [handler context]
  (fn [request]
    (handler (assoc request :context context))))

(defn- wrap-unavailable [handler]
  (fn [request]
    (try
      (handler request)
      (catch ExceptionInfo e
        (if (= :friendly/unavailable (:type (ex-data e)))
          (response/bad-gateway)
          (throw e))))))

(def ^:private public
  [coercion/coerce-request-middleware])

(def ^:private authenticated
  [session/wrap-authenticate coercion/coerce-request-middleware])

(defn- build-middleware [context]
  [[wrap-context context]
   format/wrap-exception
   [format/wrap-format formats]
   wrap-unavailable
   coercion/coerce-exceptions-middleware
   coercion/coerce-response-middleware])

(def ^:private routes
  [["/session/code"
    {:post {:middleware public
            :parameters {:body session/CodeRequest}
            :handler    session/web-request-code}}]
   ["/session"
    {:post   {:middleware public
              :parameters {:body session/Login}
              :responses  {201 {:body session/Session}}
              :handler    session/web-start}
     :delete {:middleware authenticated
              :handler    session/web-end}}]
   ["/recommendations"
    {:middleware authenticated
     :get        {:responses {200 {:body recommendation/Listing}}
                  :handler   recommendation/web-list}}]
   ["/recommendations/:video-id"
    {:middleware authenticated
     :parameters {:path recommendation/VideoPath}
     :put        recommendation/web-recommend
     :delete     recommendation/web-withdraw}]])

(defn handler [context]
  (ring/ring-handler
    (ring/router routes {:data {:coercion   malli-coercion
                                :middleware (build-middleware context)}})
    (ring/create-default-handler)))
