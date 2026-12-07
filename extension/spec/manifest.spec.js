import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { extensionDirectory, readManifest } from "./helpers/extension.js";

const { serverUrl } = await import(new URL("config.js", extensionDirectory));

function listNamedFiles(manifest) {
  return [
    manifest.background.service_worker,
    manifest.action.default_popup,
    ...manifest.content_scripts.flatMap((entry) => [...(entry.js ?? []), ...(entry.css ?? [])]),
  ];
}

describe("the manifest", () => {
  it("names only pages, scripts and stylesheets the extension contains", () => {
    const missing = listNamedFiles(readManifest()).filter((path) => !existsSync(new URL(path, extensionDirectory)));

    assert.deepEqual(missing, []);
  });

  it("lets the extension call the server its config names", () => {
    assert.ok(readManifest().host_permissions.includes(`${serverUrl}/*`));
  });
});
