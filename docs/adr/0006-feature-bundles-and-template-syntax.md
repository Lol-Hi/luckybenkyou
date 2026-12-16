# 0006: Feature Bundles and Readable Template Syntax

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Flat form strings (`plain`, `present`, `past`, `adj`) are ambiguous across roles and do not scale to N1 constructions or register/voice/polarity combinations. Conversely, writing raw feature dictionaries everywhere makes `grammar_templates` hard to author and review.

## Decision

Define canonical feature bundles (`shape`, `tense`, `polarity`, `politeness`, `voice`, `desire`) and named aliases (`ta`, `nai`, `te`, `masu`, `dict`, `bare`, etc.) in `spec/forms.yaml`. Templates use readable `form` / `forms` / `vary` syntax, `follows` by slot ID, explicit `Particle` slots, and a `Fixed` role (surface or lexeme). `data-pipeline` expands these into canonical bundles and `<template_id>#...` form IDs.

## Consequences

- Authors retain concise, textbook-like templates (including mixed-tense patterns such as `Vたほうがいい`).
- Downstream consumers only deal with normalized, unambiguous feature bundles and collision-free form IDs.
- Nested grammar matching checks both role constraints and result feature bundles.
