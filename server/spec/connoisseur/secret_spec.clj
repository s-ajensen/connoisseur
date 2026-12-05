(ns connoisseur.secret-spec
  (:require [connoisseur.gta :as gta]
            [connoisseur.secret :as sut]
            [speclj.core :refer [describe it should-not= should=]]))

(def token (:token gta/niko-auth))

(describe "secret"
  (it "fails to decrypt a token with another secret"
    (let [encrypted (sut/encrypt-token (sut/generate) gta/niko-id token)]
      (should= nil
        (sut/decrypt-token (sut/generate) gta/niko-id encrypted))))

  (it "fails to decrypt a token for another user id"
    (let [one-secret (sut/generate)
          encrypted  (sut/encrypt-token one-secret gta/niko-id token)]
      (should= nil
        (sut/decrypt-token one-secret gta/roman-id encrypted))))

  (it "generates a different secret each time"
    (should-not= (sut/generate) (sut/generate)))

  (it "derives the same lookup id from one secret every time"
    (let [one-secret (sut/generate)]
      (should= (sut/derive-lookup-id one-secret)
        (sut/derive-lookup-id one-secret))))

  (it "derives different lookup ids from different secrets"
    (should-not= (sut/derive-lookup-id (sut/generate))
      (sut/derive-lookup-id (sut/generate))))

  (it "derives a lookup id that is not the secret"
    (let [one-secret (sut/generate)]
      (should-not= one-secret (sut/derive-lookup-id one-secret))))

  (it "decrypts the token it encrypted for the same secret and user id"
    (let [one-secret (sut/generate)
          encrypted  (sut/encrypt-token one-secret gta/niko-id token)]
      (should= token (sut/decrypt-token one-secret gta/niko-id encrypted))))

  (it "encrypts the same token differently each time"
    (let [one-secret (sut/generate)]
      (should-not= (sut/encrypt-token one-secret gta/niko-id token)
        (sut/encrypt-token one-secret gta/niko-id token)))))
