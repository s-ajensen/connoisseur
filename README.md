# Connoisseur

A browser extension for [Friendly](https://getfriend.ly) that replaces slop whith YouTube videos your friends recommend.

This is an alpha for browsers that can run Chromium extensions.

## Install

1. Download this repository (**Code**, then **Download ZIP**) and unpack it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the `extension/src` folder.
4. Open Connoisseur from the browser's extensions menu and log in with your Friendly email address. Friendly emails you a code.

To update, download the repository again, replace the folder, and press the reload button on `chrome://extensions`.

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
