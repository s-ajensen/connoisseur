import { readFileSync } from "node:fs";

export const extensionDirectory = new URL("../../src/", import.meta.url);

export function readManifest() {
  return JSON.parse(readFileSync(new URL("manifest.json", extensionDirectory), "utf8"));
}
