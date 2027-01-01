# Train Ticket Booking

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

**In use:** NestJS, TypeScript, pnpm workspaces, Vitest

**Planned:** PostgreSQL, Redis, BullMQ, Next.js, RabbitMQ, Docker

## Run it locally

You need Node.js 24 and pnpm 11.

```bash
pnpm install
pnpm dev
```

The API runs at http://localhost:4000.

## Checks

```bash
pnpm lint
pnpm test
pnpm test:e2e
pnpm build
```

## Structure

```text
apps/
└── api/    NestJS backend
```
