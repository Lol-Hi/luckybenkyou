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
- **Japanese WordNet (`omw-ja` 1.4)** ([compling.hss.ntu.edu.sg/wnja](https://compling.hss.ntu.edu.sg/wnja/)) — Developed by the **National Institute of Information and Communications Technology (NICT)**, used offline by `data-pipeline/` under the [WordNet License](https://wordnet.princeton.edu/license-and-commercial-use).
- **Open English Wordnet (`oewn` 2025)** ([en-word.net](https://en-word.net/)) — Used offline by `data-pipeline/` for interlingual hypernym traversal, licensed under **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**.

**Compliance notes for LuckyBenkyou:**
- Any redistributed derivative vocabulary dataset generated from OpenJLPT must carry the **CC BY-SA 4.0** license and this attribution.
- Both `apps/web` (WP6) and `apps/mobile` (WP8) must display the attribution line above in their About / Credits view.
- Per OpenJLPT and EDRDG guidelines, `data-pipeline` refreshes from upstream monthly.

---

## 2. Vendored Agent Skills (`.agents/skills/`)

The following skills are checked into this repository under permissive open-source or public-domain licenses:

| Skill(s) | Source Repository | Copyright | License |
|---|---|---|---|
| `grill-me` (adapted from `grill-me` + `grilling`) | [mattpocock/skills](https://github.com/mattpocock/skills) | Copyright (c) 2026 Matt Pocock | MIT |
| `critical-adversarial-review` | [rubenmarcus/agent-skills](https://github.com/rubenmarcus/agent-skills) | Copyright (c) 2026 Ruben Marcus | MIT |
| `systematic-debugging`, `verification-before-completion`, `test-driven-development` | [obra/superpowers](https://github.com/obra/superpowers) | Copyright (c) 2025 Jesse Vincent | MIT |
| `writing-clearly-and-concisely` (adapted with anti-filler rules from `humanizer`) | [obra/the-elements-of-style](https://github.com/obra/the-elements-of-style), [blader/humanizer](https://github.com/blader/humanizer) | William Strunk Jr. (1918); Copyright (c) 2025 Siqi Chen | Public Domain; MIT |
| `mermaid-diagrams` | [softaworks/agent-toolkit](https://github.com/softaworks/agent-toolkit) | Copyright (c) 2026 Leonardo Flores | MIT |
| `coding-standards` (and `references/{go,python,typescript}.md`) | [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills), [mattpocock/skills](https://github.com/mattpocock/skills), [affaan-m/everything-claude-code](https://github.com/affaan-m/everything-claude-code), [eduardo-sl/go-agent-skills](https://github.com/eduardo-sl/go-agent-skills) | Respective upstream authors | MIT |
| `code-documentation` (and `references/{go,python,typescript}.md`) | [eduardo-sl/go-agent-skills](https://github.com/eduardo-sl/go-agent-skills), [inthhq/agent-skills](https://github.com/inthhq/agent-skills) | Respective upstream authors | MIT |
| `ux-writing-and-heuristics` (and `references/patterns.md`) | [content-designer/ux-writing-skill](https://github.com/content-designer/ux-writing-skill), [wondelai/skills](https://github.com/wondelai/skills) (`ux-heuristics`) | Copyright (c) 2026 Christopher Greer; Copyright (c) 2025 Wondel.ai sp. z o.o. | MIT |

---

## 3. Core Frameworks & Tooling

LuckyBenkyou also builds on open-source ecosystems including PostgreSQL, Supabase CLI, Python (`uv`, `ruff`, `pyright`, Pydantic, pytest, psycopg), Go (`sqlc`, `oapi-codegen`, `pgx`), React, Vite, Expo, and Playwright. Full license notices for runtime and dev dependencies are tracked in each component's package manifest and lockfile.

- **Excalifont** ([github.com/excalidraw/excalidraw](https://github.com/excalidraw/excalidraw)) — Hand-drawn UI typeface bundled in `packages/sketch-kit/assets/fonts/` under the **SIL Open Font License 1.1** ([`OFL.txt`](../packages/sketch-kit/assets/fonts/OFL.txt)).
- **roughjs** ([roughjs.com](https://roughjs.com/)) — Sketchy vector path generator used in `packages/sketch-kit/`, licensed under **MIT**.
