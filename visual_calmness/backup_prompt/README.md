# backup_prompt

This folder holds what is needed to rebuild Plexus from scratch: the entity graph app with its Focus, Map, 3D layers and
Matrix views and its Jira tasks layer, on Angular, Spring Boot and PostgreSQL in Docker. The rebuild gets the
same single-file debugging layout and test data of exactly the same volume.

| Path | What |
|---|---|
| `PROMPT.md` | The prompt to give a coding agent in an empty repository. It covers the domain model, the schema, the backend algorithms and the API, every view, the look (CSS tokens), the mockup (the debugging layout), the test data, the build order, the pitfalls already met, and the acceptance values. |
| `sample/core.mjs`, `sample/generate.mjs` | The seeded data generator (seed 20261228), copied as is from `tools/sample/`. Put it at `tools/sample/` in the new repository. It writes 768 entities, 2,777 links and 3,644 Jira tasks into the mockup and the SQL seed files, byte-identical to this build. |
| `examples/` | **The visual reference**: 21 stills and 10 clips of the interface in motion (GIF inline, MP4 for detail), with notes on what to look for and the timings to match. Open `examples/README.md`. |
| `e2e/` | Playwright walkthroughs of the app and the mockup, with screenshots and checks of the reference numbers, plus `record.mjs` and `make-media.sh`, which re-create `examples/` from any build. See `e2e/README.md`. |

## Use

1. Create an empty repository and copy `sample/` to `tools/sample/`.
2. Give `PROMPT.md` to the agent and ask it to follow it milestone by milestone (section 13).
3. After each milestone, run the walkthroughs in `e2e/` and compare the build with `examples/`, motion included.

The generator expects the `@sample-data` markers to exist in `mockup/index.html` already; the prompt
says how to lay the file out.

All the reference values in `PROMPT.md` were checked on 2026-12-30 against this repository's commit `4c68b65`. On that build, the backend unit tests pass,
`e2e/app.e2e.mjs` and `e2e/mockup.e2e.mjs` pass every check, and `generate.mjs` reproduces the committed data byte for byte.
