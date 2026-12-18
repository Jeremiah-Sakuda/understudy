#!/bin/sh
# Runs the Forge CLI with credentials from ~/.forge-cred (line 1: email, line 2: API token),
# for shells where `forge login` can't save its credentials file. The token never appears
# on the command line or in output. Usage: sh scripts/forge.sh lint
f="$HOME/.forge-cred"
if [ ! -f "$f" ]; then
  echo "No $f. Create it with your email on line 1 and your API token on line 2." >&2
  exit 1
fi
FORGE_EMAIL=$(sed -n 1p "$f" | tr -d '\r\357\273\277')
FORGE_API_TOKEN=$(sed -n 2p "$f" | tr -d '\r')
export FORGE_EMAIL FORGE_API_TOKEN
exec npx forge "$@"
