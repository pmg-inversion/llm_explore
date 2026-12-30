// Records the visual reference: still screenshots and short clips of the interface in motion.
// Runs against the Angular app with the sample data (BASE, default http://localhost:8090/).
// Writes $OUT/static/*.png and $OUT/motion/*.webm; make-media.sh turns the clips into GIF and MP4.
import { chromium } from 'playwright';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:8090/';
const OUT = process.env.OUT ?? '../examples';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
mkdirSync(`${OUT}/static`, { recursive: true });
mkdirSync(`${OUT}/motion`, { recursive: true });

const b = await chromium.launch();
const errs = [];

/* A visible cursor with a click ripple: headless video shows no mouse pointer of its own. */
const CURSOR = () => {
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.style.cssText = 'position:fixed;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgb(30 30 40/.35);border:2px solid #fff;box-shadow:0 0 0 1px rgb(0 0 0/.35);z-index:2147483647;pointer-events:none;transition:transform .12s';
    document.body.append(c);
    addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => { c.style.transform = 'scale(.6)'; }, true);
    addEventListener('mouseup', () => { c.style.transform = ''; }, true);
  });
};

async function open({ video, w = 1440, h = 880, dark = false, mobile = false }) {
  const ctx = await b.newContext({
    viewport: { width: w, height: h }, colorScheme: dark ? 'dark' : 'light', deviceScaleFactor: video ? 1 : 1.5,
    ...(mobile ? { isMobile: true, hasTouch: true } : {}),
    ...(video ? { recordVideo: { dir: `${OUT}/motion/raw`, size: { width: w, height: h } } } : {}),
  });
  const t0 = Date.now();
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  if (video) await p.addInitScript(CURSOR);
  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForSelector('#nodes .n.focus');
  await p.mouse.move(w / 2, h - 30);
  await p.waitForTimeout(video ? 600 : 0);
  return { ctx, p, start: (Date.now() - t0) / 1000 };
}

const wait = (p, ms) => p.waitForTimeout(ms);
/** Glide the mouse to the middle of an element, as a person would. */
// Mouse steps per glide. On the 3D canvas every move costs a redraw (~0.2 s headless), so canvas clips use few.
let STEPS = 22;
async function glide(p, loc, steps = STEPS) {
  let r = await loc.boundingBox({ timeout: 8000 }).catch(() => null);
  const vp = p.viewportSize();
  if (r && (r.y < 0 || r.y + r.height > vp.height)) {   // off screen (the panel below the fold): scroll it in first
    await loc.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await p.waitForTimeout(300);
    r = await loc.boundingBox();
  }
  if (!r) throw new Error('not visible: ' + loc);
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps });
}
async function tap(p, loc, pause = 250) { await glide(p, loc); await wait(p, pause); await p.mouse.down(); await p.mouse.up(); }
async function type(p, sel, text) {
  const inp = p.locator(sel).first();
  await tap(p, inp, 120);
  await inp.pressSequentially(text, { delay: 55 });
  await wait(p, 450); await p.keyboard.press('Enter');
}
const view = (p, name) => tap(p, p.getByRole('button', { name, exact: true }));
const card = (p, id) => p.locator(`#nodes .n[data-id="${id}"]`);

