#!/bin/sh
# Smoke test: is the product up, and are its three parts wired together?
#
#   sh deploy/smoke-test.sh http://localhost:8080        a stack started with docker compose
#   sh deploy/smoke-test.sh https://<the live site>      after a deployment
#
# It only reads and scores. It never adds to the benchmark, so it is safe to run against the demo.
# CI runs it twice: against the freshly built stack before deploying, and against the live site after.
set -eu

base="${1:?usage: smoke-test.sh <base address, for example http://localhost:8080>}"

# A deployment restarts the containers, so the first answers may take a moment: retry for a short while.
fetch() {
  curl --fail --silent --show-error --max-time 20 --retry 6 --retry-delay 5 --retry-all-errors "$@"
}

# expect <what is being checked> <text the answer must contain> <curl arguments...>
expect() {
  what="$1"; wanted="$2"; shift 2
  if answer=$(fetch "$@") && printf '%s' "$answer" | grep -q -- "$wanted"; then
    echo "ok    $what"
  else
    echo "FAIL  $what (the answer did not contain: $wanted)"
    exit 1
  fi
}

expect "the front end is served"                     '<div id="root">'            "$base/"
expect "the API answers through the web server"      '"id":"leverage"'            "$base/api/options"
expect "the benchmark holds the starting book"       '"years":\[2015'             "$base/api/benchmark/coverage"
expect "the recent book can be grouped by sector"    '"name":"Healthcare"'        "$base/api/benchmark/groups?metric=leverage&by=sector"
expect "a typed-in deal is scored against the book"  '"reading":"High: more risk"' \
       --header "Content-Type: application/json" --data '{"sector":"Healthcare","leverage":"9.5"}' "$base/api/scores/deal"
expect "the API documentation is reachable"          'swagger'                    "$base/docs"

echo "The stack at $base is up."
