# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security

- **Redis refuses writes when full instead of evicting keys**, so a spent single-use code can never serve again.
- **Invitation and password-reset links stay out of the database and the access logs**: only a hash is stored, and the token follows a `#` in the address. The links already sent keep working.
- **Error reports leave out what a visitor typed**, email addresses and the tokens of emailed links.
- **The QR code that opens a session on a phone** carries its token after a `#`, out of the server logs, and signing in clears what the previous account had read.

### Added

- **Browser errors in Sentry point at the original source line and name the release**; where it is on, the privacy pages say what a report holds.
- **« Accessibilité » in the footer of the public pages** links the operator's statement, from `ACCESSIBILITY_URL`.
- **`/.well-known/security.txt`** tells where to report a vulnerability, from `SUPPORT_EMAIL`.
- **« Nouveau lien » on a pending invitation** replaces its link, which is now shown at creation only.

### Changed

- **Dependencies updated**: React 19, React Router 8, marshmallow 4, gunicorn 27, SQLAlchemy 2.0.59, pyotp 2.12, qrcode 8, TipTap 3.35, Radix UI, SimpleWebAuthn 14, Lucide 1, Framer Motion 15 and the Sentry SDKs.
- **The public API names its fields for good**: `pmr_access`, `?pmr=` and `pmr_count` become `wheelchair_access`, `?wheelchair_access=` and `wheelchair_access_count`, `logo_filename` becomes the full `logo_url`, and `vote_disabled` becomes `voting_disabled`.
- **The compatibility promise covers the public reads**; the other routes serve the dashboard and may change with any release.
- **The dashboard is larger on phones**, and « Petite » joins the text sizes there, public pages included. Signing in keeps the smallest one, to fit the screen.
- **On phones**, dish photos sit inside their coloured box, and a dish name takes two lines before it is cut.
- **Statistics compare whole weeks**, a Monday with Mondays: today is left out of the change, and a week with a closure shows none for its visits.
- **News and closure reminders leave from 8 a.m.**, no longer at midnight.
- **The dish search shows each site's menus as far ahead as its own page does**, no longer thirty days everywhere.
- **The activity log records the chef's note and replacement dishes** of a published menu, and a site's export holds them.
- **A release rolled back starts on the newer database**, whose schema it can read, instead of refusing to start.
- **The deployment example leaves its secrets empty**, so a forgotten one stops the start, and the database pool follows `GUNICORN_THREADS`.

### Removed

- **Menu import options the dashboard never offered**, `.xls` files, which never opened, and the `flask seed-categories` command.
- **`MARIAM_DB_RESET`, `MARIAM_MIGRATION_AUTOSTAMP` and `RESET_PASSWORD_EMAIL`**: no setting can wipe the database any more, and `flask user reset-password` gives the link.

### Fixed

- **A closed day serves nothing**: its menu, if one was published, is no longer announced, rated, found by the search or counted, and a closed site no longer raises an attendance alert.
- **An import no longer guesses a label from part of a word**: "cabillaud" is not organic, nor "spaghetti" pork-free.
- **A damaged or uneven file, a category that groups others or a name too long** gives a clear message instead of failing an import.
- **Moving dishes to another category takes their menus along**, and the category they left can be deleted.
- **The low-rating alert reads the average rating**, and a failed reminder is not sent again to everyone.
- **School holidays end the day before classes resume.**
- **A vote forgets its device the next day**, as the privacy page says, no longer two days later.
- **An account that imported a file can be deleted.**
- **iPhones no longer zoom into a field** when it is touched.
- **« Autour de moi » finds the visitor**: a security header kept the position from our own pages.
- **The dashboard no longer shows the sign-in page when the server fails to answer**: it says so and offers to try again.
- **Changing page in the dashboard during an update** no longer ends on an error screen.
- **The calendar loses no dish**: one added while a menu is being saved stays, and a week read again keeps the changes not saved yet.
- **Leaving with unsaved changes asks first**, by a link, the menu or the browser's back button, in the calendar, the news and the settings.
- **The settings save only what changed**, give a day just added its hours, and say so when they cannot be read.
- **The address search of the settings works again** in production, and its failure no longer blocks saving.
- **The global search opens the right day**, no longer the one before, and understands « août ».
- **Holidays turned into closures** cover the school year chosen, and a creation cut short can resume without doubles.
- **The activity log names every action**, and its search finds them by that name.
- **The dashboard works with a keyboard**: table rows, file drops and address suggestions, and a closed dialog gives the focus back.
- **The public page and the TV screen move to the new day at midnight**, show no menu on a closed day, and no longer say closed on a day opened exceptionally.
- **« Votre avis sur ce menu » leaves the screen** once the visitor has scrolled past the rating card.
- **A public page stays up when its news or suggestions cannot be read**, and a failed search says so.
- **`robots.txt` no longer hides an organization whose address starts with "org".**
- **A dish being edited keeps its unsaved fields** when its photo changes.

## [0.24.0] - 2026-12-21

### Security

- **Sessions live in the database, their token stored only as a hash**: signing out or disabling an account takes effect at once, and losing Redis signs nobody out.

### Added

- **« Appareils connectés » in « Mon compte »**: each signed-in browser with its last activity, to sign out one of them or all the others.
- **Adding or removing a passkey or the authenticator app offers to sign the other devices out.**
- **An email on each new sign-in with a password or a QR code**, with the device and the address; a passkey sign-in stays silent.
- **An administrator signs a member out of every device**, and `flask user end-sessions` does it from the command line, for one account or everyone.
- **« Dernière activité » on the members page**, to the day, to review the accounts still in use; the API gives it as `last_active_on`.

### Changed

- **« Rester connecté » keeps the session 30 days after the last visit, a year at most**, after a passkey or a code; otherwise it ends with the browser. Everyone signs in again once.
- **An account holds 10 sessions at most**: a new one ends the least recently used.
- **« Mon compte » no longer shows the last sign-in**: « Appareils connectés » tells where and when the account is open.

### Removed

- **`POST /v1/auth/refresh` and `JWT_ACCESS_TOKEN_MINUTES`**: one session cookie replaces the access and refresh tokens.
- **`last_login` from the account and the members API**, replaced by `last_active_on`.

## [0.23.1] - 2026-12-09

### Added

- **The TV shows a drawing when there is no menu**: closed, no service today, or the menu still to come with the students' favourite dishes.
- **`GET /v1/orgs/{org}/sites/{site}/favourites` lists a site's crowd favourites.**
- **« Affichage et accessibilité » on the public pages**: theme, high contrast, text size, spacing and font (Atkinson Hyperlegible, OpenDyslexic), kept on the device; « Mon compte » offers the last three.

### Changed

- **The error page shows a drawing, the support's address and the error's reference.**
- **The vote preview in the settings is the students' card itself**, in light or dark like the dashboard.
- **CI runs on Ubuntu 24.04, and the end-to-end tests in Playwright's image**, no longer stalled by the runner's package mirror.
- **News and dish photos are stored at most 2000 and 1200 pixels wide, and every upload is cached for good.**

### Fixed

- **The dashboard no longer sticks on « Une erreur est survenue » after an update**: it reloads once, and the worker refuses damaged files.
- **On a phone, the dashboard scrolls in one place**: the top bar stays, action bars sit above the bottom bar, nothing runs off the right edge.
- **« Écrans TV » counts screens, not page loads**: the most screens on in one day, each known by a random id it keeps.
- **On a day without service, the TV no longer says the menu is not published yet.**
- **« J'ai aimé » stays legible in the dark theme.**

## [0.23.0] - 2026-12-06

### Security

- **React Router 7.18.5**, closing a denial of service and a prototype pollution rated high.

### Added

- **A setup guide in the sidebar**: the steps left to set up a site, in order, each ticked as soon as it is done.
- **ctrl+K opens a command palette**: a dish, a piece of news, a closure or a day, and the usual actions, the next menu first.
- **The calendar counts this week's days without a published menu**, and leads to the closures.
- **A printable poster brings students to the site's page**: an A4 sheet or an A5 table tent, its QR scans counted apart. The API reads `PUBLIC_URL` for the address it prints.
- **The catalogue filters dishes rated, without a photo or not served for a while**, and sorts them by votes, liking and last service; a dish's page lists its last ten services.
- **`RATINGS_WATCH_VOTES`, `RATINGS_FIRST_SIGNAL_VOTES` and `RATINGS_SOLID_VOTES`** set the votes a dish needs to be watched, a first signal, solid.
- **The team receives its alerts as notifications**, from 8:00 to 21:00, on the browsers it turns them on; the switches of « Mon compte » choose which, the bell and the weekly email keep showing them all.
- **The bell counts the alerts not yet seen**, on every device of the account.
- **A dish that runs out records when**: « Épuisé à 12:40 » for the team, « Épuisé depuis 12:40 » on the site's page.
- **Empty pages, the 404 and the 403 show a drawing and the next step**; a search that finds nothing offers to create the dish.
- **The home page searches every restaurant and dish**, typos forgiven, and lists every organization; « Autour de moi » sorts by distance from a position rounded to about a kilometre, never stored.
- **A site's page searches restaurants and dishes**, in its organization or everywhere.
- **« Mes restaurants » keeps a visitor's favourite sites** on the device, with their state and today's dishes.
- **Each site states its formulas**: restaurant, cafétéria, brasserie, point de vente rapide, épicerie, food truck.
- **An unpublished menu says it is coming** and offers to send it as soon as it is out.
- **« Coup de cœur » marks a site's three best liked dishes** on its page, screen and dish search; on for new sites, off for existing ones.
- **`GET /v1/sites` searches and filters every site**, favourites as `site=org/site`; `GET /v1/servings` finds where and when a dish is served over the next 30 days; `GET /v1/orgs/{org}/overview` and `/news` sum up an organization.

