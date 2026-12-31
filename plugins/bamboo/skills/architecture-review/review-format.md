# Review files

Three files make one review. `facts.json` comes from `extract.mjs` and git alone. You write
`config.json` before extracting and `review.json` after. `build.mjs` works them into `page/`,
the folder to publish. What a project says the same way every time goes in its own view file
(see "The project's view"). Node ids are what `facts.json` uses:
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

- Any key can come from the project's view file instead; `config.json` wins where both have it.
- `view` is the view file's path in the repository, if it isn't `bamboo/architecture-view.md`.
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
    "dir:src/sources": [
      { "label": "Way in", "nodes": ["src/sources/routes.ts"] },
      { "label": "Work", "nodes": ["src/sources/service.ts", "src/sources/keys.ts"] }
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
- **tiers** (optional, for a level inside a part): named rows that read top to bottom in
  dependency order, callers above what they call. Give them for any level with more than about
  six parts; a level without them gets an automatic layout. The main map uses `map` instead.
- **map** (optional): the main map, for this review only. Normally leave it out: it comes from
  the project's view, or is drawn from the code.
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

## The main map

The main map is made of areas that are always open, so what each part holds shows without
opening anything. A first tap on a box lights the arrows going in and out of it, coloured by
direction; a second tap opens it.

With nothing said, `build.mjs` draws it from the code: people at the top, each part an area, a
folder made mostly of folders an area inside that, stores and tests at the end. Parts too big to
show whole stay shut.

## The project's view

A project that wants something else keeps it in its own repository, in
`bamboo/architecture-view.md`. Nothing about a project goes in this skill. The file holds words
for the agent (what to show first, what to call things, how to make data only this project has)
and, optionally, one `json` block, which the tools read:

```json
{
  "config": {
    "root": ".",
    "containers": [{ "id": "service", "label": "Service", "paths": ["src"] }]
  },
  "externals": [{ "id": "ext:db", "label": "Database", "kind": "store" }],
  "runtime": [{ "from": "dir:src/storage", "to": "ext:db", "label": "SQL" }],
  "about": { "service": "The API and everything behind it." },
  "map": {
    "quiet": ["src/api/app.ts"],
    "portrait": {
      "col": [
        { "area": "service", "label": "Acme", "body": { "row": ["dir:src/api", "dir:src/storage", "dir:src/reports"] } },
        { "area": "area:stores", "label": "Stored in", "body": "ext:db", "plain": true }
      ]
    },
    "landscape": {
      "row": [
        { "area": "service", "label": "Acme", "body": { "col": ["dir:src/api", "dir:src/storage", "dir:src/reports"] } },
        { "area": "area:stores", "label": "Stored in", "body": "ext:db", "plain": true }
      ]
    }
  }
}
```

- **config**: the parts of `config.json` that don't change between reviews.
- **externals**, **runtime** and **about**: as in `review.json`, without `status`. A review adds
  to them, and need give only an `id` (or `from` and `to`) and what is different this time.
- **map**: rows, columns and areas, once for a phone (`portrait`) and once for a wide screen
  (`landscape`). An area is a real folder or part (its id), or a group that exists only on the map
  (`area:` and a name). `plain` leaves out a group's frame. To put a box on the map, make the
  folder it is in an area too; `build.mjs` refuses one that would not show. `quiet` names files that wire everything
  together, whose arrows show only when tapped.
- The code moves on after the file is written. A new part joins its folder's area by itself, and
  `build.mjs` names any part that has gone, to take out of the file.

## Interfaces

A proposal may carry the drafted interfaces between modules: every signature others use that is
new or changes. The page lists them and shows each on the box it belongs to.

Draft them as real code, in a copy of the repository in your scratchpad, with stand-ins for the
code behind them, and type-check that copy if the language allows. Set `"draft"` in `config.json`
to the copy's path. Then `review.json` takes:

```json
{
  "interfaces": {
    "cards": [
      {
        "id": "export",
        "at": "dir:src/exports",
        "title": "Starting an export",
        "what": "Two or three plain sentences: what it is for, and an example if that isn't obvious.",
        "users": [["dir:src/api", "when someone asks for one"]],
        "uses": [["dir:src/storage", "to read the project"]],
        "calls": [{ "name": "start", "takes": "a project's id", "does": "Starts an export of it", "returns": "a promise of the export's id" }],
        "code": ["src/exports/interface.ts#Exports", { "name": "POST /exports", "diff": "+ takes project_id" }]
      }
    ],
    "unshown": ["src/exports/interface.ts#Internal"],
    "offers": { "dir:src/exports": [{ "group": "exports", "calls": [{ "name": "start", "params": "project_id", "usedBy": ["api"] }] }] }
  }
}
```

- **code**: `file#name` is read from the draft and compared with the code at `base`. It finds a
  top-level declaration by its indentation, so the code must be formatted, and leaves out a
  function's body. A declaration the draft no longer has is shown as removed. Write a `diff` by hand
  for what isn't a declaration, such as a route.
- **calls**: the first shows while the card is closed, so give the one that matters most. Say
  what goes in and comes out in plain words ("a promise of a list of projects"), not types. A
  shape that isn't a call has `does` and `holds`.
- **kind**: leave it out for something others *use*. Put `"define"` on something others *supply*
  and this module reads, such as a hook, a plug-in or a declared setting. Its calls say `who`
  defines it, what each `says`, and `when` it is used, and its `what` gives one worked example.
  The page lists the two kinds apart: mixed together, a reader takes the second for calls they
  have to make.
- **unshown**: changed exports deliberately left off. In TypeScript or JavaScript, `build.mjs`
  refuses any other change it finds in the files the cards name.
- **offers** (optional): everything a module offers, not only what changes, where the project has a
  way to list it. Its view file says how.

`build.mjs` also writes `interfaces.md`, the same cards as markdown for the architecture docs
folder. Change the cards, never that file.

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

- Give **interfaces** (above) if the change adds or changes any between modules.

Then run `extract.mjs` and `build.mjs`, look at the map once at phone width, and publish the three
files in `page/` as one artifact.
