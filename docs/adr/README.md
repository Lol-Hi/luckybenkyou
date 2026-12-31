# Architecture Decision Records

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-monorepo.md) | Use a monorepo for pipeline, contracts, DB, backend, and clients | Accepted |
| [0002](0002-python-data-pipeline.md) | Use Python for the offline data pipeline | Accepted |
| [0003](0003-go-backend.md) | Use Go with an in-memory content snapshot for the quiz backend | Accepted |
| [0004](0004-supabase-postgres.md) | Use Supabase Postgres with an isolated `content` schema | Accepted |
| [0005](0005-runtime-conjugation-rule-table.md) | Conjugate at request time in Go from a shared rule table | Accepted |
| [0006](0006-feature-bundles-and-template-syntax.md) | Use readable template aliases expanded into canonical feature bundles | Accepted |
| [0007](0007-candidate-pools.md) | Deduplicate slot candidates into shared candidate pools | Accepted (naming superseded by 0015) |
| [0008](0008-dataset-versioning.md) | Version datasets atomically via staging and live promotion | Accepted |
| [0009](0009-generated-data-out-of-git.md) | Keep generated pipeline data out of Git as build artifacts | Accepted |
| [0010](0010-react-and-expo-clients.md) | Build web in React and mobile in React Native (Expo) | Accepted |
| [0011](0011-single-answer-policy.md) | Enforce a single accepted answer per blank in v1 | Accepted |
| [0012](0012-contract-change-process.md) | Require ADR proposals before modifying `spec/` outside contract work | Accepted |
| [0013](0013-hosting-and-deployment.md) | Host DB on Supabase (`ap-southeast-1`), API on Cloud Run (`asia-southeast1`), and web on Vercel | Superseded by 0014 |
| [0014](0014-aws-lambda-backend-hosting.md) | Host Go API on AWS Lambda (`ap-southeast-1`) + Function URL for permanent zero-cost hosting | Accepted |
| [0015](0015-grammar-candidate-pools.md) | Use symmetric `vocab_*` and `grammar_*` candidate pool tables and fields | Accepted |
| [0016](0016-verb-collocation-pools.md) | Pre-compute cross-slot verb collocation pools in `data-pipeline/` and `content.slot_collocation_pools` | Accepted |
| [0017](0017-aligned-ruby-segments.md) | Emit optional kanji-aligned `RubySegment` arrays for blanks, choices, and hints from the Go API | Accepted |
