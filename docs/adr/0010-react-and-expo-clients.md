# 0010: React Web and React Native (Expo) Clients

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

The project plans both a TypeScript React web application and a cross-platform mobile application.

## Decision

Organize JavaScript/TypeScript code as a `pnpm` workspace (`apps/web` using Vite + React + TS, `apps/mobile` using Expo / React Native) sharing `packages/api-client` (OpenAPI-generated types and fetch client) and `packages/quiz-core` (answer normalization, furigana segment helpers, quiz state).

## Consequences

- Single TypeScript ecosystem across web and mobile for API contracts, normalization, and quiz logic.
- Web MVP can proceed immediately in WP6 while mobile follows cleanly in WP8 without duplicating business logic.
