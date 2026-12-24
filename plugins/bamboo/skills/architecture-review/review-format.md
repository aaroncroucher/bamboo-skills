# Review files

Three files make one review. `facts.json` comes from `extract.mjs` and git alone. You write
`config.json` before extracting and `review.json` after. Node ids are what `facts.json` uses:
a file is its path under the root (`src/sources/service.ts`), a folder is `dir:` plus its path
(`dir:src/sources`), a top-level part is its container `id`, and `system` is the whole.

## config.json

```json
{
  "title": "Acme",
  "repo": "owner/name",
  "repoDir": "../acme",
  "root": "app",
  "base": "a1b2c3d",
  "head": "e4f5a6b",
  "baseLabel": "Before Phase 1 (#12 merged)",
  "headLabel": "After Phase 3 (#18)",
  "exclude": ["package-lock.json"],
  "containers": [
    { "id": "service", "label": "Service", "paths": ["src"] },
    { "id": "web", "label": "Web app", "paths": ["web"], "strip": ["src"] },
    { "id": "tests", "label": "Tests", "paths": ["test", "e2e"], "tests": true }
  ],
  "catchAll": { "id": "repo-config", "label": "Repo config" }
}
```

- `repoDir` is the repository's checkout: an absolute path, or one relative to `config.json`.
  `extract.mjs` runs git at its top level, so it works from any directory.
- `repo` (`owner/name`) is used for links to PRs and code on GitHub.
- `root` is the folder holding the code under review, relative to the repository (`.` for all
  of it).
- `containers` are the system's top-level parts, by path prefix under `root`. Folders below
  them become the levels you drill into. `strip` skips a folder that adds no level of its own
  (`web/src`). Mark test-only parts with `tests`. Files no container claims go to `catchAll`.

## review.json

```json
{
  "title": "Acme feedback capture v1",
  "externals": [
    { "id": "ext:app", "label": "Customer's app", "kind": "external", "status": "added", "note": "What changed about it." }
  ],
  "runtime": [
    { "from": "sdk-feedback", "to": "service", "label": "POST /ingest/v1/*", "status": "added" }
  ],
  "tiers": {
    "system": [
      { "label": "Who uses it", "nodes": ["ext:user", "ext:app"] },
      { "label": "Clients", "nodes": ["web", "sdk-feedback"] },
      { "label": "Acme", "nodes": ["service"] }
    ]
  },
  "about": { "service": "What the part is, in a sentence or two." },
  "notes": { "dir:src/sources": { "what": "What changed, plainly.", "why": "Optional: the phase, ADR or reason." } },
  "sequences": [
    {
      "id": "ingest",
      "title": "A user sends feedback",
      "calls": [
        {
          "from": "ext:app", "to": "sdk/feedback/src/index.ts", "label": "submit({ text })", "returns": "resolves once queued",
          "calls": [{ "from": "sdk/feedback/src/index.ts", "to": "sdk/feedback/src/core/queue.ts", "label": "queue.add", "returns": "stored" }]
        }
      ]
    }
  ],
  "findings": [
    { "id": "web-contract", "kind": "refactor", "title": "Short claim", "detail": "Evidence and the suggested change.", "nodes": ["web"] }
  ]
}
```

- **externals**: people and systems outside the code (`kind`: `person`, `external` or `store`),
  with their status in this build. They sit at the top level beside the containers.
- **runtime**: connections at the top level that are not imports (HTTP, SQL, deploys).
- **tiers** (optional, per level): named rows that read top to bottom in dependency order,
  callers above what they call. Give them for the top level and for any level with more than
  about six parts; a level without them gets an automatic layout.
- **about**: what a part is, only where the code does not say. The extractor already takes a
  file's header comment and a folder's README or `index.ts` comment. Write it for the top-level
  parts, externals, and any folder or file `facts.json` has no `about` for.
- **notes**: what changed, for every changed top-level part and module and for the files that
  carry the change. A changed node without a note gets a generated line (files and lines).
- **sequences**: one per new workflow the build introduced, as a call tree. Each call names
  the real caller and callee (file ids, or externals) and the call made; every call below the
  first returns something (`returns`), so the walk-through shows the stack unwinding. Follow
  the success path, and trace every call and return value in the code.
- **findings** (a build's review only): `refactor` (worth doing now), `watch` (fine today; name the trigger) or
  `direction` (a good direction to keep). Each names the nodes it is about. The page shows the
  title only; the detail goes in chat.

## Map a proposal

The `architecture` skill uses the same tools before a build, to show where a proposed change
would live. A third file, `proposal.json`, stands in for the commits. `extract.mjs` adds it to
the code at `base` in memory and writes nothing to the repository.

```json
{
  "add": {
    "src/exports/index.ts": { "about": "Builds an export of a project.", "imports": ["type:src/storage/index.ts"], "packages": ["archiver"] },
    "src/api/routes/post-export.ts": { "about": "The route that starts an export.", "imports": ["src/exports/index.ts"] }
  },
  "change": {
    "src/api/app.ts": { "imports": ["src/api/routes/post-export.ts"], "drops": ["src/api/legacy.ts"] }
  },
  "remove": ["src/api/legacy.ts"]
}
```

- **add**: new files, each with an `about`: what it would do, in a sentence or two. A new
  module's comes from its `index.ts`.
- **change**: existing files likely to change. Give only the imports they gain, and lose
  (`drops`); `{}` if neither.
- Paths and imports are under the root, as in `facts.json`. Write `type:` before an import that
  is only for types. `packages` are new runtime packages.
- Include the tests, routes and migrations the change needs. Follow the names and layout the
  code already uses.

In `config.json`, set `"proposal": "proposal.json"` and `base` to the default branch's commit,
leave out `head`, and use the labels `Today` and `Proposed`. In `review.json`:

- Give **features** instead of findings: `{ "id", "title", "nodes" }`, one per row of the doc's
  "Where each feature would live" table, in its order. `build.mjs` refuses a proposed file no
  feature names (tests aside).
- **sequences** are the change's main flows. Trace the calls that exist today in the code; the
  proposed ones are your intent.
- Write **notes** as what would change ("Would gain…"), not what did.

Then run `extract.mjs` and `build.mjs`, look at the map once at phone width, and publish
`index.html`, `facts.json` and `review.json` as one artifact. It opens on the part the change
adds most to.
