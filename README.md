# tweenly-aiws

Parent repository for Tweenly. Each part lives in its own repository and is included here as a git submodule.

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
