#!/bin/sh
# Runs on the server, after deploy.ps1 has copied the images and docker-compose.yml into /opt/benchmarking.
#   $1  the site's host name, for example benchmarking-demo.polandcentral.cloudapp.azure.com
set -eu
cd /opt/benchmarking

# The server's settings are written once and then kept, so the database password survives every later
# release. The password is made here and never leaves the server.
if [ ! -f .env ]; then
  umask 077
  cat > .env <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 24)
SITE_ADDRESS=$1
HTTP_PORT=80
HTTPS_PORT=443
EOF
fi

docker load --input benchmarking-images.tar
rm benchmarking-images.tar

# --no-build: the images came from the release. There is no source code on the server to build from.
docker compose up --detach --no-build --wait

# Drop the previous release's images, so the small disk does not fill up.
docker image prune --force > /dev/null
docker compose ps
