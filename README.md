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

The blue line connects GPS samples in time order, so gaps can appear as straight lines.
Choose **Points** to see individual samples or **Line** to hide them. The choice is remembered
in this browser and can also be changed under **Settings → Maps → Show GPS points**.
Green marks the start and red marks the end. If GeoPulse repeats an endpoint, the pins
use the first and last available samples. Raftaar requests the first 5,000 samples
for the trip from GeoPulse when you open the sheet and skips readings with reported
accuracy worse than 50 metres. Long tracks may stop early. If GPS history is unavailable,
the saved endpoints can still appear.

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

## Releases

Pushing a tag `vX.Y.Z` makes GitHub Actions test the code, build the image for amd64 and arm64, publish it to
`ghcr.io/rithask/raftaar` and create a GitHub Release from [`CHANGELOG.md`](CHANGELOG.md):

```sh
./scripts/release.sh 0.1.0
git push origin main v0.1.0
```

What each kind of version bump means, and how to upgrade a server, is in [docs/versioning.md](docs/versioning.md).
