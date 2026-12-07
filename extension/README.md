# Connoisseur

A Chromium extension that shows your Friendly friends who recommended a video on its thumbnail.

## Load it in Chrome

1. Open `chrome://extensions` and turn on Developer mode.
2. Choose "Load unpacked" and select the `src` directory.
3. Open or reload a tab on `https://www.youtube.com/`.

## Use a server on your own machine

Change `serverUrl` in `src/config.js` to `http://127.0.0.1:3200`, then reload the extension.

## Run the specs (requires Node@22+)

```
npm install
npm test
```
