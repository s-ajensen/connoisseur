(ns connoisseur.secret
  (:import (java.nio.charset StandardCharsets)
           (java.security SecureRandom)
           (java.util Arrays Base64)
           (javax.crypto AEADBadTagException Cipher Mac)
           (javax.crypto.spec GCMParameterSpec SecretKeySpec)))

(def ^:private secret-length 32)
(def ^:private nonce-length 12)
(def ^:private tag-bits 128)
(def ^:private lookup-id-label "connoisseur session lookup id")
(def ^:private key-label "connoisseur session token key")

(def ^:private random (SecureRandom.))

(defn- ->bytes [^String text]
  (.getBytes text StandardCharsets/UTF_8))

(defn- bytes->string [^bytes data]
  (String. data StandardCharsets/UTF_8))

(defn- ->text [^bytes data]
  (.encodeToString (.withoutPadding (Base64/getUrlEncoder)) data))

(defn- text->bytes [^String text]
  (.decode (Base64/getUrlDecoder) text))

(defn- generate-bytes [length]
  (let [data (byte-array length)]
    (.nextBytes ^SecureRandom random data)
    data))

(defn- sign [secret label]
  (let [mac (Mac/getInstance "HmacSHA256")]
    (.init mac (SecretKeySpec. (->bytes secret) "HmacSHA256"))
    (.doFinal mac (->bytes label))))

(defn- create-cipher [mode secret user-id ^bytes nonce]
  (let [cipher (Cipher/getInstance "AES/GCM/NoPadding")]
    (.init cipher (int mode) (SecretKeySpec. (sign secret key-label) "AES")
           (GCMParameterSpec. tag-bits nonce))
    (.updateAAD cipher (->bytes (str user-id)))
    cipher))

(defn- join-bytes [^bytes head ^bytes tail]
  (let [joined (Arrays/copyOf head (+ (alength head) (alength tail)))]
    (System/arraycopy tail 0 joined (alength head) (alength tail))
    joined))

(defn- decrypt-bytes [secret user-id ^bytes data]
  (let [nonce  (Arrays/copyOfRange data 0 (int nonce-length))
        cipher (create-cipher Cipher/DECRYPT_MODE secret user-id nonce)]
    (try
      (.doFinal cipher data (int nonce-length)
                (- (alength data) nonce-length))
      (catch AEADBadTagException _
        nil))))

(defn generate []
  (->text (generate-bytes secret-length)))

(defn derive-lookup-id [secret]
  (->text (sign secret lookup-id-label)))

(defn encrypt-token [secret user-id token]
  (let [nonce  (generate-bytes nonce-length)
        cipher (create-cipher Cipher/ENCRYPT_MODE secret user-id nonce)]
    (->text (join-bytes nonce (.doFinal cipher (->bytes token))))))

(defn decrypt-token [secret user-id encrypted]
  (some-> (decrypt-bytes secret user-id (text->bytes encrypted))
    bytes->string))
