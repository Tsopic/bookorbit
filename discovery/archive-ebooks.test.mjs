import test from "node:test";
import assert from "node:assert/strict";
import plugin from "./archive-ebooks/index.mjs";

function setup() {
  const item = {
    metadata: { identifier: "book", mediatype: "texts", title: "Test", creator: "Example" },
    files: [{ name: "test file.epub", size: "4500", format: "EPUB" }],
  };
  const host = {
    fail: (code, message) => new Error(message),
    async fetch(url) {
      const { origin, pathname } = new URL(url);
      assert.equal(origin, "https://archive.org");
      const data = pathname === "/advancedsearch.php" ? { response: { docs: [{ identifier: "book" }] } } : item;
      return { ok: true, json: async () => data };
    },
  };
  const search = () => plugin.search({ title: "Test", limit: 10 }, {}, host, new AbortController().signal);
  return { item, host, search };
}

test("single-file selection rechecks the listing and size before transfer", async () => {
  const { item, host, search } = setup();
  const [release] = await search();
  const resolve = () => plugin.resolveFile(release, {}, host);
  assert.equal((await resolve()).url, "https://archive.org/download/book/test%20file.epub");
  item.files[0].size = "4600";
  await assert.rejects(resolve, /unavailable or changed/);
  item.files[0].size = "4500";
  item.files[0].private = true;
  await assert.rejects(resolve, /unavailable or changed/);
});

test("restricted items and private or malformed files stay out of the picker", async () => {
  for (const change of [
    (item) => {
      item.metadata["access-restricted-item"] = "true";
    },
    (item) => {
      item.metadata.collection = ["texts", "inlibrary"];
    },
    (item) => {
      item.is_dark = true;
    },
    (item) => {
      item.files[0].private = "true";
    },
    (item) => {
      item.files[0].name = "../book.epub";
    },
    (item) => {
      item.files[0].size = "invalid";
    },
  ]) {
    const { item, search } = setup();
    change(item);
    assert.deepEqual(await search(), []);
  }
});
