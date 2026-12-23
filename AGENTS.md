# AGENTS.md

Instructions for every AI agent working in this repository. `CLAUDE.md` only imports this file, so edit the rules here.

## Project

SlowFare shows fast flight search on top of slow, inconsistent supplier APIs. Three invented suppliers answer in about 2, 8 and 30 seconds, and visitors see the first offers at once.

**Stack:** Laravel 13, PostgreSQL, Redis, queues, Laravel Reverb, React, TypeScript, Vite, Pest, Playwright, k6.

**Out of scope for v0.1.0:** payments, accounts, real suppliers, Kubernetes, microservices other than the supplier simulator.

## Start of every session

1. If `.local/PROMPT.md` exists, read it. It holds the owner's goal, permissions and limits, and it wins over this file if they conflict.
2. Read `docs/PROGRESS.md` and `docs/PLAN.md` if they exist, then check `git status` and the last commits.
3. Continue from the next unfinished step. Do not restart finished work.

## Commands

PHP and Composer run in Docker, not on the host. Keep this table correct.

| Task | Command |
|---|---|
| Start the project | `docker compose up -d --build --wait` |
| Run all tests | `docker compose -f compose.dev.yml run --rm check` (PHP), `npm test` in `frontend/`, `supplier-sim/`, `e2e/` |
| Run one test | `docker compose -f compose.dev.yml run --rm check vendor/bin/pest --filter="..."` |
| Static analysis and types | `docker compose -f compose.dev.yml run --rm check composer stan`, `npm run typecheck` |
| Code style | `docker compose -f compose.dev.yml run --rm --no-deps php composer fix` |

Host ports: use only 8110-8119.

## Rules specific to this project

- Store money as an integer in minor units together with its currency. Never use floats.
- Search code must not know about individual suppliers. Adding a fourth one must not change it.
- Every supplier has contract tests against saved responses.
- One failed or slow supplier must never break or block the search.
- Queue jobs must be safe to run twice.
- Results must survive a page reload and a lost WebSocket connection.
- Mark cached prices as cached, and check a price again before it is selected.
- Keep simulated delays short in tests.
- Report cold and warm cache measurements separately.

## Code

- Write simple, readable code. A person must be able to explain every part of it.
- Use strict types in PHP and strict mode in TypeScript.
- Check library APIs in the official documentation for the installed version, not from memory.
- Add a dependency only when the project is clearly worse without it.
- Record important choices in `docs/decisions/`: problem, options, choice, cost. Keep each under 30 lines.

## Tests

- Test behaviour, not implementation details. Make sure an important test fails when the code is broken.
- Tests must not call live external services.
- Never weaken a test, a type or a static analysis rule only to get a green result.
- Before calling a task done, run the tests, static analysis and code style, and try the change in the running project.

## Working with several agents

- One lead agent owns the plan, the architecture, merging and the final check.
- Run at most three agents at once, only on independent tasks. Two agents never edit the same files. For parallel code use separate worktrees in `.local/worktrees/`.
- Give each agent a goal, its files, its limits, acceptance criteria and a check command.
- An agent's report is not proof. Review the diff and run the checks before merging.
- Code is reviewed by an agent that did not write it.

## Git

- Work in branches. Merge to `main` only when every CI check is green.
- Keep commits small, with messages that explain why.
- Never rewrite history that has been pushed.
- Commit with the author already configured in this repository. Do not change it.

## This repository is public

- Never commit `.env` files, keys, tokens, personal data, real customer data or anything from `.local/`.
- Check the staged diff for secrets before every commit.
- Use invented names and data only.
- Put a number in the README only if it can be reproduced: give the command, the conditions and the date.
- State limitations honestly. Never invent users, reviews or statistics.

## Keep these files current

| File | Purpose |
|---|---|
| `docs/PLAN.md` | Scope, architecture, stages, tasks and acceptance criteria |
| `docs/PROGRESS.md` | Done and verified, in progress, next step. Update after every task |
| `docs/ROADMAP.md` | What comes after the prototype |
| `CHANGELOG.md` | Changes that users will notice |

Documentation, code and commits are in simple English.
