<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
  <img src="docs/logo-light.svg" alt="Tweenly logo" height="64">
</picture>

# tweenly-aiws

Tweenly is a hand-written motion engine that gives any video more frames, 2 to 8 times as many. No pretrained models, no GPU needed.

**The engine is the product, and it works by itself.** [tweenly-engine](https://github.com/Compile-Machines/tweenly-engine) runs on your own computer, free, without an account or limits. It has no interface: you use it from a command, from Python or through a local API. [See how it compares](https://github.com/Compile-Machines/tweenly-engine/blob/main/benchmark/README.md) with FFmpeg and a trained model.

This repository is everything around the engine, for people who would rather not run it themselves:

- **The website**: [tweenly.jianofreo.com](https://tweenly.jianofreo.com)
- **The cloud API**, for your own programs, with a Pro account

Both use the same engine. Each part lives in its own repository and is included here as a git submodule.

| Path | Repository |
| --- | --- |
| `ui` | [tweenly-ui](https://github.com/Compile-Machines/tweenly-ui) |
| `bff` | [tweenly-bff](https://github.com/Compile-Machines/tweenly-bff) |
| `engine` | [tweenly-engine](https://github.com/Compile-Machines/tweenly-engine) |
| `services/media-service` | [tweenly-media-service](https://github.com/Compile-Machines/tweenly-media-service) |
| `services/job-service` | [tweenly-job-service](https://github.com/Compile-Machines/tweenly-job-service) |

## Clone

You need [Git](https://git-scm.com/downloads) and, for any repository that is private, a GitHub account with access to it.

Clone the parent repository and all submodules together:

```sh
git clone --recurse-submodules https://github.com/Compile-Machines/tweenly-aiws.git
cd tweenly-aiws
```

### Already cloned without submodules?

If `ui`, `bff`, `engine` and the `services` folders are empty, run this from the repository root:

```sh
git submodule update --init --recursive
```

## Work in a submodule

After cloning, submodules are checked out at a specific commit, not on a branch. Switch to `main` before making changes:

```sh
cd ui
git switch main
git pull
```

Commits made inside a submodule go to that submodule's own repository.

## Pull the latest changes

Update the parent repository and check out the submodule commits it records:

```sh
git pull
git submodule update --init --recursive
```

To move every submodule to the latest commit on its `main` branch instead:

```sh
git submodule update --remote
```

This changes the submodule commits recorded by the parent repository, so commit the result here if you want to keep it.

## Run everything

You need Docker and two PostgreSQL databases, `jobs_db` and `media_db` (the free plan of [Neon](https://neon.tech) works). Don't use the databases of a live site.

```sh
cp infra/.env.example infra/.env
```

Set `JOBS_DB_URL` and `MEDIA_DB_URL` in `infra/.env`, then:

```sh
docker compose -f infra/docker-compose.yml up --build
```

The app is on http://localhost:8080/interpolate.

If you only want to make videos on your computer, you need only [the engine](https://github.com/Compile-Machines/tweenly-engine).

## How the parts work together

```mermaid
flowchart LR
    browser(["Browser"])
    dev(["Your program<br/>with an API key"])
    ui["ui<br/>React, nginx"]
    bff["bff<br/>Express"]
    job["job-service<br/>accounts, plans, keys, jobs"]
    media["media-service<br/>files, ffmpeg"]
    engine["engine<br/>Python, Numba"]
    jobsdb[("jobs_db")]
    mediadb[("media_db")]
    files[("shared folder /data")]

    browser --> ui
    dev -- "/v1" --> ui
    ui --> bff
    bff --> job
    bff --> media
    job -- "chunks" --> engine
    job -- "join" --> media
    job -- "progress" --> bff
    job --> jobsdb
    media --> mediadb
    media <--> files
    engine <--> files
```

1. The BFF checks who is calling and the limits, then streams the upload to media-service.
2. job-service checks the length of the video and splits it into chunks of about 2 seconds.
3. The engine makes the new frames of each chunk.
4. media-service joins the chunks and puts the sound back.

Each repository has its own README with the details. Running and updating the live site: [docs/UPDATING.md](docs/UPDATING.md), [docs/ADMIN.md](docs/ADMIN.md), [docs/DEPLOY_AWS.md](docs/DEPLOY_AWS.md), [docs/DEPLOY_ORACLE.md](docs/DEPLOY_ORACLE.md).

## Licence

The engine is [Apache-2.0](engine/LICENSE), so you can build it into your own products. Everything else is [AGPL-3.0](LICENSE): if you change it and let other people use it over a network, you must offer them your source code. Copyright 2026 Jiano Freo.
