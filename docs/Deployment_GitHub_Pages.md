# GitHub Pages Deployment

Target:

- Owner: GitHub organization `syorpass` (owned by the maintainer's account)
- Repository: `syorpass.github.io`
- Visibility: public
- Publisher: GitHub Actions (`.github/workflows/pages.yml`)
- Artifact path: `app/`
- URL: `https://syorpass.github.io/`

Before 2026-12 the app lived at `zenon-dev98/csc-practice-reviewer`, served at
`https://zenon-dev98.github.io/csc-practice-reviewer/`. GitHub does not redirect Pages
addresses after a transfer or rename, so the old address is kept alive by a separate
repository with the same old name that serves only `redirect/index.html` and
`redirect/404.html`. Those pages forward to the same page on the new site and keep the
query and `#hash`, so old challenge links, bookmarks and auth email links still land.

App code needs no change for the move: sign-in, password reset, Google and share links
are built from `location`, and no asset uses an absolute path.

## Moving to syorpass.github.io (one-time, in order)

Do A before B so sign-in never breaks.

A. Allow the new address first (nothing changes for users yet)

1. Supabase > Authentication > URL Configuration > Redirect URLs: add
   `https://syorpass.github.io/**`. Keep the old entry. Leave Site URL for now.
2. Cloudflare Turnstile > the Syorpass widget > Hostnames: add `syorpass.github.io`.
   Keep `zenon-dev98.github.io`.

B. Move the repository

3. Optional: tell players to finish or submit open attempts. Browser storage belongs
   to the site's origin. Unsynced drafts and guest sessions saved at
   `zenon-dev98.github.io` stay there and do not follow to `syorpass.github.io`.
   Signed-in players' cloud data is unaffected.
4. Create the free organization `syorpass` (github.com > + > New organization > Free).
5. `zenon-dev98/csc-practice-reviewer` > Settings > General > Danger Zone > Transfer >
   `syorpass`.
6. In `syorpass/csc-practice-reviewer` > Settings > General: rename it to
   `syorpass.github.io`.
7. Settings > Secrets and variables > Actions: check that `SUPABASE_URL`,
   `SUPABASE_PUBLISHABLE_KEY` (secrets) and `TURNSTILE_SITE_KEY` (variable) are still
   there. Re-add any that are missing.
8. Settings > Pages > Source: GitHub Actions. Then Actions > "Deploy static app to
   GitHub Pages" > Run workflow on `main`.
9. Open `https://syorpass.github.io/`: sign in with email, with Google, as a guest, and
   send a password reset.
10. Each local clone: `git remote set-url origin https://github.com/syorpass/syorpass.github.io.git`

C. Keep the old address working

11. Create a new public repository `zenon-dev98/csc-practice-reviewer`. This ends
    GitHub's git redirect from the old repo name, so do step 10 first. Upload
    `redirect/index.html` and `redirect/404.html` to its root. Settings > Pages >
    Deploy from a branch > `main` / root. Check that an old link such as
    `https://zenon-dev98.github.io/csc-practice-reviewer/privacy.html` lands on the
    new site.
12. Supabase > URL Configuration > Site URL: `https://syorpass.github.io/`.
13. Google Cloud > OAuth consent screen (Branding): set the home page and privacy
    policy links to `https://syorpass.github.io/` and
    `https://syorpass.github.io/privacy.html`. The OAuth client's redirect URI is the
    Supabase callback and does not change.
14. After a few weeks: remove the old Supabase redirect URL and the old Turnstile
    hostname. The redirect repository can stay indefinitely.
