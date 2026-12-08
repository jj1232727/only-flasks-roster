# Only Flasks — Midnight Season 3 roster poll

React + Tailwind on GitHub Pages, backed by one private Google Sheet through Google Apps Script. There is no Supabase account, database server, or Discord OAuth configuration.

## Start Midnight Season 3 on the existing Sheet

**No Apps Script edits or redeployment are needed.** Keep the existing spreadsheet, `Roster` tab, column headers, and `/exec` URL.

1. Arrange a short pause in submissions for the rollover. The unchanged script cannot distinguish old and new season forms; players should close old browser tabs and refresh before submitting again.
2. Duplicate the entire **Roster** tab and give the copy a unique archive name, for example **Archive - Before Midnight S3 - 2026-12-08**. Keep it in the same private spreadsheet. Verify that all response rows and columns, including officer notes, are present in the archive before clearing anything.
3. In the original **Roster** tab, clear only the response contents below row 1. Keep row 1, its exact header order, and the tab name **Roster**. Do not rename columns or clear the archive. This is a one-time rollover: do not repeat it after Season 3 responses begin.
4. Allow the existing 30-second aggregate cache to expire, then refresh the breakdown and verify zero responses. Publish the updated frontend through the existing GitHub Pages workflow and resume submissions once the new version is live.

The new season uses its own browser identity and local breakdown cache. The archive/reset must be completed before opening the new poll: publishing the website alone does not clear the Sheet, and a live backend can still return previous-season data until the reset is done. For a local preview before rollover, build with `VITE_APPS_SCRIPT_URL` empty so saving and live data remain disabled.

The extra-day question is now **Are you interested in splits?** with **Yes / Maybe / No** choices. For compatibility with the unchanged script, answers are stored in the existing `extra_days` column (for example `["Splits: Yes"]`) and as a `Splits: Yes` line in `player_notes`. Officer filters, the response snapshot, and player details read that notes line. Class preferences, attendance, and guild goals remain available. The regional guild goal is T250 US; leadership interest is no longer collected or shown in officer summaries.

Validation: run `npm test` for compatibility with the existing Apps Script, archive/reset behavior using an in-memory Sheet, and browser-cache isolation; run `npm run build` for TypeScript and the production bundle.

## What is public and private

- GitHub Pages contains only the UI and the public Apps Script deployment URL.
- The Google Sheet remains private to its owners.
- Public users can submit and see anonymous aggregate counts.
- The browser creates an invisible random identity token. Apps Script stores only its salted hash, allowing updates from the same browser without asking players for a password or edit code.
- Raid-leader data requires a long admin secret stored in Apps Script properties. It is not committed to GitHub.

This is appropriate for a guild preference poll, but it is not enterprise identity management: names are self-asserted, and anyone can submit a new name. Clearing browser storage or changing devices loses automatic edit access. Use a long random admin secret and share it only with officers.

## One-time Google setup

1. Create a private Google Sheet.
2. Open Extensions → Apps Script.
3. Copy all of [`google-apps-script/Code.gs`](google-apps-script/Code.gs) into the editor.
4. In `setup()`, replace the placeholder with a long random raid-leader secret.
5. Run `setup()` once and approve the requested Sheet permission.
6. Choose Deploy → New deployment → Web app.
7. Set **Execute as** to yourself and **Who has access** to anyone.
8. Deploy and copy the URL ending in `/exec`.

The Sheet must be private. “Anyone” applies to the narrow web-app API, not to the Sheet itself.

When updating Apps Script later, use Deploy → Manage deployments → Edit, select **New version**, and deploy.

## GitHub Pages setup

1. In the repository settings, set Pages → Source to **GitHub Actions**.
2. Under Settings → Secrets and variables → Actions → Variables, add:
   - Name: `VITE_APPS_SCRIPT_URL`
   - Value: the Apps Script `/exec` URL
3. Push to `main`. The included workflow builds and deploys the app.

The Apps Script URL is intentionally a repository variable rather than a secret: every browser must receive it. Security comes from server-side browser-identity hashes and the admin secret.

Ordinary players see only the submission and anonymous breakdown tabs. Raid leaders use `https://YOUR_SITE/?officer=1`; that reveals the raid-leader login screen but still requires the server-validated admin secret.

## Local preview

Copy `.env.example` to `.env.local`, paste the `/exec` URL, then:

```sh
npm install
npm run dev
```

Without `.env.local`, the UI still opens in preview mode but saving and live data are disabled.

## Pre-launch test

- Submit a new response and update it from the same browser.
- Confirm another browser cannot overwrite that Discord name.
- Confirm the public breakdown contains no names.
- Unlock Raid Leaders with the admin secret and save a roster decision.
- Confirm the Sheet is not shared publicly.
