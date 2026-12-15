# Developing Connect Four

## Running locally

The game uses ES modules, so it has to be served over HTTP rather than opened as a file. `npm start` fetches the shared platform files the first time, then serves the folder on http://localhost:5173/. `npm test` checks that every page, script, icon and service-worker entry points at a file that exists and that no fetched file was edited.

## The shared platform

Anything both board games (and the rest of the arcade) use lives in [arcade-platform](https://github.com/gabriellongshaw/arcade-platform), not here: the account menu and sign-in, the modal, multiplayer, confetti, QR scanner, back button, theme, page transition, version label and bot-difficulty page, the font, the 404 page and the release, check and serve scripts. Every deploy runs `npm run build`, which fetches them; they are listed in the generated block of `.gitignore` and recorded in `platform.lock.json`, so they are not committed. `platform.json` chooses the release (`"ref": "latest"`). To change one of them, change it in the platform repo. `npm run platform -- --from ../arcade-platform` uses a local checkout while working on both. Deploying needs a build step (`vercel.json` runs `npm run build`).

Online rooms still use this game's own Firebase project (`assets/js/core/firebase.js`); only sign-in uses the arcade's shared project.

## Releases

Releases are automatic. Every push to `main` runs `.github/workflows/release.yml`, which fetches the platform and runs `scripts/platform/release.mjs` (name and repository come from `release.json`):

- It finds the latest `v*` tag and reads the conventional commits since it.
- `feat` bumps the minor version, `fix` and `perf` bump the patch, and `!` or a `BREAKING CHANGE` footer bumps the major. Other types alone do not release.
- It creates the tag and a GitHub Release with notes grouped into features, fixes and maintenance.

After a release the workflow also commits `version.json` (with `[skip release]`). Every page reads it and shows the version: the home screen adds a link to the release after "Source Code", and every other page shows "Connect Four vX.Y.Z" at the bottom. If the branch blocks direct pushes from Actions, that step is skipped and the label keeps the last version.

If a release commit is undone, amended or force pushed, the next push moves the existing tag to the new commit and updates its release in place instead of making another version. Add `[skip release]` to a commit message to stop a push from releasing.

The workflow can also be run by hand from the Actions tab with a mode: `release`, `dry-run` (prints the next version and notes only), `backfill` (creates releases with notes for existing tags that have none, using the titles in `release-titles.json`) or `refresh` (rewrites the notes and titles of existing releases).

No setup is needed beyond the default `GITHUB_TOKEN`. Locally, `GITHUB_REPOSITORY=gabriellongshaw/connectfour node scripts/platform/release.mjs --dry` shows what the next release would be.

## Structure

- `index.html` — home screen
- `offline/`, `bot/`, `online/` — the three game modes
- `assets/js/core/` — Firebase loader, icons, utilities (theme, page transitions and the service-worker registration come from the platform)
- `assets/js/components/` — the board (confetti, modal, back button, QR scanner and version label come from the platform)
- `assets/js/modes/` — game logic for each mode
- `assets/js/pages/` — page entry points
- `scripts/platform.mjs` — fetches the platform; `scripts/platform/` is the fetched release, check and serve tools
- `platform.json`, `platform.lock.json`, `release.json`, `release-titles.json` — platform choice, what was fetched, release settings
- `.github/workflows/` — release workflow
- `version.json` — current version, written by the release workflow