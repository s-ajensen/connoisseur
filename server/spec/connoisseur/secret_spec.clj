(ns connoisseur.secret-spec
  (:require [connoisseur.gta :as gta]
            [connoisseur.secret :as secret]
            [speclj.core :refer [describe it should-not= should=]]))

(def niko-id (:id gta/niko-auth))
(def token (:token gta/niko-auth))

(describe "secret"
  (it "fails to decrypt a token with another secret"
    (let [encrypted (secret/encrypt-token (secret/generate) niko-id token)]
      (should= nil (secret/decrypt-token (secret/generate) niko-id encrypted))))

  (it "fails to decrypt a token for another user id"
    (let [one-secret (secret/generate)
          encrypted  (secret/encrypt-token one-secret niko-id token)]
      (should= nil
        (secret/decrypt-token one-secret (:id gta/roman-user) encrypted))))

  (it "generates a different secret each time"
    (should-not= (secret/generate) (secret/generate)))

  (it "derives the same lookup id from one secret every time"
    (let [one-secret (secret/generate)]
      (should= (secret/derive-lookup-id one-secret)
        (secret/derive-lookup-id one-secret))))

  (it "derives different lookup ids from different secrets"
    (should-not= (secret/derive-lookup-id (secret/generate))
      (secret/derive-lookup-id (secret/generate))))

  (it "derives a lookup id that is not the secret"
    (let [one-secret (secret/generate)]
      (should-not= one-secret (secret/derive-lookup-id one-secret))))

  (it "decrypts the token it encrypted for the same secret and user id"
    (let [one-secret (secret/generate)
          encrypted  (secret/encrypt-token one-secret niko-id token)]
      (should= token (secret/decrypt-token one-secret niko-id encrypted))))

  (it "encrypts the same token differently each time"
    (let [one-secret (secret/generate)]
      (should-not= (secret/encrypt-token one-secret niko-id token)
        (secret/encrypt-token one-secret niko-id token)))))
