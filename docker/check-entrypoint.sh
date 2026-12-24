#!/bin/sh
# Works on a copy inside the container. On Windows and macOS, reading a mounted
# folder is so slow that the tests take minutes instead of seconds.
set -e

tar -C /source --exclude=./.git --exclude=./.local --exclude=./vendor --exclude=./frontend \
    --exclude=./bootstrap/cache --exclude=./storage/logs -cf - . | tar -C /srv/slowfare -xf -
mkdir -p bootstrap/cache storage/logs
composer install --quiet --no-interaction

exec "$@"
