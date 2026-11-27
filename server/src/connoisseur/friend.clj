(ns connoisseur.friend)

(def Friend
  [:map
   [:id :int]
   [:nickname :string]
   [:avatar-url [:maybe :string]]])

(defn- read-friend [users id]
  {:id         id
   :nickname   (get-in users [id :nickname])
   :avatar-url (get-in users [id :avatar-url])})

(defn list-friends [users user]
  (mapv #(read-friend users %) (get-in users [(:id user) :friends])))
