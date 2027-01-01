<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
  <img src="docs/logo-light.svg" alt="Tweenly logo" height="64">
</picture>

# tweenly-aiws

**[Website](https://tweenly.jianofreo.com/docs)** · **[Make a video](https://tweenly.jianofreo.com/interpolate)** · **[Developers](https://tweenly.jianofreo.com/developers)** · **[Get the engine](https://github.com/Compile-Machines/tweenly-engine#install)** · **[Benchmark](https://github.com/Compile-Machines/tweenly-engine/blob/main/benchmark/README.md)**

Tweenly is a hand-written motion engine that gives any video more frames, 2 to 8 times as many. No pretrained models, no GPU needed.

**The engine is the product, and it works by itself.** [tweenly-engine](https://github.com/Compile-Machines/tweenly-engine) runs on your own computer, free, without an account or limits. It has no interface: you use it from a command, from Python or through a local API. [See how it compares](https://github.com/Compile-Machines/tweenly-engine/blob/main/benchmark/README.md) with FFmpeg and a trained model.

This repository is everything around the engine, for people who would rather not run it themselves:

- **The website**: [tweenly.jianofreo.com](https://tweenly.jianofreo.com)
- **The cloud API**, for your own programs, with a Pro account: [how to use it](https://tweenly.jianofreo.com/developers)

Both use the same engine. Each part lives in its own repository and is included here as a git submodule. This repository is the workspace to run them together: nothing goes live from here. Each service goes live from its own `main` branch.

| Path | Repository |
| --- | --- |
| `ui` | [tweenly-ui](https://github.com/Compile-Machines/tweenly-ui) |
| `bff` | [tweenly-bff](https://github.com/Compile-Machines/tweenly-bff) |
| `engine` | [tweenly-engine](https://github.com/Compile-Machines/tweenly-engine) |
| `services/media-service` | [tweenly-media-service](https://github.com/Compile-Machines/tweenly-media-service) |
| `services/job-service` | [tweenly-job-service](https://github.com/Compile-Machines/tweenly-job-service) |
| `tweenly-infra` | [tweenly-infra](https://github.com/Compile-Machines/tweenly-infra), the live server around the services |

## Useful pages

| Page | What it is for |
| --- | --- |
| [Website](https://tweenly.jianofreo.com/docs) | What Tweenly does |
| [Make a video](https://tweenly.jianofreo.com/interpolate) | Upload a video and get the smooth one back |
| [Developers](https://tweenly.jianofreo.com/developers) | Code examples for the cloud API and the local engine |
| [API keys](https://tweenly.jianofreo.com/interpolate?settings=api) | Create a key, with a Pro account |
| [Privacy](https://tweenly.jianofreo.com/privacy) | What happens to your videos and your data |
| [Install the engine](https://github.com/Compile-Machines/tweenly-engine#install) | Run it on your own computer, free |
| [Engine API](https://github.com/Compile-Machines/tweenly-engine#the-api) | The local API |
| [How the engine works](https://github.com/Compile-Machines/tweenly-engine#how-it-works) | Every step explained |
| [Benchmark](https://github.com/Compile-Machines/tweenly-engine/blob/main/benchmark/README.md) | Compared with FFmpeg and a trained model |
| [Run everything](#run-everything) | Start all the services with Docker |

## See it work

### The difference

The same video, played 4 times slower: first 30 frames a second, then 240.

<img src="docs/animations/before-after.webp" alt="A flying squirrel moves in small jumps, then a line passes over the picture and the movement becomes smooth" width="100%">

A video is a row of pictures. Tweenly draws the missing ones, shown in green.

<img src="docs/animations/new-pictures.webp" alt="A row of pictures seen from the side; new pictures with green edges drop into the gaps" width="100%">

### How the engine does it

<table>
<tr>
<td width="50%" valign="top">

**1. Shrink**<br>Makes smaller copies of each picture, so big movements become small ones.

<img src="docs/animations/1-shrink.webp" alt="A black and white picture gets smaller seven times, then the view zooms into the smallest copy, 30 by 17 pixels" width="100%">

</td>
<td width="50%" valign="top">

**2. Search**<br>Finds where each patch went, by trying 81 places and keeping the closest match.

<img src="docs/animations/2-search.webp" alt="A square tries 81 places on a tiny picture; the best match turns green" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

**3. Refine**<br>Sharpens the motion on each bigger picture, down to a fraction of a pixel.

<img src="docs/animations/3-refine.webp" alt="A blocky colour map of the motion gets sharper in five steps" width="100%">

</td>
<td width="50%" valign="top">

**4. Motion**<br>Now it knows where everything is going. The movement is drawn 4 times larger here.

<img src="docs/animations/4-motion.webp" alt="The picture breaks into dots, and each dot moves along its measured motion" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

**5. Check**<br>Follows every pixel there and back. If the trip doesn’t add up, it isn’t trusted.

<img src="docs/animations/5-check.webp" alt="A line sweeps over the picture and marks the parts that are not trusted in pink" width="100%">

</td>
<td width="50%" valign="top">

**6. Mix**<br>Moves both pictures to the same moment and mixes them into a new one.

<img src="docs/animations/6-mix.webp" alt="Two pictures slide together and become one new picture" width="100%">

</td>
</tr>
<tr>
<td colspan="2" valign="top">

**The maths behind it**<br>A closer look at step 3: one real pixel, solved with the engine’s own code.

<img src="docs/animations/8-maths.webp" alt="The optical flow equation, the two by two system that solves it next to the code from flow.py, then the real numbers of one pixel: du is 0.21 and dv is minus 0.30" width="100%">

</td>
</tr>
</table>

### Side by side

The original on the left, Tweenly’s version on the right. Both play 4 times slower, so you can see the difference.

<img src="docs/animations/side-by-side.webp" alt="The same flying squirrel twice: on the left, at 30 frames a second, it moves in small jumps; on the right, at 240, it glides smoothly" width="100%">

### Three ways to use it

**[On the website](https://tweenly.jianofreo.com/interpolate).** Drop in a video, choose how many frames you want, and compare before and after. The waiting time is shortened here: this 20-second video took 3 min 55 s on a home PC.

<img src="docs/animations/website.webp" alt="The Tweenly website: a video is dropped in, 8 times is chosen, the progress bar fills, and both versions play side by side" width="100%">

**[From your own program](https://tweenly.jianofreo.com/developers).** Send a video, ask if it’s ready, get the smooth one back.

<img src="docs/animations/api.webp" alt="A video travels from your server to Tweenly, the progress goes to 100 percent, and the new pictures come back" width="100%">

**[On your own computer](https://github.com/Compile-Machines/tweenly-engine#install).** Install the engine, then run one command, or start a local API for your own programs. It’s free, and your videos stay with you. [How to install it](https://github.com/Compile-Machines/tweenly-engine#install).

<img src="docs/animations/local.webp" alt="A terminal installs the engine and turns clip.mp4 from 30 into 120 frames a second in 25.3 seconds, both versions play side by side, then tweenly serve starts a local API that another program uses" width="100%">

<sub>Footage: “Big Buck Bunny” © 2008 Blender Foundation, [www.bigbuckbunny.org](https://www.bigbuckbunny.org), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Cropped, slowed down and interpolated. The Blender Foundation is not affiliated with Tweenly. The motion, numbers and new pictures come from the real engine.</sub>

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

### Without Neon

`docker-compose.local.yml` adds a small PostgreSQL. Set `LOCAL_DB_PASSWORD`, `INTERNAL_KEY` and `AUTH_SECRET` in `infra/.env` to random letters and digits, put any text in `JOBS_DB_URL` and `MEDIA_DB_URL`, then:

```sh
docker compose -f infra/docker-compose.yml -f infra/docker-compose.local.yml up --build
```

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
    engine["engine<br/>Python, Rust"]
    jobsdb[("jobs_db")]
    mediadb[("media_db")]
    files[("shared folder /data")]

    browser --> ui
    dev -- "/v1" --> ui
    ui --> bff
    bff --> job
    bff --> media
    job -- "chunks (gRPC)" --> engine
    job -- "join (gRPC)" --> media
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

job-service talks to the engine and media-service over gRPC. Each of those two owns its `.proto` file, and job-service has a copy. Everything else is HTTP.

Each repository has its own README with the details. Running and updating the live site: [tweenly-infra](https://github.com/Compile-Machines/tweenly-infra), [docs/ADMIN.md](docs/ADMIN.md).

## Licence

The engine is [Apache-2.0](engine/LICENSE), so you can build it into your own products. Everything else is [AGPL-3.0](LICENSE): if you change it and let other people use it over a network, you must offer them your source code. Copyright 2026 Jiano Freo.
