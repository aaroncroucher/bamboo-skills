# Setup

What bamboo needs beyond installing the plugin (see [README.md](README.md) for that).

## GitHub MCP connector

The `bamboo:pr` skill opens and merges PRs with the GitHub MCP server's tools
(`mcp__github__create_pull_request`, `mcp__github__merge_pull_request`, …). The
plugin's hooks block every other way to merge, so without these tools an agent can
open nothing and merge nothing. Cloud sessions don't include them: add GitHub's MCP
server as a connector on your claude.ai account, once. It then loads in every new
session, cloud or app.

It takes two parts: an OAuth app on GitHub, then the connector in Claude.

### 1. Register an OAuth app on GitHub

Go to GitHub → your profile picture → **Settings** → **Developer settings** →
**OAuth Apps** → **New OAuth App** (or straight to
<https://github.com/settings/applications/new>).

| Field | Enter |
| --- | --- |
| Application name | Anything, e.g. `Claude connector` |
| Homepage URL | `https://claude.ai` |
| Application description | Optional |
| Authorization callback URL | `https://claude.ai/api/mcp/auth_callback` |
| Enable Device Flow | Leave unticked |

Click **Register application**. On the app's page, copy the **Client ID**, then click
**Generate a new client secret** and copy the secret. GitHub shows it only once.

### 2. Add the connector in Claude

In claude.ai, open the plugins and connectors page
(<https://claude.ai/customize/connectors>) and search for `github`. Pick
**github — Connector**, not **GitHub — Built-in integration** (that one is the
repository access sessions use to clone and push, and adds no MCP tools). It opens
**Add custom connector** with the name and URL filled in.

| Setting | Choose |
| --- | --- |
| Name | `github`, exactly. Tool names come from it, and bamboo calls `mcp__github__…` |
| URL | `https://api.githubcopilot.com/mcp/` |
| Authentication | **Sign in now** |
| OAuth client | **Use your own OAuth client** |
| OAuth client ID | The Client ID from step 1 |
| OAuth client secret | The secret from step 1. GitHub needs it, despite the "leave blank" hint |
| Request headers | None |

Save, then sign in to GitHub when asked and authorise the app. If your repositories
belong to an organization, grant the app access to it there too (an organization
can require an owner to approve OAuth apps).

### 3. Check it

Start a **new** session (connectors load when a session starts) and ask:
"Is `mcp__github__merge_pull_request` in your tools?"

### If it goes wrong

- **GitHub says the redirect URI doesn't match.** The callback URL in step 1 is
  wrong. The address of GitHub's error page holds the one Claude sent, in
  `redirect_uri=…` (URL-encoded: `%3A` is `:`, `%2F` is `/`). Put it in the OAuth
  app's **Authorization callback URL** and connect again.
- **The tools don't appear.** Check the connector's name is `github`, and that the
  session started after you connected it.
- **A merge is blocked.** That's the merge guard; its message names what's missing
  (checks, review threads, the `code-reviewed` label, or `expectedHeadSha`).

## Merging outside cloud sessions

The merge guard reads review threads from an endpoint that only Claude Code cloud
sessions serve, and checks the PR with `gh api`. Elsewhere (the desktop app's local
sessions, a local CLI) it can't check, so it blocks every merge: merge those PRs on
GitHub instead.
