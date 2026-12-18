#!/usr/bin/env bash
# Usage: scripts/pocketbase-migrate.sh dry-run|apply
# Needs SSH_HOST, SSH_USER, SSH_KEY and SSH_KNOWN_HOSTS in the environment.
#   dry-run: connects, checks there is one PocketBase container and lists migrations it doesn't have yet. Changes nothing.
#   apply:   copies pb_migrations/ into the container, runs `migrate up`, restarts unless nothing was applied.
set -euo pipefail

mode=${1:?usage: pocketbase-migrate.sh dry-run|apply}
case "$mode" in dry-run | apply) ;; *) echo "unknown mode: $mode" >&2; exit 2 ;; esac

for v in SSH_HOST SSH_USER SSH_KEY SSH_KNOWN_HOSTS; do
  [ -n "${!v:-}" ] || { echo "::error::$v is empty: the PB_SSH_* secrets aren't visible to this job (environment secrets need 'environment:' on the job)"; exit 1; }
done

install -m 700 -d ~/.ssh
(umask 077; printf '%s\n' "$SSH_KEY" > ~/.ssh/pb_key)
printf '%s\n' "$SSH_KNOWN_HOSTS" > ~/.ssh/known_hosts

# ssh's own "no host key is known" message doesn't say what is wrong with the value.
if ! awk -v h="$SSH_HOST" '$1 == h && $2 == "ssh-ed25519" && NF >= 3 { ok = 1 } END { exit !ok }' ~/.ssh/known_hosts; then
  echo "::error::PB_SSH_KNOWN_HOSTS has no 'ssh-ed25519' line whose first word is exactly PB_SSH_HOST. Expected: <PB_SSH_HOST> ssh-ed25519 <base64 key>"
  echo "known_hosts lines: $(grep -c . ~/.ssh/known_hosts); first words / key types seen:"
  awk '{ print "  " (NF >= 2 ? (($1 == h) ? "matches PB_SSH_HOST" : "differs from PB_SSH_HOST") " / " $2 : "(" NF " field)") }' h="$SSH_HOST" ~/.ssh/known_hosts
  exit 1
fi

# Runs on the VPS. Stdin: a tar of pb_migrations (apply) or the local file names (dry-run).
read -r -d '' remote <<'REMOTE' || true
set -eu
names=$(docker ps --filter name=pocketbase --format "{{.Names}}")
[ "$(printf '%s\n' "$names" | grep -c .)" = 1 ] || { echo "expected one pocketbase container, got: $names"; exit 1; }
echo "connected; container: $names"
if [ "$MODE" = dry-run ]; then
  have=$(docker exec "$names" ls /app/pb_migrations 2>/dev/null || true)
  echo "migrations not on the server yet (would be copied and applied on merge):"
  found=0
  while read -r f; do
    printf '%s\n' "$have" | grep -qxF "$f" || { echo "  $f"; found=1; }
  done
  [ "$found" = 1 ] || echo "  none"
else
  # /app/pb_migrations is not on a volume, so a recreated container lacks it and `docker cp` needs it to exist.
  docker exec -u root "$names" mkdir -p /app/pb_migrations
  docker cp - "$names:/app/pb_migrations"
  out=$(docker exec "$names" /app/pocketbase migrate up)
  echo "$out"
  # A running server caches its collections; restart unless nothing was applied.
  case "$out" in *"No new migrations"*) ;; *) docker restart "$names" ;; esac
fi
REMOTE
remote="MODE=$mode
$remote"

send() { if [ "$mode" = apply ]; then tar -C pb_migrations -cf - .; else ls pb_migrations; fi; }
send | ssh -i ~/.ssh/pb_key -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o BatchMode=yes -o ConnectTimeout=15 "$SSH_USER@$SSH_HOST" "$remote"