### Changed

- **Voting asks about the meal, then the dish**, with daily prompts, a series of meals rated kept on the device and an off-screen reminder.
- **Votes read as the share that liked, not as a mean out of 3**; every dish voted on shows its figure and how far it can be trusted, drawn towards its site's share while votes are few.
- **The satisfaction tab becomes "Avis"**: bars by week past a month, the dishes to watch, the poster to collect more.
- **An organization's page shows each site's state**: open, full or closing soon, what it offers and serves, on a map.
- **Each site chooses when tomorrow's menu reminder starts**, 15:00 by default, where it was 16:00 for all.
- **On a phone, « Plus » replaces the side menu**; a top bar button switches between places.
- **The sidebar groups its pages under Menus and Étudiants**; Réglages gathers settings, team, subscription and activity log.
- **The site's settings have one page per section**, their save bar always in view; the old addresses lead to them.
- **Pages open with their main action and load with their outline**; the title stays in the top bar.
- **`GET /v1/orgs` counts each organization's sites, cities and sites serving now.**
- **The first of the month reads « 1er »**; « Adresse e-mail », « tableau de bord », « Journal d'activité » throughout.

### Removed

- **The satisfaction report's `min_votes` and its comparison of icon sets.**

## [0.22.0] - 2026-11-26

### Security

- **The catalogue's CSV export no longer lets a dish name run as a spreadsheet formula**; re-importing the file restores the name as typed.

### Added

- **`SIGNED_IN_HINT_DOMAIN`**: an open session leaves a data-free cookie on that domain.
- **`flask site` lists, shows, disables and re-enables sites**: a disabled one keeps its data, reads only and sends nothing.
- **`flask site export` and `flask site delete`**: a site's data handed to its client, then deleted with its rows, files and own accounts.
- **A subscription page for each site**, for its admins: period, renewal, references; supervisors see its state on the site's badge. `flask subscription` records it.
- **Site admins hear of a subscription ending undecided**: emails, a dashboard banner, the bell (supervisors too); `flask subscription send-reminder` sends one.
- **`SUPPORT_EMAIL` reaches the pages**, with `STATUS_PAGE_URL` and the operator's documents (`TERMS_URL`, `DPA_URL`, `API_TERMS_URL`, `SOURCE_LICENSE_URL`).

### Changed

- **`VAPID_CONTACT_EMAIL` is required in production once the VAPID keys are set**: no contact is assumed any more.
- **The privacy notices name the operator from `OPERATOR_NAME`**, and leave its host and sub-processors to `LEGAL_NOTICE_URL` and `DPA_URL`.
- **The sign-in page links to the public menus**, in a new tab.
- **`flask site create` and `flask org create` replace `create-site` and `create-org`.**

### Fixed

- **A link to the other host no longer opens a page of raw data.**

## [0.21.0] - 2026-11-22

### Added

- **A release that reaches production is published on GitHub**, with the provenance of its images attached.
- **An account holds a role per site, across organizations**, and may supervise several organizations.
- **An address that has an account can be invited**: it accepts once signed in and keeps its other places.
- **A place switcher in the sidebar** moves between sites and supervisions; sign-in opens the last one.
- **Any admin of a shared account resets its second factors**, and sends its password link by email only.
- **`GET /v1/orgs` lists the active organizations.**
- **The dashboard may take a host of its own**, and former hosts redirect: `DASHBOARD_URL`, `PUBLIC_URL`, `LEGACY_HOSTS`.

### Changed

- **A site holds 200 accounts at most**, pending invitations included.
- **Dashboard addresses name the site or organization** (`/admin/<org>/<site>`, `/org/<org>`); old ones lead home.
- **A site or organization out of the caller's reach answers 404** on every route, where some answered 403.
- **`flask user grant` and `revoke` replace `set-role`**, adding or removing one place at a time.
- **Public pages live at `/<org>` and `/<org>/<site>`**, the TV at `/<org>/<site>/tv`; notifications follow.

### Removed

- **`GET /v1/user` drops `role`, `site` and `organization`**, and a member drops `site`, for `sites`.
- **`/v1/domains`, `BASE_DOMAIN`, `DEFAULT_ORG_SLUG` and `CANONICAL_HOST`**: the path names the organization.
- **`/menu`, `/<site>/menu` and `?mode=tv`**, which only former hosts still redirect.

### Fixed

- **A production deployment moves the `production` branch**: its job fetches the history first.

## [0.20.2] - 2026-11-19

### Security

- **Images take the distribution's security fixes at each build**, ahead of the official base images.
- **Images are signed with their provenance**; a channel tag only ever points at an image this repository built.
- **`server/run.py` no longer starts the Flask debugger** when run directly; `flask run` and gunicorn never did.
- **Workflows pin actions by commit, Dockerfiles base images by digest**; Dependabot waits a week before a release.
- **The proxy runs nginx 1.30.7**, which fixes nine CVEs of November 2026; none is reachable with its configuration.

### Added

- **ZAP's passive scan of staging** after each deploy: a missing security header stops the release.
- **ZAP's weekly active scan of the API**, against a throwaway stack: an injection fails it.
- **Trivy scans the images' system packages**: each pull request that changes a `Dockerfile`, and production weekly.
- **Private vulnerability reporting** from the repository's Security tab, beside the e-mail address.
- **OpenSSF Scorecard**, published at each push to `main` and weekly, with its badge in the README.
- **Continuous delivery**: each merge to `main` deploys to staging; a release goes to production once approved.
- **"Deploy a version"** puts production back on any earlier release, from 0.20.2 on.
- **`MARIAM_PULL_POLICY`**: an instance on a channel tag (`staging`, `production`) pulls it at each deploy.

### Changed

- **The registry keeps the ten latest `main-*` images** of each component; release images are never removed.
- **Dependencies updated**: `webauthn` 3, `flask-smorest` 0.47, vitest 5, jsdom 31, ESLint 10 and Prettier 3.9.

## [0.20.1] - 2026-11-13

### Security

- **The Content-Security-Policy is enforced**; the TV display alone may be framed, by any page.

### Added

- **`flask seed-demo` fills a whole site page**: texts, links, capacity, EGalim, news and a closure; no image.
- **`API_HOSTS`**: hosts the proxy gives to the API alone, whose root then answers JSON rather than a page.
- **A host's home page names its site for search engines**: "<organization> · Mariam".
- **Terms of use of the public API** (`docs/INTEGRATING.md`): code, data, hosted service, identifying yourself.
- **Personal data and paid commitments** in the terms of use of the public API.

### Changed

- **A site page switches days instantly**: it preloads today and tomorrow, then updates its strip on first change.
- **`LICENSE.md` 2.0.0 carries the full terms**: distribution, notices, patents, violations, liability, copyright.

### Removed

- **Unused `restaurants.capacity`, `menu_images` and `is_active` fields.**
- **Inactive news and closures**; migration logs retained files.
- **`COMMERCIAL_LICENSE_TEMPLATE.md`**: commercial use is agreed case by case, at contact@mariam.app.

### Fixed

- **`flask user` finds a site within its organization**: a slug two organizations share asks for `--org`.
- **A redeployment no longer reads as "Organisation introuvable"**: only the API's own answer says so.

## [0.20.0] - 2026-11-01

### Security

- **pyasn1 0.6.5 and follow-redirects 1.16.2**, closing the advisories published against 0.6.4 and 1.16.1.
- **The API sets its own security headers**, whatever proxy stands in front: HSTS, `no-store`, a CSP that loads nothing.
- **Backups are encrypted** before they leave the server, which holds no key able to read or delete them.
- **The visitor's address comes from configured proxies only** (`TRUSTED_PROXIES`, `REAL_IP_HEADER`); a client cannot choose it.
- **The frontend server passes on the visitor's address only when the proxy set it.**
- **Public responses carry no internal field**: no site id or code, event status or closure reminder flags.
- **The vote's device token travels in the `Device-Id` header**, out of the addresses that access logs keep.
- **A menu item goes to a category of its own site**; an item naming another site's category is refused.
- **An import closes only on the site and kind it was opened for.**
- **A site's settings refuse a value outside their rules**, such as an unknown label, instead of ignoring it.
- **A supervisor reads a site's settings and categories but no longer changes them.**
- **Every route open to anyone has its own rate limit**, activation and reset link checks included.
- **A push subscription is named by its endpoint's fingerprint**: the endpoint stays out of addresses and logs.
- **Opening the weekly email's unsubscribe link unsubscribes no one**: the page asks for a click.
- **A TOTP code serves once**, and an account takes ten wrong codes an hour at most, wherever they come from.
- **No TOTP secret is stored before its first code**; a migration clears those never confirmed.
- **A refused passkey answers a fixed sentence**: the WebAuthn library's reason no longer reaches the caller.
- **A site's logo is uploaded:** never an outside address.
- **The session lives in `HttpOnly` cookies**: no script on a page reads a token any more.
- **Each write of a cookie session carries a CSRF token**, signed into the session.
- **An account's passkeys carry a random handle**, no longer its database id.

