# 0004: Supabase Postgres with Isolated Content Schema

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

The project uses Supabase Postgres for storing vocabulary and grammar data and will later add user accounts, authentication, and progress tracking.

## Decision

Separate database tables into a `content` schema (pipeline-written, backend-read) and a future `app` schema (user data). Exclude `content` from Supabase's auto-generated PostgREST API and enforce least-privilege roles (`pipeline_writer`, `backend_reader`). Manage all DDL via `supabase/migrations/`.

## Consequences

- Internal grammar tables and candidate pools are never accidentally exposed via public REST endpoints.
- One directory (`supabase/migrations/`) owns all schema changes.
- CI/CD workflows running on GitHub-hosted runners must use Supabase's Supavisor session pooler URL (IPv4-compatible) rather than the IPv6-only direct connection string.
