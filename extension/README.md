# Connoisseur

An extension that shows your Friendly friends who recommended a video on its thumbnail.

## Load it in Chrome

1. Open `chrome://extensions` and turn on Developer mode.
2. Choose "Load unpacked" and select the `src` directory.
3. Open or reload a tab on `https://www.youtube.com/`.

## Load it in Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose "Load Temporary Add-on…" and select `src/manifest.json`.
3. Open or reload a tab on `https://www.youtube.com/`.

Note: Firefox will unload a dev-mode extension when the application is closed, so you will have to reload it on a fresh start. This is only a consideration for pre-release testing; recommendations you make now will be persisted into the release version & you won't have to do this anymore.

## Use a server on your own machine

Change `serverUrl` in `src/config.js` to `http://127.0.0.1:3200`, then reload the extension.

## Run the specs (requires Node@22+)

```
npm install
npm test
```
