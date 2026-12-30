// Walkthrough of the Angular app (docker compose, http://localhost:8090) with the sample data.
// Screenshots go to $OUT (default ./shots). Exits 1 on a failed check or any page error.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:8090/';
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
const shot = n => p.screenshot({ path: `${OUT}/${n}.png` });
const go = async q => { await p.locator('header input[type=search]').first().fill(q); await p.waitForTimeout(400); await p.keyboard.press('Enter'); await p.waitForTimeout(900); };

await p.goto(BASE, { waitUntil: 'networkidle' });
await p.evaluate(() => localStorage.clear());
await p.reload({ waitUntil: 'networkidle' });
await p.waitForSelector('#nodes .n.focus');
check('starts on Tariff Engine', (await txt(p.locator('#nodes .n.focus'))).includes('Tariff Engine'));

// ---------- Focus: a person ----------
await go('Ivan Petrov');
await shot('01-focus-person');
check('task pills on cards', (await p.locator('#nodes .n .tk:not(:empty)').count()) > 0);
const card = (await p.locator('#pinfo .wr').allTextContents()).map(s => s.replace(/\s+/g, ' ').trim());
check('Jira card: 14 as assignee', /assignee.*14/.test(card[0] ?? ''), card[0]);
check('Jira card: 0 as tester', /tester\D*0/.test(card[1] ?? ''), card[1]);
check('Jira card: 7 as reporter', /reporter\D*7/.test(card[2] ?? ''), card[2]);

// ---------- task list ----------
await p.locator('#pinfo .wr').first().click(); await p.waitForTimeout(700);
check('task list opens', (await txt(p.locator('#tpt'))).includes('Ivan Petrov'), await txt(p.locator('#tpt')));
const n0 = await p.locator('#tpl .tr').count();
check('task list rows', n0 === 14, n0);
await p.locator('#tpl .tr').first().click(); await p.waitForTimeout(200);
check('task details expand', (await p.locator('.td').count()) === 1);
await shot('02-task-list');
const chip = p.locator('.tpf button').nth(1); await chip.click(); await p.waitForTimeout(500);
check('status chip filters', (await p.locator('#tpl .tr').count()) < n0, await txt(chip));
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
check('Esc closes the list', (await p.locator('#tpop').count()) === 0);

// ---------- Focus: an epic, role filter ----------
await go('Port Tariff Engine to PG');
const labels = (await p.locator('#labels .gl').allTextContents()).join(' | ');
check('epic shows a task-partner group', /Task assignees/.test(labels), labels);
await shot('03-focus-epic');
await p.locator('.tsel select').first().selectOption('t'); await p.waitForTimeout(800);
check('tester role changes the group', /Task testers/.test((await p.locator('#labels .gl').allTextContents()).join(' | ')));
await p.locator('.tsel select').first().selectOption('a'); await p.waitForTimeout(500);

// ---------- Map ----------
await go('Tariff Engine');
await p.getByRole('button', { name: 'Map', exact: true }).click(); await p.waitForTimeout(900);
check('map hint', (await txt(p.locator('#hint'))).startsWith('Tariff Engine: 16 direct links, 36 more at two steps'), await txt(p.locator('#hint')));
await shot('04-map');

// ---------- Matrix ----------
await go('PostgreSQL port 2027');
await p.getByRole('button', { name: 'Matrix', exact: true }).click(); await p.waitForTimeout(800);
const cells = await p.locator('button.mc').count();
check('matrix cells (PostgreSQL port 2027)', cells === 26, cells);
await p.locator('button.mc').first().hover(); await p.waitForTimeout(200);
check('cell hint', /task.*Click to list them/.test(await txt(p.locator('#hint'))));
await shot('05-matrix');
await p.locator('button.mc').first().click(); await p.waitForTimeout(700);
check('cell opens its tasks', (await p.locator('#tpop').count()) === 1);
await p.keyboard.press('Escape');

// ---------- 3D stack ----------
await p.getByRole('button', { name: '3D layers', exact: true }).click(); await p.waitForTimeout(1500);
await p.mouse.move(700, 450); await p.waitForTimeout(300);
await shot('06-3d');
check('Jira tasks layer listed', (await p.locator('.lh', { hasText: 'Jira tasks' }).count()) === 1);

