# Run and test Tweenly on your PC

Two ways:

- **You change only the website:** use the [pretend backend](#only-the-website). It starts in a second and needs no Docker.
- **You change anything else, or want to test before a release:** start [everything](#what-you-need).

## Only the website

You need Node 24. In one window, from the root of the repository:

```sh
node infra/mock/server.ts
```

In a second window:

```sh
cd ui
npm ci        # only the first time
npm run dev
```

Open http://localhost:5173/interpolate. Changes in `ui` show up when you save. Ctrl+C stops each window.

Uploading, progress, comparing, downloading, accounts, API keys and payments work, but nothing is real:

- There is no engine. Every result is the same sample clip, and your upload is thrown away.
- Any email and password works. The password `wrong-password` is refused, to see that message.
- Everything is forgotten when you stop it. `/admin` is not included.

For special situations, put one word behind it, for example `node infra/mock/server.ts off`:

| Word | What you see |
| --- | --- |
| (nothing) | A guest, and the free plan once logged in |
| `pro` | Everybody has Pro |
| `used` | Today's limit is used up |
| `off` | Uploads are switched off |
| `fail` | Every new video fails halfway |

If it says that port 5000 is in use, the Docker version is probably still running: stop that first. When the answers of `bff` change, change `mock/server.ts` too.

<sub>Sample clip: “Big Buck Bunny” © 2008 Blender Foundation, [www.bigbuckbunny.org](https://www.bigbuckbunny.org), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Shortened, made smaller and interpolated.</sub>

# Everything in Docker

This starts the website, the BFF, both Java services, the engine and a small PostgreSQL in Docker. Nothing here touches the live site or its databases.

## What you need

- Docker. On Windows: inside WSL Ubuntu, and run the commands below in the Ubuntu window.
- About 10 GB of free disk space for the first build.
- All submodules: `git submodule update --init --recursive`

## 1. Settings (only the first time)

Run everything from the root of the repository. On Windows that is:

```sh
cd /mnt/c/Users/User/Desktop/tweenly-aiws
```

If `infra/.env` doesn't exist yet, this makes one with random passwords. If it does exist, it changes nothing:

```sh
[ -e infra/.env ] || cat > infra/.env <<EOF
LOCAL_DB_PASSWORD=$(openssl rand -hex 16)
JOBS_DB_URL=not-used
MEDIA_DB_URL=not-used
INTERNAL_KEY=$(openssl rand -hex 32)
AUTH_SECRET=$(openssl rand -hex 32)
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=local$(openssl rand -hex 6)1
EOF
```

Git ignores `infra/.env`. Never commit it, and **never copy the live server's `.env` here**: your tests would change the live databases.

## 2. Start

```sh
docker compose -f infra/docker-compose.yml -f infra/docker-compose.local.yml up --build
```

The first time takes the longest. When it runs:

| Page | Address |
| --- | --- |
| Make a video | http://localhost:8080/interpolate |
| Website | http://localhost:8080/docs |
| Admin | http://localhost:8080/admin |
| Are all services up? | http://localhost:5000/api/health |

The admin login is `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `infra/.env`.

## 3. Test by hand

1. `/api/health` says `All services are up`.
2. On `/interpolate`, add a video of at most 10 seconds and make it 2× smoother. That is the limit without an account.
3. The progress moves by itself, and before and after play next to each other.
4. Download the result, then delete the video.
5. Sign up, log out and log in again.
6. On `/admin`, log in, find your video and click **Watch**.

Used up the daily limit? Raise it on `/admin`, or start empty (see below).

## 4. Automatic tests

Run only the ones of the part you changed, from its own folder. They don't need the app to be running.

| Part | Folder | Command | Needs |
| --- | --- | --- | --- |
| Website | `ui` | `npm ci`, then `npm run build` | Node 24 |
| BFF | `bff` | `npm ci`, then `npm run typecheck` and `npm test` | Node 24 |
| Jobs | `services/job-service` | `mvn test` | Java 17 or newer, Maven |
| Media | `services/media-service` | `mvn test` | Java 17 or newer, Maven |
| Engine | `engine` | `python -m pytest -q` | See [its README](../engine/README.md) |

The website has no automatic tests: the build only checks the types. GitHub runs these checks again on every push to `main`, before anything goes live.

## After a change

Build and restart only the part you changed, for example the BFF:

```sh
docker compose -f infra/docker-compose.yml -f infra/docker-compose.local.yml up -d --build backend
```

The names are `frontend`, `backend`, `job-service`, `media-service` and `engine`.

For the website there is a faster way: leave the rest running, and in `ui` run `npm run dev`. Open http://localhost:5173/interpolate. Every change shows up when you save.

## Logs, stop, start empty

```sh
# What a service says (here: job-service)
docker compose -f infra/docker-compose.yml -f infra/docker-compose.local.yml logs -f job-service

# Stop. Your test data stays. Ctrl+C does the same when it runs in the window.
docker compose -f infra/docker-compose.yml -f infra/docker-compose.local.yml down

# Stop and DELETE all local test data: accounts, videos and databases
docker compose -f infra/docker-compose.yml -f infra/docker-compose.local.yml down -v
```

## When something is wrong

| Problem | What to do |
| --- | --- |
| `Set LOCAL_DB_PASSWORD in infra/.env` | Do step 1, or add that line to your `infra/.env`. |
| `password authentication failed` | The password in `infra/.env` changed after the database was made. Start empty with `down -v`. |
| `port is already allocated` | Another program uses 8080 or 5000. Stop that one. |
| `no space left on device` | Free up disk space. `docker builder prune` removes old build files of all your Docker projects, so their next build takes longer. |
| A service keeps restarting | Look at its logs, see above. |

The files here are only for your PC. The live server is in [tweenly-infra](https://github.com/Compile-Machines/tweenly-infra).
