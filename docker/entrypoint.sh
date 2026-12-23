#!/bin/sh
set -e

# The key protects only cookies of the local Horizon dashboard,
# so a new one per container start is fine when none is given.
if [ -z "$APP_KEY" ]; then
    APP_KEY="base64:$(head -c 32 /dev/urandom | base64)"
    export APP_KEY
fi

php artisan config:cache --quiet
php artisan route:cache --quiet

exec "$@"
