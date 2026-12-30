// Walkthrough of the debugging layout: mockup/index.html opened from file:// (no server).
// URL defaults to file:///site/index.html (mount the mockup folder at /site). Exits 1 on a failed check or any page error.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const URL = process.env.URL ?? 'file:///site/index.html';
const OUT = process.env.OUT ?? './shots';
mkdirSync(OUT, { recursive: true });

const fails = [];
const check = (name, ok, got) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${got !== undefined ? ' → ' + got : ''}`); if (!ok) fails.push(name); };
const txt = async l => ((await l.textContent()) ?? '').replace(/\s+/g, ' ').trim();

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 880 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => m.type() === 'error' && errs.push(m.text()));
const shot = n => p.screenshot({ path: `${OUT}/m${n}.png` });
const go = async q => { await p.locator('#q').fill(q); await p.keyboard.press('Enter'); await p.waitForTimeout(700); };
const hint = () => txt(p.locator('#hint'));

await p.goto(URL, { waitUntil: 'load' });
await p.evaluate(() => localStorage.clear());
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(600);

// the embedded sample data has the full volume
const vol = await p.evaluate(() => { const s = [...document.scripts].map(x => x.textContent).join('\n'), m = k => (s.match(new RegExp('const ' + k + ' = `([^`]*)`')) || [, ''])[1].split('\n').length; return { nodes: m('NODES'), tasks: m('TASKS') }; });
check('768 entities embedded', vol.nodes === 768, vol.nodes);
check('3644 tasks embedded', vol.tasks === 3644, vol.tasks);

// Focus: a person, task pills, Jira card, task list
await go('Ivan Petrov');
await shot('01-focus-ivan');
check('task pills on cards', (await p.locator('#nodes .n .tk:not(:empty)').count()) > 0);
check('Jira card by role', /14/.test(await txt(p.locator('#pinfo .wk'))), await txt(p.locator('#pinfo .wk')));
await p.locator('#pinfo [data-wk="a"]').click(); await p.waitForTimeout(300);
check('task list rows', (await p.locator('#tpl .tr').count()) === 14, await p.locator('#tpl .tr').count());
await p.locator('#tpl .tr').first().click(); await p.waitForTimeout(200);
await shot('02-tasklist');
await p.keyboard.press('Escape');

// an epic
await go('Port Tariff Engine');
check('epic shows a task-partner group', /Task assignees/.test((await p.locator('#labels .gl').allTextContents()).join(' | ')));
await shot('03-focus-epic');

// Map
await go('Tariff Engine');
await p.getByRole('button', { name: 'Map', exact: true }).click(); await p.waitForTimeout(800);
check('map hint', (await hint()).startsWith('Tariff Engine:'), await hint());
await shot('04-map');

// 3D stack and task plane
await p.getByRole('button', { name: '3D layers', exact: true }).click(); await p.waitForTimeout(1000);
await shot('05-3d');
await p.locator('.lh', { hasText: 'Jira tasks' }).click(); await p.mouse.move(500, 870); await p.waitForTimeout(1100);
await shot('06-plane-epic');
for (const g of ['status', 'people', 'comp', 'tech', 'sprint', 'age']) {
  await p.locator(`#gbar [data-g="${g}"]`).click(); await p.mouse.move(500, 870); await p.waitForTimeout(450);
  check(`plane ${g} renders`, (await p.locator('#lyp summary').count()) > 0, (await hint()).slice(0, 120));
  await shot(`07-plane-${g}`);
}
const more = p.locator('#lyp [data-more]:visible').first();
if (await more.count()) { await more.click(); await p.waitForTimeout(300); check('+N more opens a list', (await p.locator('#tpop h3').count()) === 1); await p.keyboard.press('Escape'); }
await p.locator('#gbar [data-g="epic"]').click(); await p.waitForTimeout(300);
for (let i = 0; i < 8; i++) { await p.mouse.move(600, 500); await p.mouse.wheel(0, 400); await p.waitForTimeout(40); }
await p.waitForTimeout(300);
await shot('08-plane-zoomed-out');
await p.locator('#lq').fill('blocked'); await p.waitForTimeout(400);
check('plane search', /131/.test(await hint()), await hint());
await p.locator('#lq').fill('');
await p.keyboard.press('Escape'); await p.waitForTimeout(800);

// Matrix and filters
await p.getByRole('button', { name: 'Matrix', exact: true }).click(); await p.waitForTimeout(500);
await go('PostgreSQL port 2027');
check('matrix cells', (await p.locator('button.mc').count()) > 0, await p.locator('button.mc').count());
await shot('09-matrix-pgp');
await p.selectOption('#trole', 't'); await p.waitForTimeout(300);
await shot('10-matrix-tester');
await p.selectOption('#trole', 'a'); await p.selectOption('#twin', '30');

check('no page errors', errs.length === 0, errs.length ? errs.join(' | ') : 'none');
await b.close();
console.log(fails.length ? `\n${fails.length} check(s) failed` : '\nall checks passed');
process.exit(fails.length ? 1 : 0);
