# Connoisseur server

Records and serves YT recommendations between friends.

## Run Specs

```sh
clojure -M:spec
```

## Run Server

The server reads `resources/config/connoisseur.edn`. Default environment is `development`

```sh
clojure -M:run                             # development
CONNOISSEUR_ENV=production clojure -M:run  # production
```

The config keys:

- `:port` — the port the server listens on.
- `:bind` — the address to listen on.
- `:users` — a map from Friendly user id to `:nickname`, `:avatar-url` and
  `:friends`, a list of user ids.

On a machine with little memory, cap the heap:

```sh
clojure -J-Xmx128m -M:run
```

## Database

`resources/config/bucket.edn` configures the database. By default it is the
SQLite file `connoisseur.db`, relative to the directory the server runs in.

To run migrations before starting server:

```sh
clojure -M:migrate          # apply every pending migration
clojure -M:migrate list     # show each migration and when it was applied
clojure -M:migrate preview  # show what would run without applying it
clojure -M:migrate help     # show every command
```

## Walk-through

With the server running in development, ask Friendly to email you a login
code:

```sh
curl -i -X POST -H "Content-Type: application/json" \
  -d '{"email": "<your email>"}' \
  http://127.0.0.1:3200/session/code
```

Log in with the code. The answer holds your session secret:

```sh
curl -X POST -H "Content-Type: application/json" \
  -d '{"email": "<your email>", "code": "<code>"}' \
  http://127.0.0.1:3200/session
```

```json
{"secret":"<secret>","user":{"id":<your id>,"nickname":"<your nickname>","avatarUrl":"<avatar address or null>"}}
```

Recommend a video:

```sh
curl -i -X PUT -H "Authorization: Bearer <secret>" \
  http://127.0.0.1:3200/recommendations/LibertyCity
```

List what your friends recommended. Friends come from `:users`, so this stays
empty until `:users` lists yours:

```sh
curl -H "Authorization: Bearer <secret>" \
  http://127.0.0.1:3200/recommendations
```

```json
{"friends":[],"recommendations":[]}
```

Withdraw the recommendation:

```sh
curl -i -X DELETE -H "Authorization: Bearer <secret>" \
  http://127.0.0.1:3200/recommendations/LibertyCity
```

Log out:

```sh
curl -i -X DELETE -H "Authorization: Bearer <secret>" \
  http://127.0.0.1:3200/session
```
