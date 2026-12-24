# Contributing

Issues and pull requests are welcome. For a larger change, please open an issue first.

You need Docker and, for the frontend and browser tests, Node.js 24.

## Run the checks

The PHP commands need a few minutes the first time.

```sh
# PHP: code style, static analysis, tests
docker compose -f compose.dev.yml run --rm check

# One PHP test
docker compose -f compose.dev.yml run --rm check vendor/bin/pest --filter="same job twice"

# Fix the PHP code style
docker compose -f compose.dev.yml run --rm --no-deps php composer fix

# Frontend, and the same three commands in supplier-sim/
cd frontend && npm ci && npm run typecheck && npm test

# Main scenario in a browser. The project must be running.
cd e2e && npm ci && npx playwright install chromium && npm test
```

`composer fix` needs the installed packages. If you have not run `check` before, run `docker compose -f compose.dev.yml run --rm --no-deps php composer install` first.

## Work on the page

Start the project, then run `npm run dev` in `frontend/` and open <http://localhost:8111>. The API requests go to the running project.

After a change in PHP code, run `docker compose up -d --build`.

## Add a supplier

1. Create a folder in `app/Suppliers/` with a class that implements `App\Suppliers\Contracts\Supplier`. Use `SupplierHttp` for all calls: it handles timeouts, retries and errors.
2. Add it to `config/suppliers.php`. Horizon creates its workers from that entry.
3. Save real responses in `tests/Contract/fixtures/` and write a contract test. The tests in `EverySupplierTest.php` cover it without changes.

Nothing in `app/Search` should change.

## Record the demo

```sh
cd e2e && npm run record
```

The script prints the path of a video. Turn it into the GIF for the README with ffmpeg:

```sh
ffmpeg -i VIDEO.webm -vf "fps=8,scale=900:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none" docs/demo.gif
```

## Rules

- Tests describe behaviour. Check that a new test fails when you break the code.
- Use invented names and data only.
- Record important choices in `docs/decisions/`.
