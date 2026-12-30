# Debugging and verification harness

These are Playwright walkthroughs of every view and feature with the sample data. Each one takes
screenshots, checks the reference numbers from `../PROMPT.md` section 12, and fails on any failed
check or browser console error.

| Script | Target |
|---|---|
| `app.e2e.mjs` | The Angular app from `docker compose up -d --build`, at `http://localhost:8090/` (override with `BASE`). It writes to the database once: it saves a note on the Scheduler, then restores it. |
| `mockup.e2e.mjs` | The debugging layout, `mockup/index.html`, opened from `file://`. No server is needed. |

Run both in the Playwright image. It has the browsers; `npm i` adds the pinned `playwright` package,
so nothing is installed on the host.

```bash
# from this folder; screenshots land in ./shots
docker run --rm --network host -v "$PWD":/work -w /work -e OUT=/work/shots \
  mcr.microsoft.com/playwright:v1.49.1-noble sh -c "npm i --silent && node app.e2e.mjs"

docker run --rm -v "$PWD":/work -v /path/to/repo/mockup:/site:ro -w /work -e OUT=/work/shots \
  mcr.microsoft.com/playwright:v1.49.1-noble sh -c "npm i --silent && node mockup.e2e.mjs"
```

Each check prints one line, `ok` or `FAIL`, with what it found, and the last line sums them up. Look
at the screenshots as well: a passing run does not prove that the layout reads well.

## Recording the visual reference

`record.mjs` re-creates `../examples/` from a running app:

- the 21 stills (Focus, Map, 3D, the planes, the task plane, the matrix, the task list, the catalogue, the dark theme, a phone);
- the 10 scripted clips of the interface in motion, with a visible cursor drawn into the page.

`make-media.sh` then turns the raw WebM clips into MP4 (full size) and GIF (640 px, 8 fps). It
installs ffmpeg in the container if it is missing, which is why the commands below run as root and
hand the files back to your user at the end.

```bash
docker run --rm --network host -v "$PWD/..":/work -w /work/e2e -e OUT=/work/examples \
  mcr.microsoft.com/playwright:v1.49.1-noble \
  sh -c "npm i --silent && node record.mjs && ./make-media.sh; chown -R $(id -u):$(id -g) /work/examples /work/e2e/node_modules"
```

`ONLY=stills,focus-peek` records just the parts you name; the names are the keys of `CLIPS` in `record.mjs`.
Each clip is cut to start when its scenario starts, so the page loading is not in it. The whole run takes about 10 minutes.
