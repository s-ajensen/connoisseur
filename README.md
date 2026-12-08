# Connoisseur

A browser extension for [Friendly](https://getfriend.ly) that replaces slop with YouTube videos your friends recommend.

This is an alpha for Firefox and for browsers that can run Chromium extensions.

## Install

Download/clone this repository, then load the extension into your browser.

### Chromium browsers

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select the `extension/src` folder.

To update, download the repository again, replace the folder, and press the reload button on `chrome://extensions`.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on…** and select the `extension/src/manifest.json` file.

To update, download the repository again, replace the folder, and press **Reload** on that page.

Note: Firefox will unload a dev-mode extension when the application is closed, so you will have to reload it on a fresh start. This is only a consideration for pre-release testing; recommendations you make now will be persisted into the release version & you won't have to do this anymore.

### Log in

Open Connoisseur from the browser's extensions menu and log in with your Friendly email address. Friendly emails you a code.

## Use

You see recommendations from Friendly friends who have also logged in to Connoisseur.

- **Recommend a video** with the Friendly button under the player, or from the ⋮ menu on a video's tile.
- **Friends' avatars** sit on the thumbnail of every video they recommend.
- **Friends' videos replace** a share of YouTube's recommendations on the home page and beside the video you are watching. One you open does not come back. Neither does one you **Skip** from its ⋮ menu.

The settings are in the extension's popup: how much to replace, which corner the avatars sit in, and which friends to mute.

## Privacy

The extension:

- Only requests read access to your Friendly data
- Only keeps record of your viewing of a video you have been recommended, not others (this is so the extension doesn't spam you with recommendations you've already watched).
- Is not linked to your Google/YT account
