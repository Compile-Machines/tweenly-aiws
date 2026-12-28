# Updating the live site

> The live site still runs from the old repository, `JianoFreo/tweenly`. Until it is moved here, use the copy of this page in that repository.

## Moving the live site here (once)

Same server, domain, databases, videos and settings. The site keeps running while the new version is built, and is away for about a minute during the switch. If the new version doesn't work, the script puts the old one back.

1. In `JianoFreo/tweenly` on GitHub: **Actions** > **Deploy** > **...** > **Disable workflow**. Otherwise a push there would try to update the server too.
2. In PowerShell:

   ```powershell
   $key = "$HOME\Downloads\tweenly (1).pem"
   $server = "ubuntu@tweenly.jianofreo.com"
   ssh -i $key $server "curl -fsSL https://raw.githubusercontent.com/Compile-Machines/tweenly-aiws/main/infra/move-server.sh -o ~/move.sh && bash ~/move.sh"
   ```

3. For automatic updates: in `tweenly-aiws` on GitHub, **Settings** > **Secrets and variables** > **Actions**. Add the secret `DEPLOY_SSH_KEY` (the same private key as in the old repository) and, under **Variables**, `DEPLOY` with the value `true`.

After that, a push to **this** repository updates the live site by itself when every image builds. **B** below stays as the manual way. Remove this section and the note above it when it is done.

The site runs on one AWS server. Your PC can be off.

## What updates by itself, and what doesn't

**The rule:** the live site runs the versions of `ui`, `bff`, `engine` and `services/*` that this repository records. Pushing to `main` of one of those repositories runs its tests and makes a release, and GitHub then records that release here by itself (`.github/workflows/update-services.yml`). To put it live, run **B**. The admin login, price, alert keys and QR images are changed on `/admin`. Only the few server settings at the bottom are done by hand.

### Commit, push, then **B**

| What changed | Notes |
| --- | --- |
| Website, admin pages, text, design (`ui`) | |
| API, alerts, emails (`bff`) | |
| Java services (`services/*`) and the engine (`engine`) | |
| New packages (`package.json`, `pom.xml`, `requirements.txt`) | |
| New database tables or columns in the Java code | Added when the new version starts |
| `docker-compose` files, Dockerfiles, `Caddyfile` | A new public port must also be opened in AWS |

### No deploy at all: use `/admin`

These work at once ([ADMIN.md](ADMIN.md)):

- **Settings**: admin email and password, Pro price, Brevo and Telegram keys, GCash and Maya QR images
- **Controls**: plan limits, the API limit, and turning uploads, sign-ups, payments or the API on or off
- **Users**, **Videos**, **Payments**: bans, Pro days, cancelling, approving

### By hand: rare

| What changed | How |
| --- | --- |
| Forgot the admin password | Put a new `ADMIN_PASSWORD` in the settings file with **A**, then **B**. The login from the file counts again |
| `INTERNAL_KEY`, `AUTH_SECRET` | **A**, then **B**. A new `AUTH_SECRET` logs everybody out, ends guest blocks, and everything on **Settings** must be entered again |
| Neon password | Reset it in Neon, put the new one in `JOBS_DB_URL` **and** `MEDIA_DB_URL` with **A**, then **B** right away |
| New code that needs a new setting | Add it to `docker-compose.yml` and `.env.example`. **A** first, then commit, push and **B** |
| Renaming or deleting a database column or table | Never automatic. Back up first, then use Neon's SQL editor |
| Domain | DNS at the domain provider, then `DOMAIN` with **A**, then **B** |
| Server size, disk, open ports | AWS console |
| Ubuntu says "System restart required" | **D**, about once a month |
| A test is red on GitHub | Fix the code and push again before you put it live |
| The site is down | **C** |

## Normal update

1. Commit and push in the repository you changed, for example `ui`. Wait until its **Actions** tab on GitHub is green.
2. Wait for the commit "Update ui v1.0.1" in this repository. It comes within about 10 to 30 minutes after the release. To have it right away: **Actions**, **Update services**, **Run workflow**. On your PC, get it with `git pull` and `git submodule update`.
3. Run **B**. The last line says if the new version is live, or that the old one was kept.

It is not instant: the server builds the new version first. Before switching, it waits up to 10 minutes for videos in progress. A video that takes longer fails, so push big changes when the site is quiet.

## Commands

Run these in PowerShell on your PC (`PS C:\`), from the project folder. Set these two first, in every new window:

```powershell
$key = "$HOME\Downloads\tweenly (1).pem"
$server = "ubuntu@tweenly.jianofreo.com"
```

**A. Change a setting on the server** (it saves a copy of the old file first)

```powershell
ssh -t -i $key $server "mkdir -p ~/tweenly-deploy && cp ~/tweenly/infra/.env ~/tweenly-deploy/env.backup && nano ~/tweenly/infra/.env"
```

Change the line, then `Ctrl+O`, `Enter`, `Ctrl+X`. Nothing changes on the site until **B**.

The file on the server is the real one. Don't copy the `infra/.env` of your PC over it: that one can have old passwords.

**B. Update now**

```powershell
ssh -i $key $server "bash ~/tweenly/infra/deploy.sh"
```

It puts the old code back when something fails, but not the old settings. If a setting broke the site, put the copy back, then run **B** again:

```powershell
ssh -i $key $server "cp ~/tweenly-deploy/env.backup ~/tweenly/infra/.env"
```

**C. See what is running, and the logs**

```powershell
ssh -i $key $server "docker ps"
ssh -i $key $server "cd ~/tweenly && docker compose -f infra/docker-compose.yml -f infra/docker-compose.prod.yml logs --tail=100"
ssh -i $key $server "tail -n 100 ~/tweenly-deploy/failed.log"
```

The last one is the log of the last update that did not work. Logs can contain visitors' emails: don't post them publicly.

**D. Install system updates and restart the server** (the site is down for a moment and comes back by itself)

```powershell
ssh -i $key $server "sudo apt-get update && sudo apt-get upgrade -y && sudo reboot"
```

## If SSH does not connect

| Message | Fix |
| --- | --- |
| `Connection timed out` | AWS: the server is running, still has its Elastic IP, and the SSH rule allows your address |
| `UNPROTECTED PRIVATE KEY FILE` | `icacls $key /reset`, then `icacls $key /inheritance:r /grant:r "$($env:USERNAME):R"` |
| `Permission denied (publickey)` | Wrong `.pem` file |
| `Identity file ... not accessible` | Wrong path, or you are already on the server (the line starts with `ubuntu@`) |

## Don't

- Don't run the app on your PC with the live database URLs. When job-service starts, it marks every unfinished video as failed, also the ones on the live site.
- Don't edit code on the server. Updates stop until it is undone.
- Don't commit `infra/.env`, a `.pem` file or a QR image.