// ---------- task plane, every grouping ----------
await p.locator('.lh', { hasText: 'Jira tasks' }).click(); await p.mouse.move(500, 870); await p.waitForTimeout(1500);
await shot('07-plane-epic');
const expectBoxes = { 'Status': 5, 'People': 5, 'Component': 18, 'Technology': 7, 'Sprint': 5, 'Age': 5 };
for (const [g, n] of Object.entries(expectBoxes)) {
  await p.locator('#gbar button', { hasText: g }).click(); await p.waitForTimeout(900);
  const top = await p.locator('#lyp > details.pg').count();
  check(`plane ${g}: ${n} top boxes`, top === n, `${top} · ${await txt(p.locator('#lyp .pt'))}`);
  await shot(`08-plane-${g.toLowerCase()}`);
}
// status board: Backlog "+N more" lists 287 tasks
await p.locator('#gbar button', { hasText: 'Status' }).click(); await p.waitForTimeout(900);
await p.locator('#lyp summary', { hasText: 'To do' }).first().click(); await p.waitForTimeout(500);
await p.locator('#lyp summary', { hasText: 'Backlog' }).first().click(); await p.waitForTimeout(500);
await p.locator('#lyp [data-more]:visible').first().click(); await p.waitForTimeout(900);
check('+N more lists the box', /287 tasks/.test(await txt(p.locator('.tph small'))), await txt(p.locator('.tph small')));
check('first page of 50', (await p.locator('#tpl .tr').count()) === 50);
await p.locator('.tpm').click(); await p.waitForTimeout(700);
check('show more pages to 100', (await p.locator('#tpl .tr').count()) === 100);
await p.keyboard.press('Escape'); await p.waitForTimeout(200);

// search on the plane
await p.locator('#gbar button', { hasText: 'Project → epic' }).click(); await p.waitForTimeout(900);
await p.locator('#lq').fill('blocked'); await p.waitForTimeout(1200);
check('plane search counts matches', /131/.test(await txt(p.locator('#hint'))), await txt(p.locator('#hint')));
await shot('09-plane-search');
await p.locator('#lq').fill(''); await p.waitForTimeout(800);

// a task cell opens its details
await p.locator('#lyp summary').first().click(); await p.waitForTimeout(700);
await p.locator('#lyp [data-k]:visible').first().click(); await p.waitForTimeout(700);
check('task cell opens the list', (await p.locator('#tpop').count()) === 1, await txt(p.locator('#tpt')));
await shot('10-plane-task');
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
check('plane stays open after Esc on the list', (await p.locator('#gbar').count()) === 1);

// zoomed far out: status bars
for (let i = 0; i < 6; i++) { await p.mouse.move(500, 500); await p.mouse.wheel(0, 400); await p.waitForTimeout(80); }
await p.waitForTimeout(300);
await shot('11-plane-zoomed-out');

// window "all"
await p.locator('.tsel select').nth(1).selectOption('-1'); await p.waitForTimeout(1500);
check('window all: 3644 tasks', /3644|3,644/.test(await txt(p.locator('#hint'))), await txt(p.locator('#hint')));
await p.locator('.tsel select').nth(1).selectOption('30');
await p.keyboard.press('Escape'); await p.waitForTimeout(900);

// ---------- notes round trip (PUT through nginx: the CORS / Host pitfall) ----------
await p.getByRole('button', { name: 'Focus', exact: true }).click(); await p.waitForTimeout(600);
await go('Scheduler');
const before = await txt(p.locator('#pinfo .note'));
await p.getByRole('button', { name: 'Edit notes' }).click();
await p.locator('#notes').fill(before + ' (e2e)');
await p.getByRole('button', { name: 'Save' }).click(); await p.waitForTimeout(800);
check('notes saved', (await txt(p.locator('#pinfo .note'))).endsWith('(e2e)'));
await p.getByRole('button', { name: 'Edit notes' }).click();
await p.locator('#notes').fill(before === 'No notes yet.' ? '' : before);
await p.getByRole('button', { name: 'Save' }).click(); await p.waitForTimeout(800);

check('no page errors', errs.length === 0, errs.length ? errs.join(' | ') : 'none');
await b.close();
console.log(fails.length ? `\n${fails.length} check(s) failed` : '\nall checks passed');
process.exit(fails.length ? 1 : 0);
