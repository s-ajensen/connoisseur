# Connoisseur

A Chromium extension that shows, on YouTube's video thumbnails and on the
preview that plays when the pointer rests on one, your Friendly friends who
recommended each video.

## Load it in Chrome

1. Open `chrome://extensions` and turn on Developer mode.
2. Choose "Load unpacked" and select the `src` directory.
3. Open or reload a tab on `https://www.youtube.com/`.

After changing a file, press the reload button on the extension's card in
`chrome://extensions`, then reload the YouTube tab.

## Run the specs (requires Node@22+)

```
npm install
npm test
```
