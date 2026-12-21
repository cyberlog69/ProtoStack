#!/usr/bin/env bash
# Weekly system update for the ProtoStack Oracle VM with ntfy notifications.
# Installed as /usr/local/sbin/protostack-system-update and run by
# protostack-update.service / protostack-update.timer. Configuration lives
# outside the repository in /etc/protostack-update.env (root-only).

set -u
set -o pipefail

CONFIG_FILE="${PROTOSTACK_UPDATE_CONFIG:-/etc/protostack-update.env}"
LOG_FILE="${PROTOSTACK_UPDATE_LOG:-/var/log/protostack-update.log}"

usage() {
  cat <<'EOF'
Usage: protostack-system-update [--test-notify] [--no-reboot]

  (no options)    Run apt-get update and upgrade, notify ntfy, and schedule a
                  reboot when required and REBOOT_IF_REQUIRED=true.
  --test-notify   Send a test ntfy notification and exit.
  --no-reboot     Run the update but do not schedule a reboot this time.
EOF
}

MODE="update"
ALLOW_REBOOT=1
while (($#)); do
  case "$1" in
    --test-notify) MODE="test" ;;
    --no-reboot) ALLOW_REBOOT=0 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

if [[ -r "$CONFIG_FILE" ]]; then
  # Strip CR so a config edited on Windows still works.
  # shellcheck disable=SC1090
  source <(tr -d '\r' < "$CONFIG_FILE") || exit 1
else
  echo "Config $CONFIG_FILE not found or not readable." >&2
  exit 1
fi

HOST_NAME="$(hostname 2>/dev/null || echo unknown)"
REBOOT_IF_REQUIRED="${REBOOT_IF_REQUIRED:-false}"

send_ntfy() {
  local title="$1" priority="$2" tags="$3" body="$4"
  local -a args

  if [[ -z "${NTFY_URL:-}" ]]; then
    echo "NTFY_URL is not configured; skipping notification." >&2
    return 1
  fi
  if [[ "$NTFY_URL" != https://* ]]; then
    echo "NTFY_URL must start with https://; skipping notification." >&2
    return 1
  fi

  args=(
    --silent --show-error --fail --max-time 20 --retry 3 --retry-delay 2
    -H "Title: $title"
    -H "Priority: $priority"
    -H "Tags: $tags"
  )
  if [[ -n "${NTFY_TOKEN:-}" ]]; then
    args+=(-H "Authorization: Bearer $NTFY_TOKEN")
  fi
  args+=(--data-binary "$body" "$NTFY_URL")

  if ! curl "${args[@]}" >/dev/null; then
    echo "Failed to send ntfy notification." >&2
    return 1
  fi
}

if [[ "$MODE" == "test" ]]; then
  if send_ntfy \
    "ProtoStack update notifications: $HOST_NAME" \
    "default" \
    "test_tube,white_check_mark" \
    "Test notification from $HOST_NAME at $(date -u +%Y-%m-%dT%H:%M:%SZ). If you can read this, ntfy notifications from the VM work."; then
    echo "Test notification sent."
    exit 0
  fi
  exit 1
fi

if ! : > "$LOG_FILE" 2>/dev/null; then
  LOG_FILE="/tmp/protostack-update.log"
  : > "$LOG_FILE"
fi
chmod 0644 "$LOG_FILE" 2>/dev/null || true
exec > >(tee -a "$LOG_FILE") 2>&1

export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a
export APT_LISTCHANGES_FRONTEND=none
export LC_ALL=C
export TZ=UTC

echo "==> ProtoStack system update started at $(date -u +%Y-%m-%dT%H:%M:%SZ)"
START_EPOCH="$(date +%s)"

APT_OPTS=(
  -y
  -o Dpkg::Options::=--force-confdef
  -o Dpkg::Options::=--force-confold
  -o DPkg::Lock::Timeout=600
)

echo "==> apt-get update"
apt-get "${APT_OPTS[@]}" update
UPDATE_RC=$?
echo "==> apt-get update exit code: $UPDATE_RC"

UPGRADE_RC=0
if [[ $UPDATE_RC -eq 0 ]]; then
  echo "==> apt-get upgrade (--with-new-pkgs)"
  apt-get "${APT_OPTS[@]}" --with-new-pkgs upgrade
  UPGRADE_RC=$?
  echo "==> apt-get upgrade exit code: $UPGRADE_RC"
else
  echo "==> Skipping upgrade because apt-get update failed."
fi

END_EPOCH="$(date +%s)"
DURATION="$((END_EPOCH - START_EPOCH))s"
CONFIGURED_COUNT="$(grep -c '^Setting up ' "$LOG_FILE" 2>/dev/null || true)"

REBOOT_REQUIRED="no"
if [[ -e /var/run/reboot-required ]]; then
  REBOOT_REQUIRED="yes"
fi

if [[ $UPDATE_RC -ne 0 || $UPGRADE_RC -ne 0 ]]; then
  FAILED_STEP="apt-get update"
  FAILED_RC="$UPDATE_RC"
  if [[ $UPDATE_RC -eq 0 ]]; then
    FAILED_STEP="apt-get upgrade"
    FAILED_RC="$UPGRADE_RC"
  fi

  echo "==> Update failed at $FAILED_STEP (exit $FAILED_RC)."
  REMOTE_DETAILS="$(tail -n 15 "$LOG_FILE" 2>/dev/null | cut -c1-300 || true)"
  BODY="ProtoStack system update FAILED on $HOST_NAME
Time (UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)
Failed step: $FAILED_STEP (exit $FAILED_RC)
Duration: $DURATION

Last log lines:
$REMOTE_DETAILS"
  send_ntfy "Update FAILED: $HOST_NAME" "5" "warning,rotating_light" "$BODY" || true
  exit 1
fi

REBOOT_STATUS="not required"
if [[ "$REBOOT_REQUIRED" == "yes" ]]; then
  if [[ "$REBOOT_IF_REQUIRED" != "true" ]]; then
    REBOOT_STATUS="required; auto-reboot disabled"
    echo "==> Reboot required but REBOOT_IF_REQUIRED is not true."
  elif [[ $ALLOW_REBOOT -ne 1 ]]; then
    REBOOT_STATUS="required; reboot skipped by --no-reboot"
    echo "==> Reboot required but skipped by --no-reboot."
  else
    echo "==> Scheduling reboot in 1 minute."
    if shutdown -r +1 "ProtoStack automatic system update: reboot required" >/dev/null 2>&1; then
      REBOOT_STATUS="required; scheduled in 1 minute"
    else
      REBOOT_STATUS="required; scheduling reboot FAILED"
      echo "==> Failed to schedule reboot." >&2
    fi
  fi
fi

echo "==> ProtoStack system update finished successfully in $DURATION."
BODY="ProtoStack system update SUCCEEDED on $HOST_NAME
Time (UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)
Duration: $DURATION
Packages configured: $CONFIGURED_COUNT
Reboot: $REBOOT_STATUS
Log: $LOG_FILE"
if ! send_ntfy "Update succeeded: $HOST_NAME" "default" "white_check_mark,package" "$BODY"; then
  echo "==> Update succeeded but the ntfy notification failed." >&2
fi
exit 0
