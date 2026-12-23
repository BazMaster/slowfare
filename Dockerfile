# syntax=docker/dockerfile:1

FROM dunglas/frankenphp:1.14.2-php8.5-bookworm AS base
# redis is pinned: the installer cannot build the newest release yet.
RUN install-php-extensions pcntl pdo_pgsql redis-6.3.0
WORKDIR /srv/slowfare
COPY docker/php.ini $PHP_INI_DIR/conf.d/slowfare.ini
COPY docker/Caddyfile /etc/frankenphp/Caddyfile

# Tools for tests and code checks. The code is mounted, see compose.dev.yml.
FROM base AS dev
RUN apt-get update && apt-get install -y --no-install-recommends git unzip && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
ENV COMPOSER_ALLOW_SUPERUSER=1 COMPOSER_CACHE_DIR=/tmp/composer-cache

FROM dev AS vendor
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-progress
COPY . .
RUN composer dump-autoload --no-dev --optimize

FROM node:24-bookworm-slim AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM base AS production
COPY --from=vendor /srv/slowfare /srv/slowfare
COPY --from=frontend /frontend/dist/index.html ./resources/spa/index.html
COPY --from=frontend /frontend/dist/app-assets ./public/app-assets
COPY docker/entrypoint.sh /usr/local/bin/slowfare-entrypoint
RUN chmod +x /usr/local/bin/slowfare-entrypoint \
    && useradd --create-home slowfare \
    && setcap -r /usr/local/bin/frankenphp \
    && chown -R slowfare:slowfare storage bootstrap/cache /config/caddy /data/caddy
USER slowfare
ENTRYPOINT ["slowfare-entrypoint"]
CMD ["frankenphp", "run", "--config", "/etc/frankenphp/Caddyfile"]
EXPOSE 8080