/* ---------- clips: each one shows a behaviour that a still cannot ---------- */
const CLIPS = {
  async 'focus-navigate'(p) {      // re-centre tween, hover highlight, history
    await wait(p, 900);
    await glide(p, card(p, 'pbill')); await wait(p, 700);
    // click without dwelling: a card hovered for 260 ms opens its peek over the neighbours
    await tap(p, card(p, 'e2'), 40); await wait(p, 1300);
    await tap(p, card(p, 'ep1'), 40); await wait(p, 1300);
    await tap(p, card(p, 'jpg'), 40); await wait(p, 1300);
    await tap(p, p.locator('#back')); await wait(p, 1100);
    await tap(p, p.locator('#back')); await wait(p, 1300);
  },
  async 'focus-peek'(p) {          // hover a card: its other links fan out without refocusing
    await wait(p, 700);
    for (const id of ['e2', 'crat', 'xora']) { await glide(p, card(p, id), 28); await wait(p, 1500); }
    await p.mouse.move(700, 840, { steps: 20 }); await wait(p, 600);
    await tap(p, card(p, 'xora'), 40); await wait(p, 1500);
  },
  async 'focus-tasks'(p) {         // task pills, thicker task lines, the header role filter
    await type(p, 'header input[type=search]', 'Port Tariff Engine'); await wait(p, 1400);
    const sel = p.locator('.tsel select').first();
    await glide(p, sel); await wait(p, 300);
    for (const r of ['t', 'r', 'a']) { await sel.selectOption(r); await wait(p, 1500); }
  },
  async 'map-trace'(p) {           // columns by layer, hover traces routes, then a route between two entities
    await view(p, 'Map'); await wait(p, 1200);
    for (const id of ['e2', 'ep1', 'xpg', 'dtar']) { const l = p.locator(`#mnodes .n[data-id="${id}"]`); if (await l.count()) { await glide(p, l, 26); await wait(p, 1100); } }
    await type(p, '#mapbar input[type=search]', 'Northwind Telecom'); await wait(p, 1500);
    for (const n of [1, 2, 3]) { const l = p.locator('#mnodes .n').nth(n); await glide(p, l, 24); await wait(p, 900); }
  },
  async '3d-stack'(p) {            // the layer stack: auto-rotation, drag, zoom, layer list, pies of the tasks layer
    await view(p, '3D layers'); STEPS = 6; await wait(p, 2600);
    await p.mouse.move(520, 420, { steps: 3 }); await p.mouse.down();
    await p.mouse.move(820, 360, { steps: 8 }); await p.mouse.move(700, 470, { steps: 6 }); await p.mouse.up(); await wait(p, 500);
    for (let i = 0; i < 5; i++) { await p.mouse.wheel(0, -160); await wait(p, 90); }
    await wait(p, 700);
    await glide(p, p.locator('.lh', { hasText: 'People' })); await wait(p, 1400);
    await glide(p, p.locator('.lh', { hasText: 'Jira tasks' })); await wait(p, 1400);
    await type(p, 'header input[type=search]', 'Ivan Petrov'); await wait(p, 1800);
  },
  async 'layer-plane'(p) {         // a layer flies forward as a plane; groupings regroup; copies tie together; back
    await view(p, '3D layers'); STEPS = 6; await wait(p, 1200);
    await tap(p, p.locator('.lh', { hasText: 'People' })); await wait(p, 1500);
    for (const g of ['Role / skill', 'Project', 'Org structure']) { await tap(p, p.locator('#gbar button', { hasText: g })); await wait(p, 1500); }
    await tap(p, p.locator('#gbar button', { hasText: 'Role / skill' })); await wait(p, 900);
    await p.mouse.move(300, 300, { steps: 3 });
    for (const [x, y] of [[420, 330], [640, 420], [860, 360]]) { await p.mouse.move(x, y, { steps: 6 }); await wait(p, 500); }
    await tap(p, p.locator('#pexit')); await wait(p, 1500);
  },
  async 'task-plane'(p) {          // the Jira tasks plane: groupings, status board, zoom out to status bars, +N more
    await view(p, '3D layers'); STEPS = 6; await wait(p, 1000);
    await tap(p, p.locator('.lh', { hasText: 'Jira tasks' })); await wait(p, 1700);
    await tap(p, p.locator('#gbar button', { hasText: 'Status' })); await wait(p, 1500);
    await p.mouse.move(640, 450, { steps: 4 });
    for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 300); await wait(p, 110); }
    await wait(p, 900);
    for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -300); await wait(p, 110); }
    await wait(p, 600);
    await tap(p, p.locator('#lyp summary', { hasText: 'To do' }).first()); await wait(p, 900);
    await tap(p, p.locator('#lyp summary', { hasText: 'Backlog' }).first()); await wait(p, 900);
    await tap(p, p.locator('#lyp [data-more]:visible').first()); await wait(p, 1300);
    await tap(p, p.locator('#tpl .tr').first()); await wait(p, 1400);
    await p.keyboard.press('Escape'); await wait(p, 500);
    await tap(p, p.locator('#gbar button', { hasText: 'People' })); await wait(p, 1500);
  },
  async 'matrix'(p) {              // people × epics follows the selection; hover a cell; open its tasks
    await type(p, 'header input[type=search]', 'PostgreSQL port 2027'); await wait(p, 600);
    await view(p, 'Matrix'); await wait(p, 1200);
    for (const n of [0, 3, 6, 9]) { const l = p.locator('button.mc').nth(n); if (await l.count()) { await glide(p, l, 18); await wait(p, 700); } }
    await tap(p, p.locator('button.mc').first()); await wait(p, 1200);
    await tap(p, p.locator('#tpl .tr').first()); await wait(p, 1300);
    await p.keyboard.press('Escape'); await wait(p, 400);
    await type(p, 'header input[type=search]', 'Ivan Petrov'); await wait(p, 1600);
  },
  async 'task-list'(p) {           // the panel's Jira card opens a task list: status chips, details, Open in Jira
    await type(p, 'header input[type=search]', 'Ivan Petrov'); await wait(p, 1200);
    await tap(p, p.locator('#pinfo .wr').first()); await wait(p, 1100);
    await tap(p, p.locator('.tpf button').nth(1)); await wait(p, 900);
    await tap(p, p.locator('.tpf button').first()); await wait(p, 700);
    await tap(p, p.locator('#tpl .tr').nth(1)); await wait(p, 1500);
    await tap(p, p.locator('#tpx')); await wait(p, 700);
  },
  async 'view-switch'(p) {         // switching views: each view owns its DOM, nothing of the last one lingers
    await wait(p, 600);
    STEPS = 8;
    for (const v of ['Map', '3D layers', 'Matrix', 'Focus', '3D layers', 'Focus']) { await view(p, v); await wait(p, 1100); }
  },
};

