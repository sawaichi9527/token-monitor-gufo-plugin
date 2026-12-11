# Publishing & maintenance notes

## Custom catalog

This repo doubles as a self-hosted Token Monitor catalog:

- Catalog URL: `https://raw.githubusercontent.com/sawaichi9527/token-monitor-gufo-plugin/main/catalog.json`
- Package URL: `https://raw.githubusercontent.com/sawaichi9527/token-monitor-gufo-plugin/main/dist/gufo-monitor-<version>.tmplugin`

Add the catalog URL in Token Monitor via Settings → Plugins → Discover → More actions → Custom catalog sources.

## Release procedure

1. Update `plugin/` (bump `version` in `manifest.json`; settings schema bumps need a `migrations` entry when field ids change).
2. Build the package with a Token Monitor checkout (needs `npm install --no-save --ignore-scripts semver` once in the checkout):
   ```sh
   node <token-monitor>/scripts/build-plugin-package.js plugin dist/gufo-monitor-<version>.tmplugin
   ```
   The builder validates and prints the SHA-256.
3. Update `catalog.json`: add a `versions[]` entry (version, types, url, sha256 from the builder, engines, changelog one-liner). Published packages are immutable — bump the version for any byte change.
4. Update `CHANGELOG*.md` (six locales) and the READMEs if behavior changed.
5. Commit and push. The App picks the update up from the catalog on its next refresh.

## Push toolchain (sandboxed Windows workspaces)

Git for Windows spawns ssh through its bundled Cygwin ssh, which fails under some sandbox policies ("couldn't create signal pipe"). Workaround used here:

- `sshwrap.cmd` calling `C:\Windows\System32\OpenSSH\ssh.exe` with the deploy key and `UserKnownHostsFile`;
- `GIT_SSH=C:\workspace\research-study\sshwrap.cmd` (GIT_SSH is executed directly, without a shell);
- deploy key at `.ssh/id_github_deploy`, host keys pinned in `.ssh/known_hosts_gh`.

## Community repo PR (optional, not required)

`community-pr/` holds everything needed to propose this plugin to
Javis603/token-monitor-plugins: `PR_BODY.md`, `common.mjs.diff` (registers the id),
and a ready `plugins/gufo-monitor/` tree (six-locale READMEs/CHANGELOGs included).