### Added

- **`BACKUP_HEARTBEAT_URL`**, fetched after each successful backup, so a missing day can raise an alert.
- **`mariam-backup verify`** restores a backup into a scratch database, from any machine with Docker.
- **The public pages are rendered by the server**, each with its title, description, link preview and, for a menu, its JSON-LD.
- **`/tv` and `/<site>/tv`**, the address of the display screen.
- **The API's conventions** in `docs/API.md`, and its specification kept in the repository, checked by CI.
- **`/v1/orgs/{org}/sites/{site}`**, with its menus by date, news, closures and vote: read with no account, from any origin.
- **`GET /v1/domains/{host}`**, the organization a host serves.
- **Each route documents whether it needs a session**; `/v1/docs` takes a token (*Authorize*) for those that do.
- **A site's menus, dishes and imports under `/v1/orgs/{org}/sites/{site}`**: a menu by its date, read by anyone once published and by the site's editors as a draft too.
- **`/v1/holidays/{year}` and `/v1/school-holidays/{year}`.**
- **`/v1/user`, the signed-in account**: profile, preferences, alerts, passkeys, TOTP and password; no site or organization id.
- **A site's settings, categories, news and closures under `/v1/orgs/{org}/sites/{site}`**, drafts included for its editors.
- **Accounts, invitations, audit log and analytics under the site or the organization**, which also serves its pooled dishes.
- **`/unsubscribe/<token>`**, the page the weekly email links to.
- **A site's public page in the API**: tagline, presentation, logo, cover, gallery, access, services and links.
- **"Page publique"** in the dashboard, for a site's admins: presentation, images, access, services, links and menu window.
- **A site's page at `/` or `/<site>`**: the menu of each day of its window, practical information, map and gallery.
- **Every password field can show what was typed.**
- **A site's page shows its maximum capacity**, meals per service, on a dial that turns red when it is reached.
- **"Capacité atteinte" in "Service en cours"**: the site's page and its header say so until the service ends.
- **"Consultations" tells how often the maximum capacity was reached**, and at what time, once it has been.
- **A news item can be pinned**, and tells when it was published.
- **The TV display shows a QR code to the site's page**; "Consultations" counts the visits it brings.
- **A site's page shows its latest news**, pinned first, six at most, dated or not.
- **"Actualités" in the dashboard**: pinned, dated or not, by tab and page, with a summary and a photo.
- **A site's page tells the quality of its products**: EGalim purchases, last 30 days of menus, labels, commitments.
- **"Page publique" records the EGalim figures of each year**, as the annual "ma cantine" report gives them.
- **Each passkey names the password manager that holds it** in "Mon compte", when known.
- **Password managers learn of a deleted passkey or a new name**, in browsers with the Signal API.
- **The public pages follow the system's dark theme**; the TV display stays light.
- **A notifications panel over a site's page**, with every step to turn them on, blocked notifications included.
- **After a sign-in from the phone, a computer offers a passkey of its own**, again two months after a refusal.

### Changed
- **A new instance starts empty**: `flask create-org`, `create-site` and `user invite` set it up.
- **The TV display is redesigned**: server-rendered, fitted to any screen, rotatable by `?rotation`, never stale.
- **`GET S/news` is paged** (`page`, `per_page`, `total_count`), and filters drafts with `status`.
- **Events become news**, whose date is optional; a dated one keeps the calendar, the TV banner and its reminders.

- **API errors follow RFC 9457** (`application/problem+json`), with a stable `code` beside the French `detail`.
- **uv runs Python 3.11** (`server/.python-version`), the version of the images; CI tests on it too.
- **The public pages and the display read the API under `/v1/orgs`**; the frontend server no longer sends `Origin`.
- **Anonymous callers see menus 30 days back and 7 ahead**; public reads answer `304` to a known `ETag`.
- **The catalog is always paginated**, with the `Link` header and `total_count`; batch changes are `batch-delete` and `batch-update`.
- **A menu is one tree of categories**, for its editors as for anyone: the flat `items` list is gone.
- **A site always has an organization and a slug**: the migration refuses a site without them, so check production first.
- **The generated client types make a field with a default optional** in a request body.
- **A category comes after the others** unless told otherwise, and reordering takes one whole level at once.
- **An event's editor always offers its images** and saves their order with the event; without storage, the upload says so.
- **Each site sets how far its menus read ahead and back**, 7 and 30 days by default.
- **Sign-in, activation and reset refusals carry a `code`** (`passkey_only`, `link_expired`…), listed in the specification.
- **`/menu` and `/<site>/menu` redirect for good** to the site's page, query kept.
- **Each page installs its own app**: a site's page under the site's name, the dashboard and the supervision under theirs.
- **The install page guides every browser on a computer**: Chrome and Edge in one click, Safari to the Dock.
- **A session answers `confirmed_for` instead of its tokens**, and `/v1/auth/refresh` answers `204`.
- **`PATCH /v1/user` returns the account**, as `GET /v1/user` does.
- **Sign-in asks for one thing at a time**: the device's passkey first, or the address then the password.
- **An account with passkeys only is offered the authenticator app as a backup.**

- **React Router 7** replaces `react-router-dom` 6; the current page stays visible while the next one loads.
- **The frontend is built by React Router's framework mode**; the build needs Node 22 alongside Bun.
- **The service worker is built by `client/scripts/build-sw.mjs`**, with Workbox, in place of `vite-plugin-pwa`.
- **One loading indicator** across the app, announced to screen readers.
- **The frontend runs a Node server** in place of nginx, on port 3000; `deploy/compose.yaml` keeps nginx in front.
- **`robots.txt` and `sitemap.xml` are answered by the frontend**, for the requested host.
- **Umami needs `UMAMI_SCRIPT_URL`** beside `UMAMI_WEBSITE_ID`, and loads only when both are set.
- **The Content-Security-Policy carries a nonce** and names only the configured third parties; still report-only.
- **The API documentation moves to `/v1/docs`**, with Swagger UI pinned to one version.
- **Backups run at a fixed time**, `BACKUP_TIME` (03:00), and each dump is restored before it is uploaded.
- **The backup image is published** with the others; a server no longer builds it.
- **Postgres 17** for the database, the backup image and CI; a volume created by Postgres 15 needs a dump and restore.
- **`deploy/compose.yaml` requires** `S3_REGION`; backups are off until `BACKUP_S3_BUCKET` is set.
- **`deploy/compose.yaml` publishes no port and names no container**: route the hosts to `proxy`, or publish it in `compose.override.yaml`.
- **The proxy is an image**, `mariam-proxy`, published with the others; the server no longer needs the repository.
- **`MARIAM_TAG` is required**: a deployment runs a named release, never `latest`.
- **"Vos données"** says that backups are encrypted and kept 30 days.
- **"Vos données" and the public privacy notice list every processor**, the network in front of the service included; the data is hosted in France.
- **Logs and command output** reworded, without emoji; the scheduled jobs carry new names.
- **`?mode=tv` redirects to `/tv`**, and a wide screen no longer switches to the display on its own.
- **An unknown site answers 404**, and a page the API cannot serve 503.
- **An editor reads the site's statistics**, as its admin does.

### Removed

- **`flask init-restaurant` and `create-activation-link`**, which the backend ran at each start.
- **The SEO shell and the sitemap served by Flask**, with the `FRONTEND_ORIGIN` setting.
- **The API's `robots.txt`**: every API response carries `X-Robots-Tag: noindex` instead.
- **`BACKUP_INTERVAL_SECONDS` and `BACKUP_RETENTION_DAYS`**: retention belongs to the bucket's lifecycle rules.
- **`deploy/scripts/install.sh`, `init.sh` and `run.sh`**, and `PORT`: `docs/INSTALL.md` gives the compose commands.
- **The proxy's own rate limits**: the API's are the only ones.
- **The `/v1/public/` routes**, replaced by `/v1/orgs`; `<site>/week` served any published week, without bound.
- **`GET /v1/menus/today`, `/v1/menus/tomorrow` and `/v1/restaurant`**, read anonymously by `restaurant_id` and unused.
- **`/v1/menus`, `/v1/catalog` and `/v1/imports`**, which took the site from the session or `X-Restaurant-Id`; `/v1/menus/week` read any site anonymously by `restaurant_id`.
- **Publishing a whole week at once**, which nothing called since the calendar lost its button.
- **`/v1/settings`, `/v1/events`, `/v1/closures` and `/v1/restaurant/calendar-settings`**; the two lists read any site by `restaurant_id`.
- **The `X-Restaurant-Id` header**: a site is named by its address.
- **`GET /v1/events/storage-status`.**
- **An event's or closure's `is_active`**, which no screen set; an inactive one stays hidden.
- **`/v1/users`, `/v1/audit-logs`, `/v1/analytics`, `/v1/org`, `/v1/restaurants` and `/v1/notifications`**, scoped by the session.
- **Site ids**: the API and the supervisor's screens name a site by its slug.
- **A menu's photos**, which no page showed; dishes keep theirs, and a special meal is an event.
- **`/v1/auth/me`, the second factors and password change under `/v1/auth`, `/v1/users/me` and `/v1/inbox`**, moved to `/v1/user`.
- **The `/notifications` page**, replaced by the panel of a site's page.
- **The reader role**, which opened no page.
- **The seating capacity** (`capacity`), which the maximum capacity replaces.

