## What changed, and why

<!-- Write for a reader who was not in the conversation. What problem does this solve, and for whom? -->

## How it was checked

<!-- Which checks you ran, and what you looked at by hand (which screen, which file, which sizes). -->

## Before merging

- [ ] The change comes with a test whose name states the rule it pins down
- [ ] `ruff check .` and `pytest` pass in `backend/`
- [ ] `npm run lint`, `npm test` and `npm run build` pass in `frontend/`
- [ ] If a screen changed: `npm run test:e2e` passes against `docker compose up`
- [ ] If the `Deal` class changed: a migration is included, it only adds, and `data/schema.md` is updated
- [ ] If a usual range or a reading changed: the pull request names who on the deal team decided it
- [ ] If the API changed shape: the endpoint list or the response in `tests/test_api.py` was updated on purpose
- [ ] The README or CONTRIBUTING still describes what the tool does
