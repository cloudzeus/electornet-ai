#!/bin/sh
# Φύλακας του euronics.gr: τρέχει στον host του Coolify από cron κάθε 2 λεπτά.
# Αν το site δεν απαντήσει 2 συνεχόμενες φορές, κάνει restart το container της εφαρμογής.
# Εγκατάσταση: scp σε /usr/local/bin/euronics-watchdog.sh, chmod +x, και
#   */2 * * * * /usr/local/bin/euronics-watchdog.sh >> /var/log/euronics-watchdog.log 2>&1
set -eu

URL=${URL:-https://euronics.gr/}
TIMEOUT=${TIMEOUT:-20}
STATE=${STATE:-/var/tmp/euronics-watchdog.fails}
MAX_FAILS=${MAX_FAILS:-2}
# Μην ξανακάνει restart μέσα σε 10 λεπτά (δίνει χρόνο στην εφαρμογή να σηκωθεί)
COOLDOWN=${COOLDOWN:-600}
LAST=${LAST:-/var/tmp/euronics-watchdog.last}

log() { echo "$(date '+%F %T') $*"; }

code=$(curl -s -o /dev/null -w '%{http_code}' -m "$TIMEOUT" "$URL" || true)
case "$code" in
  2*|3*) [ -f "$STATE" ] && { log "ΟΚ ξανά ($code) μετά από $(cat "$STATE") αποτυχίες"; rm -f "$STATE"; }; exit 0 ;;
esac

fails=$(( $(cat "$STATE" 2>/dev/null || echo 0) + 1 ))
echo "$fails" > "$STATE"
log "ΑΠΟΤΥΧΙΑ $fails/$MAX_FAILS — HTTP ${code:-000} στο $URL"
[ "$fails" -lt "$MAX_FAILS" ] && exit 0

now=$(date +%s)
if [ "$(( now - $(cat "$LAST" 2>/dev/null || echo 0) ))" -lt "$COOLDOWN" ]; then
  log "Έγινε restart πρόσφατα — περιμένω (cooldown ${COOLDOWN}s)"
  exit 0
fi

# Βρες το container που σερβίρει το euronics.gr (το όνομα αλλάζει σε κάθε deploy)
C=""
for c in $(docker ps -q); do
  if docker inspect "$c" 2>/dev/null | grep -q 'Host(`euronics.gr`)'; then C=$c; break; fi
done
[ -n "$C" ] || { log "ΣΦΑΛΜΑ: δεν βρέθηκε container για το euronics.gr"; exit 1; }

name=$(docker inspect "$C" --format '{{.Name}}')
log "Restart $name (rss: $(docker stats --no-stream --format '{{.MemUsage}}' "$C"))"
docker restart -t 20 "$C" >/dev/null
echo "$now" > "$LAST"
rm -f "$STATE"
log "Έγινε restart — το site θα απαντήσει σε ~30-60″"
