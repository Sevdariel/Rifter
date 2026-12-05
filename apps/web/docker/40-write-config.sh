#!/bin/sh
# Writes the runtime config consumed by the app from container environment.
# Runs via the nginx image's /docker-entrypoint.d mechanism before nginx starts.
set -eu

API_BASE_URL=${API_BASE_URL:-http://localhost:3000}
API_AUTH_TOKEN=${API_AUTH_TOKEN:-}
SENTRY_DSN=${SENTRY_DSN:-}

# Control characters would corrupt the JSON structure; fail loudly instead of
# writing a config the app silently ignores.
reject_control_chars() {
  case "$1" in
    *[[:cntrl:]]*)
      echo "40-write-config: $2 must not contain control characters" >&2
      exit 1
      ;;
  esac
}

# Escape the two characters JSON string literals cannot embed raw.
json_escape() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

reject_control_chars "$API_BASE_URL" API_BASE_URL
reject_control_chars "$API_AUTH_TOKEN" API_AUTH_TOKEN
reject_control_chars "$SENTRY_DSN" SENTRY_DSN

cat > /usr/share/nginx/html/config.json <<EOF
{
  "apiBaseUrl": "$(json_escape "$API_BASE_URL")",
  "apiToken": "$(json_escape "$API_AUTH_TOKEN")",
  "sentryDsn": "$(json_escape "$SENTRY_DSN")"
}
EOF
chmod 0644 /usr/share/nginx/html/config.json