### Fixed
- **The TV display shows in signage players that frame a page**, and an unavailable page retries by itself.
- **The guided tour waits until the account has a second factor**, instead of opening on a page it is leaving.
- **The API starts in seconds on a small server**: its image ships compiled bytecode.
- **A configuration error at startup shows as such**, no longer as a database that does not answer.

- **`deploy/nginx` follows a recreated container** instead of answering 502 until its own restart.
- **`/health/ready` through the proxy** reaches the API instead of the frontend.
- **A menu import's preview names the days in French.**
- **A chef's note over 300 characters is refused** rather than cut.
- **An event with six images can swap one in a single save**, and images just added stay on screen.
- **A visitor subscribes to the notifications of the site they browse**, not to the instance's first site.
- **The supervisors' own actions appear in the organization's audit log.**
- **A TOTP code holds the night the clocks go back**: it was refused for that hour.
- **The service page's preview opens the site's own public page**, in an organization of several sites too.
- **A notification opens its site's page**, on the right day for tomorrow's menu, rather than the list of sites.
- **Each account installs its own dashboard's app**: not the public one on an iPhone, nor "Gestion" for a supervisor.
- **Turning notifications on says why it failed**, rather than an HTTP status in English.
- **Chrome's install offer is no longer lost** when it comes before the page is ready.
- **Clicking a notification no longer takes over an open dashboard tab.**
- **The dashboard installed on an iPhone or a Mac opens signed in**, after a QR code hand-over too.
- **Password managers save a reset or changed password**: its fields now sit in the form they are sent with.

## [0.19.0] - 2026-10-13

### Security

- **Security alerts by email**: an account's holder is told when its password or a second factor changes.

### Added

- **Reopening email**: a site closed for a week or more is reminded of the menus to prepare before it reopens.
- **Password reset from the users page**: an administrator emails a user a reset link.
- **Invitations by email**: an address entered receives the invitation, which names who invites and where.

### Changed

- **The weekly digest pauses** while every site is closed, and after two weeks without a published menu.
- **An address receives at most ten emails of a kind per day.**
- **Emails say what Mariam is**; with `SUPPORT_EMAIL` set they name that contact and replies reach it.
- **A site's name** holds at most 50 characters, and no web or email address.

### Removed

- **`logo_url` in `PUT /v1/settings`**: no interface sent it; a site's logo is no longer writable through the API.

### Fixed

- **Dark theme**: borders, native controls, toasts and chart lines follow it across the dashboard.
- **Notifications on a first visit**: the service worker precaches a tenth of the files it did, so it is ready sooner.

## [0.18.1] - 2026-10-12

### Fixed

- **« Se désabonner » in the weekly digest** led to a path no route serves; the link follows `API_URL` when the API has its own host.
- **« Gérer mes notifications »** opens the account page, and the digest's links follow the role, not the number of sites.
- **`flask create-org`** refuses the subdomains reserved for the platform, such as `mail`.

## [0.18.0] - 2026-10-11

### Security

- **Activation links serve once**, even under concurrent requests: the link is locked while its account is created.
- **A password-reset link can no longer create an account**: activation accepts invitation links only.
- **Email addresses stored lowercase and ASCII-only**, checked by the schemas, the models and the database; sign-in ignores letter case.
- **Supervisors no longer receive site invitation links**: an administrator lists and revokes only the invitations it manages.
- **Sensitive actions ask for a confirmed session**: inviting or deleting a user, second factors, one's profile, the audit log export, the installation QR code. A session alone used to enrol a passkey of its own, or invite an administrator.
- **A session is confirmed for ten minutes by a second factor**, at sign-in or since; nothing extends the window, and the password alone never confirms.
- **Resetting a user's second factor** is refused on one's own account and on the rescue account.
- **The installation QR code hands over what is left of the confirmation**, never more, and opens nothing once the session that showed it has ended.
- **A TOTP secret is stored once its first code is checked**, and travels encrypted until then; generating one used to overwrite the secret in use.
- **WebAuthn challenges, the sign-in TOTP token and session transfers serve once**, decided by a single atomic command.
- **Signing out ends every access token of the session**: one replaced by a refresh stayed valid until it expired.
- **A suspended or deleted account loses its sessions at once**: its tokens are refused, and suspending from the dashboard revokes them.
- **An administrator can no longer rename another account**: `username` is dropped from `PUT /v1/users/<id>`.
- **The activation token enrols a first factor only.**
- **A sign-in begun before the account's sessions were ended no longer finishes.**
- **A passkey-only account changes its password with its passkey**, never the password alone.
- **Guarded routes authenticate before reading the request body**, and the audit export neutralises spreadsheet formulas.
- **Alert preferences are validated on write**: a malformed value could stop the weekly digest for the recipients after its author, which a failing summary no longer does.
- **Push subscriptions are accepted on browser push services only**, over HTTPS and with keys of the standard size: the server posted to whatever address a visitor gave, and stored keys of any size.
- **Werkzeug 3.1.9, Mako 1.4.3, multidict 6.9.1 and prosemirror-view 1.42.5**, closing the advisories published against the versions they replace.


### Added

- **Invitations without an address**: the address is optional and only pre-fills the form, where the invitee enters their own.
- **Revoking an invitation** from the users page: its link stops working at once.
- **Activation form** names the site and the role being joined.
- **« Modifier mon profil »** on the account page, through `PATCH /v1/auth/me`: name and sign-in address, behind a confirmation of identity. A new address, twice a day at most, closes every other session, spends pending reset links and alerts the previous one.
- **« Changer d'appareil »** on the account page moves TOTP to a new phone without an administrator.

### Changed

- **A display name is required at activation**: 2 to 50 letters, spaces, hyphens, apostrophes or periods.
- **`GET /v1/users/invitations`** returns pending invitations only; `POST /v1/users/invite` returns the same object.
- **`X-Step-Up-Token` is gone**: `/v1/auth/step-up/*` return an `access_token`, confirmed for ten minutes, that replaces the caller's.
- **`POST /v1/users/<id>/reset-mfa`** no longer returns an activation link.
- **`POST /v1/auth/step-up/password`** always takes the TOTP code.
- **Security settings on the account page stay blurred behind « Déverrouiller »** until the session is confirmed, and lock again by themselves.
- **On a signed-in route, 401 now speaks of the session alone**: an unconfirmed session, or a wrong password, code or passkey, answers 403.
- **`POST /v1/auth/mfa/setup`** returns an `enrolment_token`, which `/mfa/setup/confirm` takes with the code.
- **`flask user set-email`** ends the sessions, spends pending reset links and alerts the previous address.
- **Outgoing mail gives up after 10 seconds** instead of holding the request on a silent relay.
- **`/admin/securite` and `/org/securite`** renamed `/admin/security` and `/org/security`.
- **Sign-in, activation and invitation forms** drop their placeholders.
- **Passkey errors say what happened**: a device that already holds one for the account, a cancelled prompt, an address that cannot use them.
- **Upgrading**: the migrations stop if an address holds an uppercase letter or a character outside ASCII, and name the rows.
- **`POST /v1/auth/logout`** no longer takes `access_token`.
- **Each alert names its audience**: a supervisor hears of a service running without a menu, traffic, satisfaction, suspicious votes and silent sites; menus to prepare and holidays stay with the site team.
- **« Alerte urgente pendant le service »** is a rule of its own, no longer silenced with « Menu du jour non publié ».

### Removed

- **The stored notification inbox**, which nothing fed any more: `GET /v1/inbox`, `/unread-count`, `PUT /<id>/read`, `PUT /read-all`, `DELETE /<id>`, the `inbox_notifications` table and `NOTIFICATION_RETENTION_DAYS`.

### Fixed

- **Second-factor reset from the dashboard** left the account disabled with a link that activation refused; it now behaves like `flask user reset-2fa`.
- **Accounts disabled by that reset** are re-enabled from « Rôle et accès » or with `flask user enable`.
- **A wrong code on a password-reset link** no longer sends back to the sign-in page.
- **A malformed audit filter, an over-long passkey name, or a push subscription naming an unknown site or platform** no longer answers 500.
- **A supervisor's bell stayed empty**, and its dashboard refreshed the session every 15 seconds: the stored inbox answered 401 to an account without a site.

## [0.17.0] - 2026-10-03

### Security

- **`react-router-dom` 6.30.6**, closing an XSS through open redirect rated high, and **TipTap 3.31.3**, closing two more.
- **PyJWT 2.15.1 and urllib3 2.8.0**, closing the advisories published against 2.13.0 and 2.7.0.
- **Dependency advisories checked in CI**, weekly and on every pull request that changes a manifest or a lockfile: `bun audit` on the frontend, `uv audit` on the backend.
- **`tailwindcss-animate` moved to `devDependencies`**: a build-time plugin was pulling the PostCSS toolchain into the runtime tree.
- **Account takeover through a password-reset link** closed on passkey-only accounts.
- **Password change and reset by passkey** now end the other sessions.
- **`REDIS_URL` required in production**: without it the backend let revoked tokens through and the scheduler silently dropped every traffic count; both now refuse to start.
- **Security headers served by the frontend image**, with a report-only CSP; `nosniff` on the API.

