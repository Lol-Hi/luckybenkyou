# Backend (`backend/`)

Go HTTP service serving the LuckyBenkyou Quiz API. Loads the live `content` snapshot into memory, samples grammar forms and slot candidates deterministically from a seed, conjugates words at request time using rules generated from `spec/conjugation/`, and blanks target slots.

- `internal/conjugation/` is implemented in **WP4**.
- Remaining backend packages and HTTP server are implemented in **WP5**.
