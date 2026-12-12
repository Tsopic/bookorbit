# Folio

This is a modified version of BookOrbit and is not an official BookOrbit release.

Modified on 12 December 2026 from BookOrbit v3.12.0, commit 48148657b81194c82f5368d5b78a68339d5014cb. The web client adds Discover to the sidebar and Requests. It includes a paginated gallery, native requests, library checks, and optional external search links. This build retains the stock server and its API. The new gallery controls are in English. See LICENSE, NOTICE and ADDITIONAL_TERMS.md.

## Build and installation

Use Node 24 and pnpm 12.23.0 in the extracted project root. The following commands build the web client. The root Dockerfile also builds the server.

```sh
pnpm install --filter client... --frozen-lockfile
pnpm --config.verify-deps-before-run=false --filter @bookorbit/types run build
pnpm --config.verify-deps-before-run=false --filter client run build-only
mkdir -p discovery/client/discovery-data discovery/worker discovery/catalog
cp -a client/dist/. discovery/client/
cp discovery/*.py discovery/worker/
python3 discovery/catalog.py discovery/catalog --once
```

Copy the exact source archive to discovery/client/folio-source.tar.gz to serve it from Legal Notices. When making further changes, regenerate the source archive from the source tree only. Exclude credentials, data, caches, build output and dependency directories.

Merge discovery/compose.fragment.yml into the Compose override next to the stock Compose file. The fragment uses UID and GID 1001, which must own the catalog. Keep the existing download mounts and networks when merging. Start the app and catalog with Docker Compose. The catalog job needs outbound HTTPS only. It receives no credentials, library mount or database access. Once every 12 hours it refreshes each shelf independently, retains prior results on failures and caches thumbnails. The browser only contacts Anna’s Archive when someone follows an external link. In that case the site sees the search terms. The link does not give the site a BookOrbit token.

The production image is pinned to the matching server version. Port the web changes to a matching source release and rebuild before updating the server. To return to the standard interface, stop and remove only the catalog service and remove the two discovery mounts and the app image override. Recreate the app using the matching stock version. No schema changes are required.

## Release selection and retries

The 12 December 2026 update adds a Choose release link for request managers on approved requests in Discover. Approval can leave a request waiting for a suitable file. If an import needs review, check its title, author and format before accepting it.

To install the optional Internet Archive plugin, copy archive-ebooks/index.mjs into the application's plugins/indexers/archive-ebooks directory under its storage root. Restart the app, add Internet Archive · Direct in the request indexers with https://archive.org and run its test. This plugin handles single EPUB and PDF files. It checks up to four text items per search, skips restricted items and rechecks the file listing before transfer. Public listings may be inaccurate. Confirm the edition and permission to download.

To reproduce the optional download configuration, set the minimum automatic score to 80 and keep import verification enabled at 70. In the ebook release profile, add Project Gutenberg first and Jackett’s Internet Archive indexer second. Only enable that second tier if you want automatic torrent downloads. Transmission connects to peers and may upload data during and after a download. Keep the audiobook profile limited to LibriVox. Internet Archive · Direct remains a manual choice. Jackett can search both media with the duplicate Prowlarr indexer disabled.

Enable periodic searches with a 24-hour base interval and a 14-day cutoff. Approved requests with a destination are searched again after 24 hours in the first week and 48 hours in the second. Automatic searches stop at 14 days. The requests remain available for manual selection.