### Added

- **Readiness probe watches the scheduler**: `/health/ready` turns degraded when no traffic-counter flush has succeeded for 15 minutes.
- **Production images built on pull requests** that touch a Dockerfile, an entrypoint, a manifest or a lockfile, so a broken image shows before the release tag.
- **Release candidates**: a `vX.Y.Z-rc.N` tag publishes images under that version only, to test on a staging instance without moving `latest`.
- **Third-party licences** of the frontend bundle at `/licenses/third-party.txt`.

### Changed

- **Deployed images carry their version**: `APP_VERSION` is baked from the image tag, so /health and the UI report the running version automatically.
- `baseUrl` dropped from `tsconfig.json`, unneeded under `moduleResolution: bundler`.
- **`Query.get()` and `datetime.utcnow()` retired** from the backend, ahead of their removal in the next SQLAlchemy and Python majors.
- **`lib/api.ts` split** into one module per domain under `lib/api/`, with session tokens handled by `tokens.ts` alone.
- **Auth routes** split by journey, each documenting its request and response bodies; a malformed body now gets a 422.
- **CI runs what a change touches**: backend and frontend jobs follow `server/` and `client/`, so a documentation change runs nothing; version tags and manual runs still run everything.
- **Inter self-hosted**: no request to Google Fonts; its OFL licence ships at `/licenses/Inter-OFL.txt`.
- **Primary blue `#093EAA` everywhere**, browser theme colour and manifests included.
- **Docker images pinned**: bun and uv no longer follow `latest`.

### Fixed

- **Event descriptions** from the rich text editor showed as raw tags on the public menu; they render now, sanitised server side.
- **Menu assistant** offered no dish on a category holding subcategories; it now walks down to the leaves, which carry them.
- **Passkeys added from the account** now work for passwordless sign-in, like those created at activation.
- **Statistics on « Aujourd'hui »** showed no headline figure: the overview answered a 500 on a single-day period.
- **Week publication** ignored `week_offset` and always published the current week.

## [0.16.1] - 2026-09-22

### Added

- **`flask user` command group** for account administration: `list`, `show`, `invite`, `reset-password`, `reset-2fa`, `set-email`, `set-role`, `enable`, `disable`, `delete`. Every write is audited and a failure exits non-zero; `make user ARGS="…"` wraps it in development.
- **Running version** at the foot of **Mon compte**: interface and server versions, the environment when it is not production, and a button that copies the diagnostic details for support.

### Changed

- **`flask create-invite` and `flask create-password-reset-link`** are replaced by `flask user invite` and `flask user reset-password`, which takes the address as an argument instead of an environment variable.
- **CLI output** is now in English throughout.

### Fixed

- **Unique visitors** answer the selected period: the running day is added to the days already closed instead of replacing the window total, and the estimate reaches the database at every flush rather than only at the nightly close.
- **Audit log access** accepts any second factor: an account whose only method is a passkey was refused.
- **Guided tour**: dismissing a tour is recorded at once and the write is retried, so a closed tour no longer replays when that write is slow or fails.
- **`flask seed-demo`** no longer fails on the audit trail it backfills.

## [0.16.0] - 2026-09-15

### Added

- **Guided tour** on first sign-in: the dashboard, then the catalogue and the statistics on first visit. Replayable from **Mon compte**, and its state follows the account rather than the browser.
- **Second-factor enrolment**: an account left with neither TOTP nor passkey lands on a dedicated page and leaves it only by enabling one.

## [0.15.1] - 2026-09-14

### Fixed

- **Tenant resolution** now uses the request `Origin`, falling back to `Host`, removing the need for `BASE_DOMAIN` / `DEFAULT_ORG_SLUG` workarounds on dedicated API domains.
- **Hostname migration**: `CANONICAL_HOST` redirects users from a retired hostname after clearing the service worker and caches.
- Activation and password-reset links now support multi-origin `FRONTEND_URL` values.

### Changed

- Deployment documentation updated with WebAuthn RP ID requirements, supervisor invite usage, hostname migration steps, and production troubleshooting notes.

## [0.15.0] - 2026-09-14

### Added

- **Multi-tenancy**: new `Organization` entity and `org_admin` (supervisor) role; restaurants gain an `organization_id` and a URL-safe slug. A supervision dashboard at `/org` covers every site of an organization, with its own installable app, cross-site accounts and audit log, and `flask create-org` / `flask create-invite` bootstrap a tenant in production.
- **Multi-tenant public routing** and a slugged public API (`/v1/public/<restaurant>/…`): the tenant is resolved from the request host, a single-site organization serves its menu at the root and a multi-site one lists its sites. Legacy `?restaurant_id=` endpoints kept for compatibility.
- **Analytics dashboard** (`GET /v1/analytics/*`) scoped by role: a site admin sees its own site, a supervisor every site of its organization, on the same screens. Publication, traffic and satisfaction views, filtered by period and sites, with a statistics page in the site dashboard.
- **Public-page telemetry**: anonymous and aggregate-only, no cookie, nothing stored on the device. Counters live in Redis and are flushed every five minutes; unique visitors come from a HyperLogLog over IP and user-agent hashes, salted with a key that rotates daily and is never persisted. Signage screens are reported apart, never as visits.
- **Menu satisfaction vote**: three anonymous levels on the day's published menu, one per device, organization and day, editable until midnight, with an optional follow-up naming the dish eaten. Anti-fraud pairs a server-signed device token with a browser signature kept in Redis for the day only, plus a per-address daily cap sized for a shared campus network (`DEVICE_ID_SECRET`, `VOTE_IP_DAILY_CAP`, `VOTE_DEVICE_MINT_PER_HOUR`).
- **Catalogue selection and bulk actions**: lasso, Ctrl/Cmd-click, Shift-click and a right-click menu, then delete, change category, add or remove labels, or export. CSV export and import round-trip a dish with its category path, labels and certifications.
- **Dish ratings and organization catalogue**: score, breakdown, trend and rank within the category on a dish page, which says why a dish has none; and a read-only org-wide pool with presence, usage, photo coverage and satisfaction per site.
- **Alerts on both dashboards**: tomorrow's menu missing, traffic drop, low satisfaction, vote anomaly, and inactive site for supervisors. Each has a switch and thresholds set by environment (`ALERT_*`).
- **Weekly email digest**, opt-in, on the day and hour of your choosing, with figures written for the reader's role. Plain SMTP (`SMTP_*`), one-click unsubscribe, layout in `app/templates/emails/`.
- **Step-up authentication** (`POST /v1/auth/step-up/…`): a single-use five-minute proof, by passkey or password + TOTP, sent as `X-Step-Up-Token`. Deleting an account now requires it.
- **Privacy notice** at `/privacy`, linked from the public menu, plus a **Vos données** dialog on the account page covering use, retention, sub-processors and security.
- **Server-rendered SEO** for public menu pages: per-restaurant title, description, Open Graph/Twitter tags and Schema.org JSON-LD injected into the shell so link previews and search engines work without running JavaScript. Adds a per-host `sitemap.xml`, updated `robots.txt` and wildcard-host serving.
- **Production readiness**: daily off-site Postgres backups to a dedicated S3 bucket with a `restore.sh` script, error tracking through Sentry, and a `GET /health/ready` probe checking the database and Redis.

### Changed

- **The catalogue is one module for both dashboards**: the same list, filters and dish page for a site admin and a supervisor, cards on mobile and a sortable table on desktop, over a period that bounds services, reviews and score together. A dish page is read-first, edited in place behind a save bar, and comparison moves to a page of its own.
- **Catalogue rules**: a dish hangs from a leaf category, and no two dishes share a name inside one; each refusal names what stands in the way.
- **Production deploys pinned GHCR images** (rollback via `MARIAM_TAG`) instead of building on the server, the push scheduler runs as its own service rather than inside every web worker, and image publishing is gated on the quality suite.
- Redis ships with the deployment (`redis:8-alpine`) instead of a managed service; `REDIS_URL` still accepts a managed instance.
- **Frontend performance**: admin, organization and auth pages load on demand, so a public visitor no longer downloads the admin bundle, and data fetching moved to TanStack Query instead of hand-rolled caches and polling.
- **Dashboard consistency**: both dashboards share one shell, one account page and one set of tables; notification preferences move to the account page and save on the spot; role names and icons come from a single catalog; search tolerates a typo; the settings entry becomes « Mon restaurant ».
- Users are bound to a restaurant or organization at activation.
- Operational tuning: threaded Gunicorn workers and timeouts, rotated container logs, per-service resource limits, nginx security headers, structured JSON logging with a per-request `X-Request-ID`, and opt-in pagination on the users and restaurants lists.

### Removed

- Opening, renaming and deactivating a site (`POST /v1/restaurants`, `PUT /v1/restaurants/<id>`): a new site is a subscription change, handled by the Mariam team with `init-restaurant`.
- Unused frontend dependencies dropped: `usehooks-ts`, `heic2any` (HEIC is now converted server-side), `@tanstack/react-virtual`.

### Fixed

