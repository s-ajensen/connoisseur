(ns connoisseur.web
  (:require [clojure.string :as str]
            [connoisseur.friend :as friend]
            [connoisseur.recommendation :as recommendation]
            [connoisseur.response :as response]
            [connoisseur.session :as session]
            [connoisseur.setting :as setting]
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

(defn- ->kebab-case [key]
  (keyword (str/replace key #"[A-Z]" #(str "-" (str/lower-case %)))))

(defn- write-instant [^Date date ^JsonGenerator generator]
  (.writeString generator (str (.toInstant date))))

(def ^:private json-options
  {:encode-key-fn ->camel-case
   :decode-key-fn ->kebab-case
   :encoders      {Date write-instant}})

(def ^:private formats
  (muuntaja/create
    (-> muuntaja/default-options
        (muuntaja/select-formats ["application/json"])
        (update-in [:formats "application/json"] assoc
          :encoder-opts json-options
          :decoder-opts json-options))))

(defn- conceal-value [error]
  (if (= [:request :path-params] (:in error))
    error
    (dissoc error :value)))

(def ^:private malli-coercion
  (malli/create
    (-> malli/default-options
        (assoc-in [:transformers :response :formats] {})
        (assoc :strip-extra-keys false)
        (assoc :encode-error conceal-value))))

(defn- wrap-unavailable [handler]
  (fn [request]
    (try
      (handler request)
      (catch ExceptionInfo e
        (if (= :friendly/unavailable (:type (ex-data e)))
          (response/bad-gateway)
          (throw e))))))

(def ^:private public
  [[format/wrap-format-request formats]
   coercion/coerce-request-middleware])

(def ^:private authenticated
  [session/wrap-authenticate
   session/wrap-unauthorized
   [format/wrap-format-request formats]
   coercion/coerce-request-middleware])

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
                  :handler   recommendation/web-list}
     :post       {:parameters {:body recommendation/VideoList}
                  :handler    recommendation/web-recommend}}]
   ["/recommendations/:video-id"
    {:middleware authenticated
     :parameters {:path recommendation/VideoPath}
     :delete     recommendation/web-withdraw}]
   ["/video-statuses/:video-id"
    {:middleware authenticated
     :parameters {:path recommendation/VideoPath}
     :put        {:parameters {:body recommendation/StatusReport}
                  :handler    recommendation/web-mark}}]
   ["/friends"
    {:middleware authenticated
     :get        {:responses {200 {:body friend/Friends}}
                  :handler   friend/web-list}}]
   ["/settings"
    {:middleware authenticated
     :get        {:responses {200 {:body setting/Settings}}
                  :handler   setting/web-read}
     :put        {:parameters {:body setting/Changes}
                  :handler    setting/web-save}}]])

(def handler
  (ring/ring-handler
    (ring/router routes
      {:data {:coercion   malli-coercion
              :middleware [format/wrap-exception
                           [format/wrap-format-negotiate formats]
                           [format/wrap-format-response formats]
                           wrap-unavailable
                           coercion/coerce-exceptions-middleware
                           coercion/coerce-response-middleware]}})
    (ring/create-default-handler)))
