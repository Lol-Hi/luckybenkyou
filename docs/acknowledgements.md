# Acknowledgements & Attribution

LuckyBenkyou relies on open linguistic datasets, open-source agent skills, and open-source developer tools.

---

## 1. Linguistic Data Sources

> Contains data from [OpenJLPT](https://github.com/evanclan/OpenJLPT) (CC BY-SA 4.0), which uses JMdict and KANJIDIC2 (EDRDG), Jonathan Waller's JLPT lists, and Tatoeba.

- **OpenJLPT** ([github.com/evanclan/OpenJLPT](https://github.com/evanclan/OpenJLPT)) — Vocabulary lists, JMdict cross-references, and part-of-speech metadata used by `data-pipeline/`, licensed under **[Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/)**.
- **Upstream resources credited by OpenJLPT ([`NOTICE.md`](https://github.com/evanclan/OpenJLPT/blob/main/NOTICE.md)):**
  - **JMdict & KANJIDIC2** — Compiled by the **Electronic Dictionary Research and Development Group (EDRDG)** ([edrdg.org](https://www.edrdg.org/)), licensed under **CC BY-SA 4.0** in conformance with the [EDRDG licence](https://www.edrdg.org/edrdg/licence.html).
  - **Jonathan Waller's JLPT Resources** ([tanos.co.uk/jlpt](https://www.tanos.co.uk/jlpt/)) — Community-standard N5–N1 level assignments and glosses, licensed under **CC BY**.
  - **Tatoeba** ([tatoeba.org](https://tatoeba.org)) — Example sentences, licensed under **[CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/)**.

**Compliance notes for LuckyBenkyou:**
- Any redistributed derivative vocabulary dataset generated from OpenJLPT must carry the **CC BY-SA 4.0** license and this attribution.
- Both `apps/web` (WP6) and `apps/mobile` (WP8) must display the attribution line above in their About / Credits view.
- Per OpenJLPT and EDRDG guidelines, `data-pipeline` refreshes from upstream monthly.

---

## 2. Vendored Agent Skills (`.agents/skills/`)

The following skills are checked into this repository under the **MIT License**:

| Skill(s) | Source Repository | Copyright | License |
|---|---|---|---|
| `grill-me` (adapted from `grill-me` + `grilling`) | [mattpocock/skills](https://github.com/mattpocock/skills) | Copyright (c) 2026 Matt Pocock | MIT |
| `critical-adversarial-review` | [rubenmarcus/agent-skills](https://github.com/rubenmarcus/agent-skills) | Copyright (c) 2026 Ruben Marcus | MIT |
| `systematic-debugging`, `verification-before-completion`, `test-driven-development` | [obra/superpowers](https://github.com/obra/superpowers) | Copyright (c) 2025 Jesse Vincent | MIT |

---

## 3. Core Frameworks & Tooling

LuckyBenkyou also builds on open-source ecosystems including PostgreSQL, Supabase CLI, Python (`uv`, `ruff`, `pyright`, Pydantic, pytest, psycopg), Go (`sqlc`, `oapi-codegen`, `pgx`), React, Vite, Expo, and Playwright. Full license notices for runtime and dev dependencies are tracked in each component's package manifest and lockfile.