- **Public pages were rate-limited per IP address at a per-visitor budget**, so a campus behind a single NAT address ran out of menu requests at lunchtime. Both nginx and the API now budget a whole site, tunable through `PUBLIC_RATE_LIMIT`.
- Image uploads larger than 1 MB were rejected: nginx `client_max_body_size` is aligned with the 32 MB backend limit.
- **Error boundaries** replace the previous full white-screen on an unexpected UI error, with the error reported to Sentry, and service-worker updates prompt with a toast instead of reloading the page.
- Public pages no longer bounce a visitor to `/login` on a push-notification call, the dark-mode flash is gone, image previews no longer leak object URLs, and the public menu picks its day in Europe/Paris whatever the viewer's timezone.

### Security

- **Multi-tenant isolation enforced** on events, closures, users, settings, audit logs and imports (scoped to the caller's restaurant or organization). Requests are no longer implicitly scoped by a stored "active site", the "first active restaurant" fallback is gone, and cross-tenant access returns 404.
- **A supervisor belongs to no site and manages only its peers**: it invites supervisors only and cannot touch site accounts, in either direction. A migration detaches existing supervisors from their site.
- **Token revocation on credential changes**: password change/reset and MFA reset invalidate all outstanding tokens; changing your own password requires re-login.
- **MFA secrets encrypted at rest** (Fernet, `MFA_ENCRYPTION_KEY`, required in production).
- **Hardened image uploads**: files are decoded and re-encoded through Pillow (rejects fake and polyglot images, strips EXIF) and the content type is derived server-side, not trusted from the client.
- **Stored-XSS fixed** on the public event display, and privilege-escalation guards added on role assignment and cross-scope user reassignment.
- **Login anti-enumeration**: unknown email and wrong password are indistinguishable in message and timing; MFA login tokens are single-use; password reset is limited to 3 per hour.
- **Forwarding headers are rebuilt by nginx** from the connection's real address, so rate limiting keys on the real visitor IP behind Cloudflare; a request reaching the origin directly could otherwise forge it.
- View counting refuses a beacon claiming a foreign origin and caps what one visitor and one address can contribute per site and per day (`TELEMETRY_*_CAP`). Addresses serve those caps alone, hashed with the daily salt, never stored in the clear.
- Audit logs record IP and browser with a configurable retention (`AUDIT_RETENTION_DAYS`, 180 days); notifications use `NOTIFICATION_RETENTION_DAYS` (90 days).
- **Startup guard**: production refuses to boot without `MFA_ENCRYPTION_KEY`, `DATABASE_URL`, S3 credentials or `DEVICE_ID_SECRET`, or when `DEVICE_ID_SECRET` equals `JWT_SECRET_KEY`.
- Backend dependencies updated to close published advisories: gunicorn, Flask, Werkzeug, Flask-CORS, cryptography, PyJWT, marshmallow, urllib3, aiohttp, pyasn1 and idna.
- The development compose file no longer carries credential values; local Web Push keys come from an untracked `.env`.

## [0.13.0] - 2026-07-06

### Added

- **Dish catalog**: new per-restaurant `DishCatalog` entity replacing free-text menu items. Admin page `/admin/catalogue` (grid/list views, search, sort by usage), dish detail page with usage statistics and charts, per-dish image upload, and a quick-add combobox in the menu editor.
- **Dish catalog CSV/Excel import**: bulk-import dishes into a chosen category via a catalogue-page wizard, with dietary tag/certification auto-detection, name normalization, duplicate skipping, and shared CSV parsing in `services/csv_import.py`.
- **Per-menu category substitutions**: substitution dishes defined per menu and category, displayed when an item is out of stock.
- **In-app notification center**: bell popover with unread count, persisted notifications, and real-time live alerts (unpublished menu of the day, active service without a published menu, upcoming public holidays). Per-user notification preferences.
- **Calendar settings**: per-restaurant toggles to display French public holidays and school vacations in the admin calendar.
- **Menu copy to multiple dates**: copy a day's menu to any set of dates via a multi-date picker.
- **Full-page event editor**: dedicated `/admin/events/:id/edit` page with rich-text description (Tiptap).
- **Drag and drop in the week view**: move and reorder menu items across days (dnd-kit).
- **Swipeable rows on mobile admin**: swipe gestures for item actions in the day editor.
- **`flask seed-categories` command** and `make db-seed-categories` shortcut.

### Changed

- **Menu creation onboarding rebuilt**: mobile-first wizard with live preview, optional dish photos, per-category substitutions, strict deduplicated suggestions, and a light publish celebration.
- **Admin layout rebuilt**: collapsible sidebar with persisted state, new shared layout components, and skeleton loading states for the calendar.
- **Menu API shape**: menu items now reference the catalog — responses nest a `dish` object (`dish_id` foreign key) instead of flat `name`/`tags`/`certifications` fields.
- **Toasts centralized**: single `notify` helper (`lib/toast.ts`, backed by sonner) across the admin.
- **Code splitting**: heavy admin pages (catalogue, dish detail, event editor) are lazy-loaded, and public visitors no longer download admin-only dependencies.
- **API reference (`docs/API.md`)**: documents the Dish Catalog, Inbox Notifications, and calendar-settings endpoints; Gallery section removed.
- **Settings page rebuilt**: split into per-tab components (`pages/admin/settings/`) sharing one `useSettingsState` hook.
- **Shared route helpers** centralised in `routes/helpers.py`, removing duplicated copies across blueprints.
- **Production compose** now wires `REDIS_URL`, the WebAuthn variables and `UMAMI_WEBSITE_ID`, and adds a backend `/health` healthcheck.

### Fixed

- **CSV/Excel import**: fixed a 500 on commit - items were still built with the removed `name`/`tags`/`certifications` fields instead of catalog dishes.
- **Daily-menu push notifications**: fixed empty payloads (built from the obsolete item shape) that silently suppressed every push.

### Removed

- **Image gallery**: models, routes, schemas, and admin pages (`GalleryPage`, `GalleryPicker`). Images are now attached to catalog dishes and menus directly.
- **Legacy editors**: `MenuEditor`, `WeeklyPlanner`, `DuplicatePanel`, and `ImportFromDayPanel`, replaced by the new calendar flows.

### Security

- **Multi-tenant scoping on menus**: menu-by-id routes (get/update/publish/unpublish/delete/substitutions) and `GET /menus` are now scoped to the caller's restaurant.
- **Boot-time secret guard**: the app refuses to start outside development with the default `SECRET_KEY`/`JWT_SECRET_KEY`.

### Database

- Migration `bfb39474c140`: creates `dish_catalog` and `category_substitutions`, links `menu_items` to the catalog. ⚠️ **Destructive**: deletes all existing menu items and drops the gallery tables without converting data — back up the database before upgrading in production.
- Migration `d6b24ae95a98`: scopes category substitutions per menu (`menu_id` column and updated unique constraint).
- Migration `ec0cf6a02893`: creates the `inbox_notifications` table.
- Migration `4c83d7dc335a`: adds `notification_preferences` to users and creates `restaurant_calendar_settings`.

## [0.12.0] - 2026-05-07

### Added

- **`flask seed` command**: idempotent upsert of all reference taxonomy data (dietary tags, certifications and their keywords). Replaces the anti-pattern of seeding data inside Alembic migrations.
- **`flask seed-demo` command**: creates a demo restaurant, an admin account without MFA, and a full published week of demo menus (63 dishes across 5 days). Outputs credentials and ready-to-use URLs.
- **`make db-seed` / `make db-demo`**: Makefile shortcuts for the two commands above.
- **pytest infrastructure**: `server/conftest.py` with isolated PostgreSQL test DB, and six test suites covering auth, menus, categories, restaurant settings, users, and the public menu API (46 tests).
- **`server/pyproject.toml`**: replaces `requirements.txt`; production and dev dependencies managed via `uv`. Includes ruff configuration.

### Changed

- **CI build time**: GitHub Actions workflow split into two parallel jobs (`build-backend`, `build-frontend`) and restricted to `linux/amd64` only.
- **Multi-restaurant support for admin routes**: all authenticated backend routes (`/menus/week`, `/settings`, `/settings/categories`, `/events`, `/closures`, etc.) now resolve the restaurant from the authenticated user's `restaurant_id`.
- **Public menu pages accept `?restaurant_id=`**: `MobileMenuDisplay` and `TvMenuDisplay` accept a `restaurantId` prop forwarded from `MenuDisplay`, which reads it from the URL query string.
- **Backend runtime**: Docker images now use `uv` instead of `pip` for dependency installation.

### Removed

- **Icon picker system**: removed `icon-picker.tsx`, `icons-data.ts` (8 335 lines), and all icon-related fields and UI across the admin, TV, and mobile views. Menu categories no longer have an icon field.

### Database

- Migration `55b3b63a2e51`: drops `icon` column from `menu_categories`.

## [0.11.1] - 2026-05-04

### Added

- **Default categories on restaurant creation**: new restaurants now get Entrées, Plat principal (with Protéine and Accompagnement subcategories), and Dessert automatically.

### Changed

- **Category color palette**: replaced green/blue/purple/yellow/teal/slate with indigo/sky/mint/saffron/clay/lilac.

### Database

- Migration `h7c8d9e0f1g2`: renames existing color keys to the new palette; auto-assigns colors to previously uncolored categories.

## [0.11.0] - 2026-05-04

### Added

- **Exceptional closures**: Create, edit, and delete exceptional closure periods from the calendar.
- **Menu onboarding**: Full-screen step-by-step wizard to create a new menu (name -> dietary tags -> next dish).

### Changed

- **Admin calendar interface**: Rebuilt as a unified interface combining menu planning and event management. New calendar views: day, week (inline editing per column), month, and year overview.

### Database

- Migration `a96639e26a02`: creates `exceptional_closures` table (`restaurant_id`, `start_date`, `end_date`, `reason`, `description`).
- Migration `892fe6ef799c`: removes `status` column from `exceptional_closures`.

## [0.10.3] - 2026-04-07

### Added

- **Mobile item card**: dietary tag icons displayed alongside certification logos.
- **shadcn Drawer component**: new `Drawer` built on `vaul` replacing `Sheet` for `MobileItemDetailSheet` (for native swipe-to-close supports).

## [0.10.2] - 2026-04-07

### Changed

- **Mobile menu**: hide "Fermé aujourd'hui" status when no service hours are configured.
- **Mobile menu**: add footer at the bottom of the content area.

## [0.10.1] - 2026-04-07

### Fixed

- **Mobile menu**: "Plat principal" and its subcategories were invisible on mobile in production due to `is_highlighted` hardcoded to `false` in migration `c1d2e3f4a5b6`. Fixed by migration `g6b7c8d9e0f1`.

### Database

- Migration `g6b7c8d9e0f1`: sets `is_highlighted = true` on top-level protected categories (`is_protected = true, parent_id IS NULL`).

## [0.10.0] - 2026-04-07

### Added

- **Mobile menu UI** (full rewrite): `MenuDisplay` is now a thin orchestrator delegating to `TvMenuDisplay` or `MobileMenuDisplay` based on screen width / `?mode=tv`. Ten dedicated mobile components: `MobileHeader`, `MobileMenuDisplay`, `MobileCategorySection`, `MobileHighlightedCategory`, `MobileStandardCategory`, `MobileItemCard`, `MobileItemDetailSheet`, `MobileEventSection`, `MobileChefNote`, `MobileDayToggle`, `MobileMenuSkeleton`.
- **Per-category colors**: Six named colors (green, blue, purple, yellow, teal, slate) stored as `color_key` on `menu_categories`. Public menu display uses `color_key`.
- **Expandable mobile header**: Restaurant info (payment methods, capacity, PMR chip, service hours, contact) behind a collapsible panel.
- **Closed-day message**: When the selected day is outside `service_days`, the UI shows a "restaurant closed" message with the next scheduled opening date.

### Changed

- **Timezone**: All date computations now use `Europe/Paris` instead of UTC. Backend: `paris_today()` / `paris_now()` via `zoneinfo.ZoneInfo`. Frontend: `parisToday()` / `addDays()` via `Intl.DateTimeFormat`. `published_at` timestamps use `datetime.now(timezone.utc)` (replaces deprecated `utcnow()`). Audit log `created_at` serialisation now includes the `+00:00` UTC offset so the frontend displays the correct local time.

### Database

- Migration `f5a6b7c8d9e0`: adds `color_key VARCHAR(30)` to `menu_categories`; existing top-level non-highlighted categories assigned default colors in order.

## [0.9.1] - 2026-04-04

### Security

- **Rate limiting**: use `CF-Connecting-IP` as the authoritative client IP to prevent `X-Forwarded-For` spoofing.
- **Token blacklist**: fail-closed when Redis is configured but unreachable.
- **Intermediate tokens**: `webauthn_pending`, `setup_phase`, and `session_transfer` tokens are now rejected on all regular `@jwt_required()` endpoints.
- **Account activation**: `passkey/setup/begin` and `mfa/verify-setup` require a short-lived `setup_token` (15 min) issued at activation; added dedicated rate limit (5/min) on `mfa/verify-setup`.
- **Frontend**: editor-only pages now enforce `editor`/`admin` role; `reader` accounts are redirected to 403.

### Fixed

- **CORS**: added `PATCH` to allowed methods (stock toggle on the service page was blocked by preflight).

## [0.9.0] - 2026-04-03

### Added

- **Menu categories**: New `menu_categories` DB table replaces the JSON field on `Restaurant`. Supports one level of subcategories (`parent_id` self-referential FK). Default tree: Entrée → Plat principal (Protéines, Accompagnements, Option végétarienne) → Dessert.
- **Menu items**: `category_id` (integer FK) replaces the `category` string slug. New `is_out_of_stock` flag and `replacement_label` text field per item.
- **Category CRUD API**: `GET/POST/PUT/DELETE /v1/settings/categories` with `is_protected` enforcement and reorder endpoint.
- **Restaurant info fields**: `address_label/lat/lon` (BAN-verified), `email`, `phone`, `capacity`, `payment_methods`, `pmr_access` on `restaurants`.
- **Service page** (`/admin/service`): Dedicated real-time service view. Per-item stock toggle, inline item editor (name, tags, replacement label), auto-saving chef's note, and a shortcut to the full MenuEditor.

### Changed

- **Settings page**: New sections for address (BAN autocomplete), contact info, capacity, service hours, PMR accessibility, and accepted payment methods.

### Database

- Migration `c1d2e3f4a5b6`: creates `menu_categories`, migrates `menu_items.category`, migrates `menu_item_images` to FK-based linking, converts `gallery_image_tags.category_id` from VARCHAR to INTEGER, drops `restaurant.menu_categories` JSON column.
- Migration `d2e3f4a5b6c7`: inserts `hot_appetizer` dietary tag.
- Migration `e3f4a5b6c7d8`: adds restaurant info fields; creates `restaurant_service_hours`; drops legacy `address` column.

## [0.8.7] - 2026-04-01

- **Analytics**: Custom Umami events - `menu-tomorrow-view`, `notifications-subscribe/unsubscribe`, `login-success/failure` (with method), `menu-week-publish`, `event-publish`.

## [0.8.6] - 2026-03-30

### Added

- **Analytics**: Umami tracking script injected dynamically from runtime config (`UMAMI_WEBSITE_ID` env var on the frontend container).

## [0.8.5] - 2026-03-25

### Changed

- **Public API (frontend)**: Added a dedicated `publicAxios` client (no JWT interceptor) and moved public menu/event fetches into feature APIs: `menusApi.getToday()`, `menusApi.getTomorrow()`, `eventsApi.getPublic(...)`.

### Fixed

- **Public menu display**: `/menu` now calls `menusApi`/`eventsApi` public endpoints without `Authorization` header, even for logged-in editor/admin sessions, so published events render correctly.

## [0.8.4] - 2026-03-22

### Fixed

- **PWA (admin)**: Manifest fetch handler in Service Worker is now registered before `precacheAndRoute`; manifests excluded from Workbox precache — prevents Workbox from serving the cached public manifest before the dynamic handler can respond.

## [0.8.3] - 2026-03-22

### Fixed

- **PWA (admin)**: Service Worker now intercepts manifest requests and serves `manifest-admin.webmanifest` for admin/editor users (role persisted in CacheStorage). Replaces unreliable inline-script swap that iOS Safari ignored.
- **PWA (admin)**: Post-QR-scan flow now includes an inline passkey registration step before redirecting to the PWA install onboarding.

## [0.8.2] - 2026-03-22

### Added

- **PWA (admin)**: Separate `"Mariam - Gestion"` manifest (`start_url: /admin/menus`) dynamically.
- **Install onboarding**: Full-screen `/admin/install` page shown on first login for admin/editor users, with platform-specific instructions — iOS/Safari steps, native Android prompt, and a desktop QR code with a 5-minute session transfer token for cross-device authentication.
- **Auth**: Server-side logout (`POST /auth/logout`) blacklists both the refresh token and the access token in Redis, preventing any reuse after sign-out.

### Fixed

- **Security**: MFA intermediate tokens (`mfa_pending`) are now explicitly rejected on all protected API endpoints.
- **Security**: Session transfer tokens are now single-use — a second scan within the 5-minute window is rejected.
- **Auth**: MFA intermediate token now has an explicit 10-minute TTL (previously `expires_delta=False`).
- **Auth**: `POST /auth/refresh` now has a dedicated rate limit (10/min).

## [0.8.1] - 2026-03-22

### Fixed

- **Passkeys**: Removed `authenticatorAttachment: platform` constraint (blocked devices without biometrics) and `excludeCredentials` list (blocked Apple devices sharing the same iCloud Keychain passkey).

## [0.8.0] - 2026-03-21

### Added

- **Passkeys (WebAuthn / FIDO2)**
    - Full passkey support as an alternative to TOTP — no dependency on an authenticator app.
    - Account activation via passkey: register a passkey and receive a JWT in one step.
    - Standalone passkey login: discoverable-credential challenge, no email/password required.
    - 2FA invariant enforced server-side and client-side: TOTP cannot be disabled while no passkey is registered, and the last passkey cannot be deleted while TOTP is disabled.
    - New `passkeys` table; new `py_webauthn` backend dependency; new `@simplewebauthn/browser` frontend dependency.

## [0.7.2] - 2026-03-21

### Fixed

- **PWA**: Exclude `config.js` from Workbox precache.

## [0.7.1] - 2026-03-21

### Fixed

- **PWA**: Force page reload when a new Service Worker activates : prevents stale JS bundles from calling outdated API endpoints after a deployment.

## [0.7.0] - 2026-03-20

### Added

- **Sidebar**: Pulsing dot on "Événements" nav item when a published event is scheduled for today.

### Changed

- **API routes**: Refactored server routes into dedicated modules — `audit.py`, `imports.py`, `restaurant.py`, `taxonomy.py`, `users.py` — replacing the monolithic route files for improved maintainability and separation of concerns.

### Fixed

- **API robustness**: Added null-guard (`or {}`) after all `request.get_json()` calls in reorder-images, chef-note, sync-item-images (menus), and tag endpoints (gallery) — a missing or malformed JSON body now returns 400 instead of crashing with 500.
- **Audit**: `start_date`/`end_date` filter parameters now silently ignore invalid ISO format values instead of raising an unhandled `ValueError` (500).

## [0.6.1] - 2026-03-05

### Added
- **Menu drawer**: Unpublish and delete actions; dirty-state detection with contextual button labels; unsaved-changes close guard.
- **Events**: Whole event card is now clickable to open the detail overlay (today + upcoming).
- **Certifications**: Badge click on public menu : popover with details (category, guarantee, issuer, jurisdiction).

### Changed
- **MSC certification**: Updated SVG logo.

## [0.6.0] - 2026-02-26

### Added
- **Password Reset**: Password reset feature for production (serverless).
- **Sidebar Help Button**: "Besoin d'aide ?" link to official docs in admin sidebar.

### Changed

- **Taxonomy**: Full database normalization of dietary tags and certifications.
    - 17 dietary tags across 4 categories (Régime, Allergènes, Préparation, Goût) with Lucide icons.
    - 11 official certifications across 2 categories (public labels, private labels) with SVG logos.
    - Keyword-based auto-detection for CSV imports (DB-driven, no more hardcoded lists).
    - Registry file (`server/app/data/taxonomy.py`) as single source of truth.
- **Public Taxonomy API**: `GET /api/public/taxonomy` returns all tag/cert categories with nested objects.

### Removed

- Legacy `is_vegetarian`, `is_halal`, `is_pork_free`, `allergens` columns from `menu_items`.
- Legacy `dietary_tags`, `certifications` JSON columns from `restaurants`.
- Hardcoded `DEFAULT_DIETARY_TAGS`, `DEFAULT_CERTIFICATIONS` from frontend constants.

### Database

- Migration `a2b3c4d5e6f7`: 6 reference tables + 4 junction tables, seed data, drop legacy columns.
- Migration `b3c4d5e6f7a9`: `tags_customized` flag on `restaurants`.

## [0.5.2] - 2026-02-23

### Fixed

- NotificationsPage: removed unused imports (`detectPlatform`, `Platform` type).

## [0.5.1] - 2026-02-23

### Fixed

- PWA install button on Android/Desktop: only shows when browser provides the install prompt; properly awaits user choice.
- TypeScript: removed invalid generic type `Uint8Array<ArrayBuffer>` and unused imports.

## [0.5.0] - 2026-02-23

### Added

- **Push Notifications**: Web Push via VAPID (RFC 8030). Public `/notifications` page to subscribe, configure preferences, and send test notifications. Per-user scheduling for daily menu and event reminders (J-7 and J-1). Automatic cleanup of expired subscriptions and orphan detection.
- **Service Worker**: Dual architecture (minimal classic JS for dev, Workbox injectManifest for prod). HTTPS dev support via mkcert auto-detection.
- **Scheduler**: APScheduler cron (every minute) with Redis distributed lock for multi-instance safety.
- **Database**: New `push_subscriptions` table with endpoint indexes; `notified_7d`/`notified_1d` flags on events.

### Changed

- Nginx caching: Service Worker JS files are no-cache; hashed assets in `assets/` remain immutable (1 year).

## [0.4.1] 2026-02-20

### Added

- **Rate Limiting**: Redis-backed API rate limiting (Upstash in prod, in-memory fallback in dev). Per-route rate limits. Nginx-level rate limiting as defense-in-depth.

### Changed

- `robots.txt`: allow crawling of `/menu`, `/api/v1/`, `/api/public/` for search engines and AI agents. Internal routes remain blocked.
- Centralized `get_client_ip()` into `security.py` (removed duplicates across route files).

## [0.4.0] - 2026-02-19

### Added

- **Events**
    - Full event management system (create, edit, publish, archive).
    - Customizable color per event with preset palette and free color picker.
    - Upload 1 to 6 images per event with drag-to-reorder support.
    - TV display: day-of banner with image carousel, rotating footer for upcoming events.
    - Mobile display: event card with detail overlay.

- **Image Gallery**
    - Centralized gallery to store and reuse dish photos across menus.
    - Search and filters (automatic tagging by dish name and category) in the admin interface.
    - Gallery picker integrated into the menu editor to attach photos to dishes.

- **Menu Photos & Chef's Note**
    - Direct per-item photo upload in the menu editor.
    - Configurable chef's note per menu.

- **S3 Storage**
    - S3-compatible storage service.
    - Image upload, deletion, and validation with unique key generation.
    - HEIC/HEIF support: automatic conversion to JPEG on the server.

## [0.3.8] - 2026-02-03

### Fixed
- Handled databases with an empty `alembic_version` when autostamping.

## [0.3.7] - 2026-02-03

### Fixed
- Fixed production migration script import path.

## [0.3.6] - 2026-02-03

### Fixed
- Serialized production DB migrations with an advisory lock and safe bootstrap/reset handling.

## [0.3.5] - 2026-02-03

### Added
- Initial database migration for the current schema.

### Changed
- Improved public menu loading UX with delayed skeleton, retry window, and 20s public API timeouts.

### Fixed
- Added accessible labels to admin week navigation buttons.

## [0.3.4] - 2026-01-08

### Added
- Runtime environment variable configuration for frontend (`API_URL`).
- Multi-origin CORS support for backend.

## [0.3.3] - 2026-01-07

### Fixed
- Fixed serverless deployment crash caused by `db.create_all()` running at import time.

## [0.3.2] - 2026-01-07

### Added
- SQLAlchemy connection pool settings optimized for serverless databases.
- Automatic database initialization on container startup.

## [0.3.1] - 2026-01-07

### Fixed
- Fixed missing `package.json` version update in client.
- Fixed Docker publish workflow (multi-arch support, corrected summary).

## [0.3.0] - 2026-01-06

### Added

- **CI/CD**
    - GitHub Actions workflow for automatic Docker image builds on version tags.

- **CSV/Excel Menu Import**
    - New wizard to import menus from CSV or Excel files.
    - Automatic column mapping and diet tag detection (Vegetarian, Halal, Bio, etc.).
    - Smart duplicate handling (Skip, Replace, Merge) and preview mode.

- **Error Handling**
    - New `InlineError` component with auto-detection of network, server, and permission errors.
    - 10-second timeout on all API requests to prevent infinite loading states.
    - New UI for 404 (Not Found) and 403 (Forbidden) pages.

### Fixed

- **CSV Import**: Replaced in-memory file cache with database-backed `ImportSession` model to fix 404 errors in multi-worker Gunicorn production environments.

### Changed

- **Production Entrypoint**
    - Adjusted Gunicorn worker count (4 to 2) to match production capacity and deployment requirements.

## [0.2.0] - 2025-12-30

### Added

- **User Account Page**
    - New "Mon Compte" page accessible from the user dropdown menu.
    - Password change with security validation.
    - Account information display (email, role, MFA status).

- **Branding & Logo**
    - Custom logo in the admin dashboard navigation bar and on public pages.
    - Theme-adaptive logo (light/dark mode support).

- **Favicons & PWA**
    - SVG favicons with automatic browser dark mode support (fallback .ico for legacy browser compatibility).
    - Complete PWA configuration: installable on home screen (iOS, Android, Windows).

- **Developer API (v1)**: Public API at `/api/v1/menus` and `/api/v1/restaurant` with Swagger documentation at `/api/v1/docs`.

- **Deployment**: Automatic database updates to ensure reliability during upgrades.

### Changed

- **Dark Theme**
    - Fixed text visibility issues in dark mode across the entire dashboard.
    - Harmonized colors on all admin pages.

### Technical

- Automatic database migrations during version upgrades.

## [0.1.0] - 2025-12-24

### Added

- **Authentication & Security**
    - Multi-Factor Authentication (MFA/TOTP) for all admin accounts.
    - Secure password hashing and strength validation.
    - Audit logging for sensitive actions (login, settings changes, user management).
    - Activation link system for initial admin setup.

- **Admin Interface**
    - Weekly Menu Planner with drag-and-drop capabilities.
    - Restaurant Settings dashboard (categories, service days, dietary tags).
    - User Management system (invite, role management).
    - Responsive "Drawer" layout for menu editing.

- **Public Display**
    - **TV Mode**: Specialized horizontal interface for large screens, non-scrollable, with auto-hiding controls (Zoom, Rotate).
    - **Mobile Mode**: Responsive view for students/staff on smartphones.
    - "Tomorrow's Menu" fixed footer in TV mode.
    - Automatic mode detection based on screen width + `?mode=tv` override.

- **Infrastructure**
    - Docker Compose setup for Development and Production.
    - Nginx configuration for production deployment.
    - Deployment scripts (`install.sh`, `run.sh`, `init.sh`).

- **Legal**
    - Implementation of **MARIAM Source Available License** (Dual-licensing model).
    - Educational institutions (University Restaurants) explicitly categorized as Commercial Use.
