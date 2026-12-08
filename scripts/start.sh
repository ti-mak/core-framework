#!/usr/bin/env bash
# Starts Core Framework in Docker. The first run creates .env with random secrets.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.docker/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"

command -v docker >/dev/null || { echo "Docker isn't installed. Install Docker Desktop from https://www.docker.com/products/docker-desktop/ and open it once."; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker isn't running. Open Docker Desktop, wait for it to say it's running, then try again."; exit 1; }

b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
jwt() { # role secret
  local header payload sig now
  now=$(date +%s)
  header=$(printf '{"alg":"HS256","typ":"JWT"}' | b64url)
  payload=$(printf '{"role":"%s","iss":"supabase","iat":%s,"exp":%s}' "$1" "$now" "$((now + 10 * 365 * 24 * 3600))" | b64url)
  sig=$(printf '%s.%s' "$header" "$payload" | openssl dgst -sha256 -hmac "$2" -binary | b64url)
  printf '%s.%s.%s' "$header" "$payload" "$sig"
}

if [ ! -f .env ]; then
  echo "Creating .env with random secrets (kept on this computer only)…"
  secret=$(openssl rand -hex 32)
  {
    echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
    echo "JWT_SECRET=$secret"
    echo "PG_META_CRYPTO_KEY=$(openssl rand -hex 32)"
    echo "ANON_KEY=$(jwt anon "$secret")"
    echo "SERVICE_ROLE_KEY=$(jwt service_role "$secret")"
    echo "APP_PORT=4340"
    echo "STUDIO_PORT=4341"
  } > .env
  chmod 600 .env
fi

docker compose up -d --build "$@"
port=$(grep '^APP_PORT=' .env | cut -d= -f2)
echo
echo "Core Framework is starting. Open http://localhost:${port:-4340}"
echo "Database browser (Supabase Studio): http://localhost:$(grep '^STUDIO_PORT=' .env | cut -d= -f2)"
