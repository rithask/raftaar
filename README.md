# Raftaar

Self-hosted log for your vehicles: fill-ups and mileage, services and reminders, upgrades and accessories,
and papers (insurance, PUC, RC, road tax, licence) with expiry alerts. It can pull trips from
[GeoPulse](https://github.com/tess1o/geopulse) and fuel payments from [Hisaab](https://github.com/rithask/hisaab).

- **Backend:** Java 25, Spring Boot 4.1, PostgreSQL, Flyway (`backend/`)
- **Frontend:** React + TypeScript + Vite + Tailwind, mobile-first (`frontend/`)
- **Notifications:** on phones and browsers by Web Push (turned on per device in Settings), and through the
  [Apprise](https://github.com/caronc/apprise) CLI, bundled in the image, to anywhere else; both are managed in Settings

## Run with Docker

```sh
mkdir raftaar && cd raftaar
curl -LO https://raw.githubusercontent.com/rithask/raftaar/main/compose.yaml
curl -L -o .env https://raw.githubusercontent.com/rithask/raftaar/main/.env.example
# edit .env: set POSTGRES_PASSWORD (and pin APP_VERSION)
docker compose up -d
```

Open http://localhost:8080 and create your account on the welcome page. Everything is configured in `.env`; `compose.yaml` never needs
editing. From a checkout you can also build the image yourself: `docker compose up -d --build`.

**Your data stays in folders next to `compose.yaml`**, created on first start:

| Folder | What's in it |
|---|---|
| `./data/files` | vehicle photos and document scans |
| `./data/db` | the PostgreSQL database |

Back up by copying `./data` while the app is stopped (`docker compose stop`). Set `PUID`/`PGID` in `.env` to your own
user (`id`) so the files in `./data/files` belong to you.

## Run locally

Prerequisites: JDK 25, Node 20+, PostgreSQL with a `raftaar` database (`createdb raftaar`), and for
notifications the Apprise CLI (`pipx install apprise==2.1.0`).

```sh
cd backend
PORT=8090 ./mvnw spring-boot:run    # 8090, so it doesn't clash with Hisaab on 8080

cd frontend
npm install && npm run dev                                         # http://localhost:5174, proxies /api to 8090
```

## How mileage works

Mileage is measured only between two **full tanks**: the distance between them divided by all the fuel put in
since the first one (partial fills included). Mark a fill-up "I missed logging one before this" and that stretch is
skipped instead of showing a wrong figure. Of price, volume and total paid, any two give the third.

## Configuration

Every setting, with what it does, is in [`.env.example`](.env.example). Only `POSTGRES_PASSWORD` is required;
sign-in with an identity provider, GeoPulse, Hisaab, the pump lookup and notifications are all optional. Notification
channels are easiest to add in Settings → Notifications.

## Signing in

The first time you open Raftaar, a welcome page asks you to create your account. Until you do, anyone who can reach
it could, so do it right after starting (the default `APP_BIND=127.0.0.1` keeps it to this machine).

To sign in with an OpenID Connect provider such as Pocket ID, set the `OIDC_*` values in `.env` (the callback URL
to register is `https://<this app>/login/oauth2/code/oidc`). Then:

- On a fresh install, *Continue with Pocket ID* creates the account from your provider account.
- On an existing one, the first provider sign-in asks to link it; your password confirms it's you. After that only
  that account can sign in with the provider. Settings → Account shows it and can unlink it.
- `OIDC_AUTO_REDIRECT=true` (the default) skips the sign-in page and goes straight to the provider, except right
  after you sign out. Add `?password` to the address to see the sign-in page anyway.
- `PASSWORD_LOGIN=false` hides the password form. It's ignored until OIDC is set up, so you can't lock yourself out.

Locked out? Set `RESET_PASSWORD` in `.env`, restart, sign in with it, then remove it.

## Trip maps

In **Inbox → Trips to sort**, tap the map icon or trip title. The sheet shows the places,
times, duration, distance and travel mode. Choose a vehicle or **Not mine** there, or close
the sheet to continue selecting trips in bulk.

Swipe left for **Not mine**. Swipe right to accept the suggested vehicle, or the only
active vehicle. If there is no clear choice, the sheet opens so you can pick one.
Selecting trips in bulk disables swipe actions.

If the server is unreachable, assignments and **Not mine** decisions stay in this
browser under the signed-in username. Cancel a waiting batch from the banner.
Raftaar retries on reconnect, on launch and every 30 seconds while the app is open.
A conflicting decision rejects the entire batch. Review the trips again in the Inbox.
Clearing site data removes unsent changes. Offline queuing also works for new fill-ups.
New expenses, service logs and manual odometer readings also work offline. They use
IndexedDB and a submission identifier to prevent duplicate records after a lost response.
The banner shows waiting records and any validation errors. Browsers with Background Sync
can send these three kinds of records after the app closes. Otherwise, reopen the app
or bring it to the foreground. Edits, category changes and merges require a connection.

The blue line connects GPS samples in time order, so gaps can appear as straight lines.
Choose **Points** to see individual samples or **Line** to hide them. The choice is remembered
in this browser and can also be changed under **Settings → Maps → Show GPS points**.
Green marks the start and red marks the end. If GeoPulse repeats an endpoint, the pins
use the first and last available samples. Raftaar requests the first 5,000 samples
from GeoPulse when you focus, hover over or open a trip and skips readings with reported
accuracy worse than 50 metres. Long tracks may stop early. If GPS history is unavailable,
the saved endpoints can still appear.

Use **Play route** or drag the slider to explore a track with at least two distinct
samples. Playback takes 20 seconds at 1×. With increasing GeoPulse timestamps the clock
shows recorded time. Otherwise the percentage shows distance along the line.
Choose 0.5×, 1× or 2×, turn on **Follow**, or expand the map without restarting playback.

### Review trips and vehicle insights

- In the Inbox, similar trips can suggest a vehicle. Raftaar compares both directions
  using rounded endpoint coordinates and movement type among up to 500 recent assigned
  trips on active vehicles. It requires at least three matches and a 75% majority.
  The suggestion itself does not assign the trip.
- Open **Vehicle → Trips** to explore the timeline. Tap a row to replay it, choose
  Personal, Work or Commute, or enter your own category and save. Filters apply to
  loaded months. Load earlier months to bring more trips into view.
- Open the later of two consecutive trips no more than 30 minutes apart to merge
  them. **Separate trips** reverses this. Original records, totals and odometer
  calculations stay intact. Load both months to see a complete cross-month pair.
- **Show route heatmap** requests GPS samples for up to eight recent matching trips.
  Each trip contributes once per small grid cell so long stops have less influence.
- Under **Garage → Dashboard → Customize**, toggle widgets and use the arrows to
  reorder them. The layout is local to the browser. Compare monthly spending, mileage
  and running costs across active vehicles.
- **Fuel** estimates the next fill from the median distance between recent fills and
  your driving pace. It requires three usable intervals. Mileage 20% above or below
  the recent median is flagged for review. **Upkeep** shows projected dates for
  distance-based reminders. Estimates depend on the records available.
- **Spend** separates fuel, service, insurance expenses and other spending. Pick a
  3, 6 or 12 month window and move the slider to inspect a month.
- Use **Quick add** to select a vehicle and log a record. Pull down from the top
  of a page to refresh. **Settings → Performance** keeps up to 30 slow events in
  the current tab, without request parameters or record identifiers.

### Change the map provider

MapLibre renders both formats and requires WebGL. The default uses the public OpenStreetMap
raster service without a key. Follow the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/)
and choose another provider for heavy use.

Open **Settings → Maps** and select a format. For MapTiler, replace `YOUR_KEY` with a
public browser key restricted to your Raftaar origin. Check your plan and the provider's
attribution requirements. See the [MapTiler Maps API](https://docs.maptiler.com/cloud/api/maps/)
and [raster tile sizes](https://docs.maptiler.com/guides/map-reference/raster-tile-sizes/).

| Format | Example URL |
| --- | --- |
| Custom raster | `https://api.maptiler.com/maps/streets-v4/256/{z}/{x}/{y}.png?key=YOUR_KEY` |
| Custom vector | `https://api.maptiler.com/maps/streets-v4/style.json?key=YOUR_KEY` |

- Raster requires a 256 px XYZ template with all three placeholders. Enter the provider
  credit, such as `© MapTiler`. Raftaar displays the OpenStreetMap credit separately.
- Vector requires a MapLibre style JSON URL with sources and layers. A raw tile URL alone
  cannot tell MapLibre how to draw roads or labels.
- Choose **Save map**, then reopen a trip. To reset, select **OpenStreetMap** and save.

Use a trusted HTTPS provider that allows browser requests from your origin (CORS).
The browser stores the URL, including any key, across sign-outs on this device. Never use
a private token. The provider receives your IP and requests for the areas you view.
Raftaar draws the GPS track locally in the browser.

### Offline regions and playback

In **Settings → Maps**, choose **Offline · Raster or vector PMTiles**, pick a PMTiles v3 file
containing 256 px PNG, JPEG or WebP tiles or MVT tiles with `vector_layers`
metadata. Enter the required provider credit and save. Offline vector maps use
a built-in style for lines and polygons without external fonts or street labels. Use a region licensed for offline use. Raftaar does not bulk-download tiles.
The archive replaces the previous region in this browser's private file system.
Use a browser with writable origin-private storage on HTTPS or localhost. Open a
trip online first to cache the app and route data. Check coverage before travelling.
Switch providers to go back online. **Remove offline map** deletes the stored archive.

Expand a trip map to follow the route and scrub its profile. Speed is estimated
from distances between GPS samples with increasing timestamps. Elevation appears
only for a complete set of altitude readings. GPS noise can cause speed spikes.

- In full screen, **Speed colours** shows estimated speeds below 30, from 30 to
  under 70 and at least 70 km/h. These colours do not indicate speed limits.
  A custom MapLibre style with a `raster-dem` elevation source also offers **3D terrain**.
- Tap a stop marker to see the estimated duration and coordinates. Detection uses
  three minutes within 40 metres, with no gap over two minutes between samples.
- **GPX** and **GeoJSON** export all available samples, independent of display
  simplification. Files contain precise locations and may contain timestamps.
- On a vehicle’s Trips tab, load earlier months to expand frequent destinations
  and compare the six latest journeys with the same start and end. Named places
  take precedence over coordinates rounded to three decimal places.

## Reports and personalization

Select **Reports**, a vehicle, a year and optionally a month. Select a highlighted
calendar day to see that day's activities. Times use the server's time zone.
Station rankings use simple averages of recorded unit prices for stations with
at least two visits in the selected period. Maintenance intervals compare consecutive
services within that period. The 12-month estimate annualizes recorded spending,
including one-off expenses and months with no entries.

Use **Garage → Customize** to drag widgets or reorder with arrows. Press Ctrl+K
or Command+K to find pages, vehicles and add actions. Choose a theme and accent in
**Settings → Appearance**. Layout and appearance are device preferences.

### Vehicle insights

**Fuel** estimates remaining range after a full tank using recorded capacity,
average economy and tracked distance. Unrecorded driving or partial fills can
make estimates unreliable. **Upkeep** projects service dates from at least
three odometer readings for the same service title and your daily driving pace.
**Spend** flags spending more than 50% above the recent monthly average and
sustained mileage drops. Reports divide spending by tracked trip distance.

### Daily workflows

- Drag a tall phone sheet by its handle to preview, expand or dismiss it.
- Use **Scan receipt** in a new expense to read a printed English title and total.
  The browser loads the bundled Tesseract engine on demand. The image stays local.
  Only blank fields are filled. Review the digits before saving.
- Type a search term and expand **Filter results** to narrow matches by record
  type, vehicle and earliest date. Filters apply to the returned result set.
- In Inbox, select up to 500 pending trips and apply a shared category. A later
  assignment keeps it. Use the trip sheet to change an individual category.
- For a refused offline expense, service or reading, use **Review and retry**.
  Correct the entry and retry with its original identifier, or discard it.
- **Settings → Data → Export** includes assigned trip history in CSV and ZIP
  downloads. GPS tracks are exported separately from individual trips.

## Automation and sync

- **Settings → Automation** can assign newly imported journeys when at least
  five matching decisions agree on one active vehicle. Increase the required
  count up to 50 and preview how many pending trips would match before saving.
  The preview never changes assignments. Automation history lists up to 50 new
  automatic decisions and recurring entries. It compares endpoint
  areas in either direction and movement type within the latest 500 eligible trips.
  New automatic decisions are excluded from training. Earlier imports lack this
  distinction. **Inbox → Done → Restore** returns an assignment for review.
  The separate `GEOPULSE_AUTO_ASSIGN` environment switch still applies.
- Schedule fixed monthly, quarterly or yearly expenses. Due dates clamp to short
  months and return to the original day when possible. The hourly job skips
  matching vehicle, date, title and amount combinations. Stopping keeps prior entries.
  Manual duplicate warnings use the vehicle records available to the browser.
- Review nearby payment and pump matches in Inbox. Close competing candidates
  stay separate. Open a suggested short stop in the vehicle trip timeline to
  merge adjacent legs. You can separate the legs later.
- Open **Settings → Connections → Sync history** for the last 30 runs and
  retry failed integrations. Up to 200 runs are retained.

- **Test connection** in Connections performs a read-only request for a configured
  GeoPulse or Hisaab service without advancing sync state.
- **Settings → Notifications** offers quiet hours in the displayed server time
  zone. Equal hours disable the window. Scheduled reminders wait until quiet time
  ends. A restart can clear a deferred reminder before the next daily check.
  The optional monthly summary sends each active vehicle’s name, distance and
  spending for the previous calendar month to enabled destinations. Delivery is
  checked hourly, including after first enabling. One successful destination
  marks the digest sent for the month.

## Verified database backups

With Docker Compose, run
`docker compose -f compose.yaml -f compose.backup.yaml up -d`.
The optional backup service runs immediately, then daily after success or hourly
after failure. It writes a private PostgreSQL dump under `data/backups`, restores
it to a temporary database, queries vehicle, trip and fuel counts, and removes
the temporary database. Only verified dumps receive the `.dump` suffix.

For a local PostgreSQL server run
`PGDATABASE=raftaar BACKUP_DIRECTORY=./data/backups sh scripts/verified-backup.sh`.
Use matching PostgreSQL client tools and a role able to create temporary databases.
In **Settings → Data**, check worker availability, request a backup or set how
many verified archives to keep. The worker checks for requests every minute.
The default keeps all archives. A finite count rotates matching Raftaar dump
files in the backup directory only after a successful verification. The standalone
script leaves older files untouched. Neither restores over the live database.
Arrange encrypted off-site copies and separate backups of uploads and configuration.

## Fuel prices

There's no free official API for Indian fuel prices. Raftaar learns the price per state from your fill-ups, you
can set one in Settings, and `FUEL_PRICE_URL` can point at a source you trust.

## Tests

```sh
(cd backend && ./mvnw test)
(cd frontend && npm run test:performance)
```

The frontend check builds the production app and measures compressed JavaScript. The startup budget
includes module preloads. Maps and charts have separate budgets and must load on demand.
Run the same checks locally before changing chunk boundaries or updating dependencies.

### Browser regression tests

Use a disposable database. The suite initializes a test account and changes fixture
trips. Leave GeoPulse, Hisaab and notifications disconnected. From the repository root,
build the production assets and start the isolated backend in one terminal.

```sh
(cd frontend && npm ci && npm run test:performance && npx playwright install chromium)
createdb raftaar_browser_tests
cd backend
DB_URL=jdbc:postgresql://localhost:5432/raftaar_browser_tests \
  SERVER_ADDRESS=127.0.0.1 PORT=8091 STORAGE_DIR=/tmp/raftaar-browser-storage \
  ./mvnw spring-boot:run
```

After the server has started, open another terminal in the repository root.
Load the fixtures once. Set `RAFTAAR_TEST_USERNAME` and `RAFTAAR_TEST_PASSWORD`
to disposable credentials in the environment and keep them for subsequent runs.

```sh
psql -v ON_ERROR_STOP=1 -d raftaar_browser_tests -f frontend/scripts/browser-fixtures.sql
(cd frontend && npm run test:browser)
```

The tests use Chromium and the Spring app at `127.0.0.1:8091`. They measure dialog
visibility and animation frame intervals, exercise real PostgreSQL updates and simulate
GPS samples, a vehicle suggestion, a failed read and the vibration API. Full offline
reload requires the production service worker. Development mode disables it.
The suite also compares light and dark quick-add screenshots using pixelmatch.
Inspect visual differences in `frontend/dist`. After reviewing an intentional
change, use `UPDATE_SCREENSHOTS=1 npm run test:browser` in the frontend directory
to update the baselines. Use a fresh fixture database for the expanded seed data.

## Releases

Pushing a tag `vX.Y.Z` makes GitHub Actions test the code, build the image for amd64 and arm64, publish it to
`ghcr.io/rithask/raftaar` and create a GitHub Release from [`CHANGELOG.md`](CHANGELOG.md):

```sh
./scripts/release.sh 0.1.0
git push origin main v0.1.0
```

What each kind of version bump means, and how to upgrade a server, is in [docs/versioning.md](docs/versioning.md).
