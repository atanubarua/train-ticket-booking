# Train Ticket Booking

[![Checks](https://github.com/atanubarua/train-ticket-booking/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/atanubarua/train-ticket-booking/actions/workflows/checks.yml)

A train ticket booking system for routes in Bangladesh, built with NestJS and TypeScript.

> **Status:** early development. The project structure is in place, and booking features are not built yet.

> **Unofficial portfolio project.** It is not connected to Bangladesh Railway and does not sell real tickets. Schedules, fares and passengers will be sample data.

## The problem

A train seat can be sold more than once on the same trip, as long as the journeys do not overlap.

| Journey | Same seat |
| --- | --- |
| Dhaka → Cumilla | Booked |
| Cumilla → Chattogram | Allowed |
| Bhairab Bazar → Feni | Blocked, overlaps both |

The system must keep this correct when many people try to book at the same moment.

## Planned features

1. **Core booking:** search, seat holds, payment and confirmation
2. **Web app:** search, seat map and checkout
3. **Operations:** cancellation, waitlist, QR tickets and live seats
4. **High traffic:** waiting room, messaging and a published load test

## Tech stack

**In use:** NestJS, TypeScript, PostgreSQL, TypeORM, Redis, BullMQ, Docker Compose, pnpm workspaces, Vitest

**Planned:** Next.js, RabbitMQ

## Run it locally

You need Node.js 24, pnpm 11 and Docker with Compose.

```bash
cp .env.example .env
docker compose up -d --wait
pnpm install
pnpm db:migrate
pnpm db:sample
pnpm dev
```

- API: http://localhost:4000
- API docs: http://localhost:4000/docs
- Health check: http://localhost:4000/health, which returns 503 if PostgreSQL or Redis is down

PostgreSQL uses port 54322 and Redis uses port 63790, on your own machine only. Change them in `.env` if they are taken.

`pnpm db:sample` adds two trains from Dhaka to Chattogram: Mahanagar Provati by day and Turna by night. **This is sample data, not an official timetable or price list.** It also adds `passenger@example.com`, `admin@example.com` and `checker@example.com`, all with the password `local_dev_only`. With `NODE_ENV=production` these users are not created. Running it again adds only what is missing.

```bash
docker compose down      # stop, and keep the data
docker compose down -v   # stop, and delete the data
```

## Settings

The API checks every setting when it starts, and stops with a list of problems if one is missing or not valid. Booking rules are settings too: `BOOKING_WINDOW_DAYS`, `SALE_OPENS_EAST`, `SALE_OPENS_WEST`, `SEAT_LIMIT` and `HOLD_MINUTES`. See `.env.example`.

## Trips

A trip is one train on one day. The API creates the trips of the booking window when it starts, and checks every hour for missing ones, so a new day is ready just after midnight in `Asia/Dhaka`. It skips the train's weekly off day. This is safe to run on many instances at once.

Each trip has its own copy of the stops and times. Changes to a train or a route only reach trips that do not exist yet.

## Seat holds

`POST /bookings` holds 1 to 4 seats for 10 minutes while the passenger pays. It holds all of them or none, and returns 409 if one is taken.

- Holds are kept only in PostgreSQL. A database rule makes it impossible to save two active journeys that overlap on one seat, whatever the code does
- People who want the same seat wait in a short queue, so a busy seat gives quick answers and no deadlocks
- A hold that is overdue counts as free at once, and the next booking ends it
- A BullMQ job ends each unpaid hold on time. A clean-up every minute finds holds whose job was lost, so the system does not depend on Redis for this

## Payments

No real money is used. A fake payment company runs inside the API, and you choose on its page how each payment ends.

- The passenger starts a payment with an `Idempotency-Key`. Clicking Pay twice, even in two tabs, returns the same payment
- The result comes as a signed message. It confirms the booking only if the signature, amount and currency are right and the hold has not ended
- The booking, its seats and the payment change in one transaction, and a repeated result changes nothing
- If the hold has ended, the money is returned and there is no ticket
- If no result arrives, a job asks the provider for it. The same job repeats refunds that did not work

## Accounts

- An access token works for 15 minutes. Send it as `Authorization: Bearer <token>`
- A refresh token works once and returns a new one. If an old one is used again, the whole session ends
- A session lasts for 30 days, then the user logs in again
- Passwords are hashed with Argon2id, and refresh tokens are stored only as hashes
- Login allows 5 attempts for one account and 30 in total from one IP address, every 15 minutes

New accounts are always passengers. To make the first admin, sign up and then run this. It also works for `checker`.

```bash
pnpm user:role rahim@example.com admin
```

Every endpoint needs a login unless it is marked `@Public()`. `@Roles('admin')` limits it to admins.

Behind a proxy, set `TRUSTED_PROXIES` to the number of proxies, or all users share one IP address.

## Errors

Every error except `/health` has the same format. `details` is only there when a field is not valid.

```json
{
  "code": "VALIDATION_FAILED",
  "message": "Some fields are not valid",
  "requestId": "3f0c9f6e-5d0e-4b0e-9a3c-6a1f2b7c8d9e",
  "details": [{ "field": "email", "message": "email must be an email" }]
}
```

The request ID is also in the `x-request-id` header and in the logs.

## Database changes

```bash
pnpm db:create src/database/migrations/add-something   # new empty migration
pnpm db:migrate                                        # run new migrations
pnpm db:undo                                           # undo the last one
pnpm db:reset                                          # delete all data and run everything again
```

Migrations are written by hand, and each new one is added to `migrations/index.ts`. Do not use TypeORM's `migration:generate` or `synchronize`: they remove rules written in raw SQL, such as the one that stops double booking.

## Checks

`pnpm test:e2e` needs PostgreSQL and Redis to be running. It creates its own database, named after `POSTGRES_DB` with `_test` added, and deletes everything in it on each run.

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

GitHub Actions runs all of these on every pull request and on every push to `main`.

## Structure

```text
apps/
└── api/    NestJS backend
```
