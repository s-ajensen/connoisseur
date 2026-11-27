# Connoisseur server

Records and serves YT recommendations between friends.

## Run Specs

```sh
clojure -M:spec
```

## Run Server

The server reads `resources/config/connoisseur.edn`: the `:base` config merged
with the profile for the environment. The environment defaults to development.

```sh
clojure -M:run                             # development
CONNOISSEUR_ENV=production clojure -M:run  # production
```

The config keys:

- `:port` — the port the server listens on.
- `:bind` — the address to listen on.
- `:sessions` — a map from session secret to Friendly user id.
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

With the server running in development, Roman recommends a video:

```sh
curl -i -X PUT -H "Authorization: Bearer roman-example-secret" \
  http://127.0.0.1:3200/recommendations/LibertyCity
```

Little Jacob is Roman's friend, so Little Jacob sees it:

```sh
curl -H "Authorization: Bearer jacob-example-secret" \
  http://127.0.0.1:3200/recommendations
```

```json
{"friends":[{"id":2184,"nickname":"Roman Bellic","avatarUrl":"https://api.getfriend.ly/files/download/2184/abc"}],
 "recommendations":[{"videoId":"LibertyCity","friendId":2184,"recommendedAt":"2026-11-27T04:44:48.767Z"}]}
```

Real Badman is Little Jacob's friend but not Roman's, so Real Badman sees
nothing:

```sh
curl -H "Authorization: Bearer badman-example-secret" \
  http://127.0.0.1:3200/recommendations
```

```json
{"friends":[],"recommendations":[]}
```

Roman withdraws the recommendation:

```sh
curl -i -X DELETE -H "Authorization: Bearer roman-example-secret" \
  http://127.0.0.1:3200/recommendations/LibertyCity
```
