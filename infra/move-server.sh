#!/usr/bin/env bash
# Once: moves the live site from the old repository (JianoFreo/tweenly) to this one. On the server:
#
#   curl -fsSL https://raw.githubusercontent.com/Compile-Machines/tweenly-aiws/main/infra/move-server.sh -o ~/move.sh && bash ~/move.sh
#
# Same server, domain, databases, videos and settings. The new version is built while the old one keeps running.
# When the new one doesn't work, the old one is put back. The old code stays in ~/tweenly-old.

REPO=https://github.com/Compile-Machines/tweenly-aiws.git
HERE="$HOME/tweenly" NEXT="$HOME/tweenly-next" OLD="$HOME/tweenly-old"
SERVICES="media-service job-service backend frontend" # the old version has no engine of its own
FILES="-f infra/docker-compose.yml -f infra/docker-compose.prod.yml"

say() { echo "[move] $*"; }
die() { say "STOPPED: $*"; exit 1; }
image() { echo "infiniteflow-$1"; }

site_works() {
  local domain page i ok
  domain="$(sed -n 's/^DOMAIN=//p' "$HERE/infra/.env" | tr -d "\"' \r")"
  for i in $(seq 30); do
    ok=yes
    for page in "$@"; do
      curl -fs -m 10 -o /dev/null --resolve "$domain:443:127.0.0.1" "https://$domain/$page" || { ok=no; break; }
    done
    [ "$ok" = yes ] && return 0
    sleep 4
  done
  say "https://$domain/$page does not work"
  return 1
}

put_back() {
  say "putting the old version back"
  local service
  mv "$HERE" "$NEXT" && mv "$OLD" "$HERE" || die "could not move the folders back. The old code is in $OLD"
  for service in $SERVICES; do docker tag "$(image "$service"):before-move" "$(image "$service"):latest"; done
  cd "$HERE" && docker compose $FILES up -d --no-build --remove-orphans --wait --wait-timeout 300 && docker compose $FILES restart caddy
  site_works api/health docs interpolate && die "the new version did not work. The old version is back"
  die "the old version did not start either. Look at the server"
}

main() {
  set -o pipefail
  mkdir -p "$HOME/tweenly-deploy"
  exec 9>"$HOME/tweenly-deploy/lock" # the same lock as deploy.sh
  flock -n 9 || die "an update is running. Try again later"

  [ -f "$HERE/infra/.env" ] || die "$HERE/infra/.env is missing"
  [ ! -e "$HERE/.gitmodules" ] || die "this server was already moved"
  [ ! -e "$OLD" ] || die "$OLD already exists. Look at it first"
  local free service id
  free="$(df --output=avail -m "$HOME" | tail -n 1 | tr -d ' ')"
  [ "$free" -gt 6000 ] || die "only $free MB of disk space is free, and building needs about 6000. Try: docker builder prune -f"

  # Remember what is running now
  cd "$HERE" || exit 1
  for service in $SERVICES; do
    id="$(docker compose $FILES ps -q "$service" | head -n 1)"
    [ -n "$id" ] || die "$service is not running. Fix that first"
    docker tag "$(docker inspect -f '{{.Image}}' "$id")" "$(image "$service"):before-move" || die "could not keep the old $service"
  done

  rm -rf "$NEXT" # only ever made by this script
  git clone -q --recurse-submodules "$REPO" "$NEXT" || die "could not download the new version. Nothing changed"
  cp -p "$HERE/infra/.env" "$NEXT/infra/.env" || die "could not copy the settings. Nothing changed"
  cp -rp "$HERE/infra/payment-qr/." "$NEXT/infra/payment-qr/" 2>/dev/null

  cd "$NEXT" || exit 1
  docker compose $FILES config -q || die "the settings don't fit the new version. Nothing changed"
  for service in media-service engine job-service backend frontend; do
    say "building $service"
    if ! docker compose $FILES build "$service"; then
      for id in $SERVICES; do docker tag "$(image "$id"):before-move" "$(image "$id"):latest"; done
      die "$service did not build. The old version is still running"
    fi
  done

  say "waiting for videos in progress (10 minutes at most)"
  for _ in $(seq 60); do
    (cd "$HERE" && docker compose $FILES top job-service 2>/dev/null) | grep -q 'app\.run_chunk' || break
    sleep 10
  done

  say "switching"
  cd "$HOME" && mv "$HERE" "$OLD" && mv "$NEXT" "$HERE" || die "could not move the folders. Look at $HERE and $OLD"
  cd "$HERE" || exit 1
  docker compose $FILES up -d --no-build --wait --wait-timeout 300 || put_back
  docker compose $FILES restart caddy || put_back
  site_works api/health docs interpolate developers || put_back
  say "DONE: the site now runs from tweenly-aiws. The old code is in $OLD"
}

main "$@"; exit $?
