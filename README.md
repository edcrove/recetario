# Recetario

[![CI](https://github.com/edcrove/recetario/actions/workflows/ci.yml/badge.svg)](https://github.com/edcrove/recetario/actions/workflows/ci.yml)

![Node 22](https://img.shields.io/badge/node-22-brightgreen)
![pnpm 9.15](https://img.shields.io/badge/pnpm-9.15-orange)
![TypeScript 5.7](https://img.shields.io/badge/typescript-5.7-blue)
![Expo SDK 56](https://img.shields.io/badge/expo-56-blueviolet)
![Hono 4.13](https://img.shields.io/badge/hono-4.13-yellow)

An **agent-first** recipe and meal-planning app for a household. AI agents import and curate
recipes through MCP tools; the app never runs inference. The family uses the installable web app
(Expo) to plan the week, shop, cook step by step and see allergy warnings for everyone at the table.

## What it does

- **Recipes**: create, edit, scale portions, convert units, photos; import from a link (share it to the app, or paste it) or through your agent (MCP).
- **Week menu and shopping list**: plan meals per day, get a list grouped by aisle that skips what's in the pantry.
- **Pantry and "¿Qué cocino?"**: suggestions from what you have, using up what expires first.
- **Cook mode**: one step at a time, timers, screen kept awake, rating and notes at the end.
- **Household**: shared recipes and menu with roles; diners (a kid, a grandparent) whose allergies and diets warn everyone.
- **Nutrition**: daily and per-meal targets.
- **Your data**: download a JSON copy of everything you own from Perfil; what you opened stays readable offline.

## Quick start

```bash
# 1. Clone
git clone https://github.com/edcrove/recetario.git
cd recetario

# 2. Install dependencies
pnpm install

# 3. Start Postgres
docker compose up -d

# 4. Run all packages in dev mode
pnpm dev
```

See [CLAUDE.md](./CLAUDE.md) for the full developer guide, key commands, and architecture conventions.
Deploying: [API on Railway](docs/deploy/railway.md) · [installable app](docs/deploy/pwa.md).

## Stack

| Layer           | Technology                       |
| --------------- | -------------------------------- |
| Monorepo        | pnpm workspaces + Turborepo 2    |
| API             | Hono 4.13 on Node 22             |
| ORM             | Drizzle ORM 0.45 + PostgreSQL 17 |
| Mobile/Web      | Expo SDK 56 + Expo Router        |
| Agent interface | Model Context Protocol (MCP)     |
| Language        | TypeScript 5.7 (strict)          |
| Tests           | Vitest 4 + Playwright            |
| CI              | GitHub Actions                   |
