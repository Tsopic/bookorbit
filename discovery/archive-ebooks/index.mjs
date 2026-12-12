// Folio, 2026-12-12. Manual single-file selection for public Internet Archive texts.
// No account cookies, loan tokens, custom servers or private files.
const origin = "https://archive.org";
const validId = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;
const first = (value) => String((Array.isArray(value) ? value[0] : value) ?? "").trim();
const flagged = (value) => value != null && !["false", "0", ""].includes(first(value).toLowerCase());
async function read(path, host) {
  const r = await host.fetch(origin + path, { headers: { Accept: "application/json", "User-Agent": "FolioDiscovery/1.0 (personal library)" } });
  if (!r.ok) throw host.fail(r.status === 429 ? "throttled" : "unreachable", "Archive returned HTTP " + r.status);
  return r.json();
}
async function find(title, host) {
  const words = title
    .normalize("NFKC")
    .match(/[\p{L}\p{N}]+/gu)
    ?.slice(0, 20)
    .join(" ");
  if (!words) return [];
  const q =
    'title:"' +
    words +
    '" AND mediatype:texts AND (format:"EPUB" OR format:"Text PDF") AND NOT access-restricted-item:true AND NOT collection:inlibrary AND NOT collection:printdisabled';
  const params = new URLSearchParams({ q, "fl[]": "identifier", sort: "-downloads", rows: "4", output: "json" });
  const json = await read("/advancedsearch.php?" + params, host);
  if (!Array.isArray(json?.response?.docs)) throw host.fail("error", "Invalid archive search response");
  return json.response.docs
    .map((d) => d.identifier)
    .filter((id) => typeof id === "string" && validId.test(id))
    .slice(0, 4);
}
async function inspect(id, host) {
  if (!validId.test(id)) return [];
  const data = await read("/metadata/" + id, host);
  const m = data?.metadata;
  if (
    !m ||
    m.identifier !== id ||
    m.mediatype !== "texts" ||
    flagged(m["access-restricted-item"]) ||
    flagged(data.is_dark) ||
    flagged(m.is_dark) ||
    flagged(m["no-download"]) ||
    [m.collection].flat().some((c) => ["inlibrary", "printdisabled", "americana-lending", "lendinglibrary"].includes(c))
  )
    return [];
  const title = first(m.title),
    author = first(m.creator);
  if (!title || !Array.isArray(data.files)) return [];
  const out = [];
  for (const format of ["epub", "pdf"]) {
    const file = data.files.find(
      (f) =>
        typeof f.name === "string" &&
        !/[\x00-\x1f/\\]/.test(f.name) &&
        f.name.length <= 240 &&
        f.name.toLowerCase().endsWith("." + format) &&
        !flagged(f.private) &&
        !flagged(f.restricted) &&
        Number(f.size) > 1000 &&
        Number(f.size) <= 256 * 1024 * 1024 &&
        (format === "epub" ? f.format === "EPUB" : ["Text PDF", "PDF"].includes(f.format)),
    );
    if (!file) continue;
    const language = first(m.language).toLowerCase();
    out.push({
      guid: id + ":" + format,
      title: title + " · " + format.toUpperCase(),
      bookTitle: title,
      author,
      format,
      language: language === "eng" ? "en" : language || undefined,
      infoUrl: origin + "/details/" + id,
      downloadUrl: origin + "/download/" + id + "/" + encodeURIComponent(file.name),
      sizeBytes: Number(file.size),
      seeders: null,
      leechers: null,
      primaryFileCount: 1,
    });
  }
  return out;
}
export default {
  apiVersion: 1,
  version: "1.0.0",
  type: "archive-ebooks",
  label: "Internet Archive · Direct",
  requiresCredential: false,
  usesCategories: false,
  seedsBack: false,
  mediaKinds: ["ebook"],
  defaultBaseUrl: origin,
  async test(config, host) {
    try {
      return { success: (await find("Pride and Prejudice", host)).length > 0, indexerName: this.label };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },
  async search(query, config, host, signal) {
    const ids = await find(query.title, host);
    const out = [];
    let failures = 0;
    for (let i = 0; i < ids.length && !signal.aborted; i += 2) {
      const batch = await Promise.allSettled(ids.slice(i, i + 2).map((id) => inspect(id, host)));
      for (const row of batch)
        if (row.status === "fulfilled") out.push(...row.value);
        else failures++;
    }
    if (ids.length && failures === ids.length) throw host.fail("unreachable", "Could not check the file listings");
    return out.slice(0, query.limit);
  },
  async resolveFile(release, config, host) {
    const [id] = release.guid.split(":");
    const file = (await inspect(id, host)).find(
      (f) => f.guid === release.guid && f.downloadUrl === release.downloadUrl && f.sizeBytes === release.sizeBytes,
    );
    if (!file) throw host.fail("error", "File unavailable or changed. Refresh the release list.");
    const name =
      file.bookTitle
        .replace(/[^\p{L}\p{N} -]/gu, " ")
        .trim()
        .slice(0, 65) || id;
    return { url: file.downloadUrl, fileName: name + "." + file.format, format: file.format, sizeBytes: file.sizeBytes };
  },
};
