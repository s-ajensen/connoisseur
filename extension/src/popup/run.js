import * as server from "../server.js";
import { showPopup } from "./popup.js";

showPopup({ document, storage: chrome.storage.local, server });
