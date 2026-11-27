import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { extensionDirectory, readManifest } from "./helpers/extension.js";

function listNamedFiles(manifest) {
  return [
    manifest.background.service_worker,
    ...manifest.content_scripts.flatMap((entry) => [...(entry.js ?? []), ...(entry.css ?? [])]),
  ];
}

describe("the manifest", () => {
  it("names only scripts and stylesheets the extension contains", () => {
    const missing = listNamedFiles(readManifest()).filter((path) => !existsSync(new URL(path, extensionDirectory)));

    assert.deepEqual(missing, []);
  });
});