/* ---------- stills ---------- */
async function stills() {
  const { ctx, p } = await open({ video: false, w: 1440, h: 880 });
  const shot = async n => { await p.mouse.move(1430, 870); await wait(p, 250); await p.screenshot({ path: `${OUT}/static/${n}.png` }); };
  const shotHover = n => p.screenshot({ path: `${OUT}/static/${n}.png` });
  const go = async q => { await p.locator('header input[type=search]').first().fill(q); await wait(p, 400); await p.keyboard.press('Enter'); await wait(p, 1000); };
  const tab = async name => { await p.getByRole('button', { name, exact: true }).click(); await wait(p, 1200); };

  await shot('01-focus-component');                                  // Tariff Engine, the start
  await card(p, 'e2').hover(); await wait(p, 900); await shotHover('02-focus-peek');
  await go('Ivan Petrov'); await shot('03-focus-person-tasks');
  await go('Port Tariff Engine to PG'); await shot('04-focus-epic-task-group');
  await go('Oracle 19c'); await shot('05-focus-busy-hub');
  await go('Tariff Engine'); await tab('Map'); await shot('06-map-two-steps');
  await p.locator('#mnodes .n[data-id="e2"]').hover(); await wait(p, 500); await shotHover('07-map-hover-trace');
  await p.locator('#mapbar input[type=search]').fill('Northwind Telecom'); await wait(p, 400); await p.keyboard.press('Enter'); await wait(p, 1200);
  await shot('08-map-route');
  await p.getByRole('button', { name: 'Clear route' }).click().catch(() => {});
  await tab('3D layers'); await wait(p, 1500); await shot('09-3d-stack');
  await p.locator('.lh', { hasText: 'People' }).click(); await wait(p, 1500);
  await p.locator('#gbar button', { hasText: 'Role / skill' }).click(); await wait(p, 1200); await shot('10-plane-people-by-role');
  await p.keyboard.press('Escape'); await wait(p, 1200);
  await p.locator('.lh', { hasText: 'Products and components' }).click(); await wait(p, 1500); await shot('11-plane-product-structure');
  await p.keyboard.press('Escape'); await wait(p, 1200);
  await p.locator('.lh', { hasText: 'Jira tasks' }).click(); await wait(p, 1600); await shot('12-task-plane-epic');
  await p.locator('#gbar button', { hasText: 'Status' }).click(); await wait(p, 1300); await shot('13-task-plane-status-board');
  await p.mouse.move(700, 450); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 400); await wait(p, 80); }
  await wait(p, 500); await shot('14-task-plane-zoomed-out');
  await p.locator('#gbar button', { hasText: 'People' }).click(); await wait(p, 1300);
  await p.mouse.move(700, 450); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -400); await wait(p, 80); }   // undo the zoom-out
  await p.locator('#lyp summary').first().click(); await wait(p, 900);
  await p.locator('#lyp details[open] summary').nth(1).click(); await wait(p, 1200);                 // Development › its biggest team
  await shot('15-task-plane-people-zoomed-in');
  await p.keyboard.press('Escape'); await wait(p, 1200);
  await go('PostgreSQL port 2027'); await tab('Matrix'); await shot('16-matrix-project');
  await go('Ivan Petrov'); await tab('Focus');
  await p.locator('#pinfo .wr').first().click(); await wait(p, 900);
  await p.locator('#tpl .tr').first().click(); await wait(p, 400); await shot('17-task-list-details');
  await p.keyboard.press('Escape'); await wait(p, 300);
  await p.getByRole('button', { name: 'Browse all' }).click(); await wait(p, 700); await shot('18-browse-catalogue');
  await p.keyboard.press('Escape');
  await ctx.close();

  { // dark theme
    const { ctx, p } = await open({ video: false, w: 1440, h: 880, dark: true });
    await p.mouse.move(1430, 870); await wait(p, 500); await p.screenshot({ path: `${OUT}/static/19-dark-focus.png` });
    await p.getByRole('button', { name: '3D layers', exact: true }).click(); await wait(p, 1800);
    await p.locator('.lh', { hasText: 'Jira tasks' }).click(); await wait(p, 1600);
    await p.mouse.move(1430, 870); await p.screenshot({ path: `${OUT}/static/20-dark-task-plane.png` });
    await ctx.close();
  }
  { // phone
    const { ctx, p } = await open({ video: false, w: 390, h: 844, mobile: true });
    await wait(p, 500); await p.screenshot({ path: `${OUT}/static/21-phone-focus.png` });
    await ctx.close();
  }
}

if (!ONLY || ONLY.includes('stills')) { await stills(); console.log('stills done'); }
const trim = {};
for (const [name, run] of Object.entries(CLIPS)) {
  if (ONLY && !ONLY.includes(name)) continue;
  STEPS = 22;
  const { ctx, p, start } = await open({ video: true });
  trim[name] = Math.max(0, start - 0.3);
  try { await run(p); } catch (e) { console.log(`clip ${name}: ${e.message.split('\n')[0]}`); await p.screenshot({ path: `${OUT}/motion/raw/${name}-failed.png` }); errs.push(`clip ${name}`); }
  await wait(p, 400);
  const v = p.video();
  await ctx.close();
  renameSync(await v.path(), `${OUT}/motion/raw/${name}.webm`);
  console.log('clip', name);
}
// seconds of page loading at the start of each clip, cut by make-media.sh
if (Object.keys(trim).length) writeFileSync(`${OUT}/motion/raw/trim.txt`, Object.entries(trim).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('\n') + '\n');
await b.close();
console.log('errors:', errs.length ? errs.join(' | ') : 'none');
process.exit(errs.length ? 1 : 0);
