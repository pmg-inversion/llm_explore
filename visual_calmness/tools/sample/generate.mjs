#!/usr/bin/env node
/*
 * Builds the sample company used by the mockup and by the backend's sample data.
 *
 *   node tools/sample/generate.mjs
 *
 * Writes:
 *   mockup/index.html                                   the block between the @sample-data markers
 *   backend/src/main/resources/db/sample/sample-data.sql
 *
 * The hand-made core (core.mjs) is kept as is; around it a seeded generator adds departments, teams,
 * a few hundred people, products, components, projects, epics, subject areas, platforms and clients,
 * so the views can be tried at a realistic size. The output is the same on every run.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NODES as CORE_NODES, EDGES as CORE_EDGES, NOTES } from './core.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/* ---------- seeded random ---------- */
let seed = 20261228;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = a => a[Math.floor(rnd() * a.length)];
const chance = p => rnd() < p;
const sample = (a, k) => { const c = [...a], out = []; while (out.length < k && c.length) out.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return out; };

/* ---------- model ---------- */
const N = new Map();          // id -> {id,type,title,sub,par:[],attrs:{}}
const E = [];                 // [s,d,t,c]
const ekeys = new Set();
const node = (id, type, title, sub = '', par = [], attrs = {}) => {
  if (N.has(id)) throw new Error('duplicate id ' + id);
  N.set(id, { id, type, title, sub, par: [].concat(par).filter(Boolean), attrs });
  return id;
};
const edge = (s, d, t, c = 0) => {
  if (!N.has(s) || !N.has(d)) throw new Error(`edge to unknown node ${s} ${d} ${t}`);
  const k = `${s} ${d} ${t}`;
  if (s === d || ekeys.has(k)) return;
  ekeys.add(k); E.push([s, d, t, c]);
};
const attr = (id, k, ...v) => { const a = N.get(id).attrs; a[k] = [...new Set([...(a[k] || []), ...v])]; };

/* ---------- core ---------- */
CORE_NODES.trim().split('\n').forEach(l => { const [id, type, title, sub, par] = l.split('|'); node(id, type, title, sub, par ? par.split(',') : []); });
CORE_EDGES.replace(/\n/g, '').split('|').forEach(x => { const [s, d, t, c] = x.trim().split(' '); edge(s, d, t, c ? +c : 0); });

const ROLES = { e1: ['Management', 'Development'], e2: ['Development'], e3: ['Development'], e4: ['DBA', 'DevOps'], e5: ['DBA', 'Development'],
  e6: ['Development', 'DevOps'], e7: ['Analysis'], e8: ['Management'], e9: ['Testing', 'Management'], e10: ['Support'], e11: ['Support', 'DBA'],
  e12: ['Development', 'Management'], e13: ['Development', 'Design'], e14: ['Data', 'Development'], e15: ['Documentation', 'Analysis'],
  e16: ['Development', 'DevOps'], e17: ['Testing'], e18: ['Support', 'Management'] };
const LOCATIONS = ['Riga', 'Riga', 'Belgrade', 'Belgrade', 'Tbilisi', 'Almaty', 'Yerevan', 'Remote', 'Remote'];
Object.entries(ROLES).forEach(([id, r]) => { attr(id, 'role', ...r); attr(id, 'location', pick(LOCATIONS)); });
[['jpg', 'Active'], ['jnw', 'Active'], ['jsup', 'Active'], ['jperf', 'Planned']].forEach(([id, s]) => attr(id, 'status', s));
[['ep1', 'In progress', '2027 Q1'], ['ep2', 'In progress', '2027 Q2'], ['ep3', 'Planned', '2027 Q3'], ['ep4', 'In progress', '2027 Q1'],
 ['ep5', 'In progress', '2027 Q1'], ['ep6', 'Planned', '2027 Q1'], ['ep7', 'Planned', '2027 Q2']].forEach(([id, s, q]) => { attr(id, 'status', s); attr(id, 'quarter', q); });
[['knw', 'Telecom', 'Baltics'], ['kbb', 'Energy', 'Nordics'], ['kar', 'Banking', 'Central Europe']].forEach(([id, i, r]) => { attr(id, 'industry', i); attr(id, 'region', r); });
const CORE_STACK = { ctar: ['PL/SQL', 'Java'], ctax: ['PL/SQL'], cdisc: ['PL/SQL'], crat: ['PL/SQL', 'Java'], cinv: ['Java'], cpay: ['Java'],
  creg: ['Java'], ccc: ['TypeScript'], ccmp: ['TypeScript', 'Java'], cetl: ['Python'], ccon: ['Python'], csch: ['Go'], crd: ['TypeScript'], cexp: ['Java'] };
Object.entries(CORE_STACK).forEach(([id, s]) => attr(id, 'stack', ...s));

/* ---------- platforms ---------- */
node('xms', 'env', 'MS SQL Server 2022', 'DBMS', 'xdb');
node('xch', 'env', 'ClickHouse 24', 'DBMS', 'xdb');
node('xrd', 'env', 'Redis 7', 'Key-value store', 'xdb');
node('xrt', 'env', 'Runtimes', 'Platform group');
node('xjv', 'env', 'Java 21', 'Runtime', 'xrt');
node('xnd', 'env', 'Node.js 22', 'Runtime', 'xrt');
node('xpy', 'env', 'Python 3.12', 'Runtime', 'xrt');
node('xnet', 'env', '.NET 8', 'Runtime', 'xrt');
node('xgo', 'env', 'Go 1.23', 'Runtime', 'xrt');
node('xorc', 'env', 'Orchestration', 'Platform group');
node('xk8', 'env', 'Kubernetes', 'Orchestration', 'xorc');
node('xos', 'env', 'OpenShift 4', 'Orchestration', 'xorc');
node('xvm', 'env', 'VMware VMs', 'Virtualisation', 'xorc');
node('xmq', 'env', 'Messaging', 'Platform group');
node('xkf', 'env', 'Kafka', 'Message broker', 'xmq');
node('xrb', 'env', 'RabbitMQ', 'Message broker', 'xmq');
const RUNTIME = { Java: 'xjv', Kotlin: 'xjv', TypeScript: 'xnd', Python: 'xpy', 'C#': 'xnet', Go: 'xgo' };
const DBS = ['xora', 'xpg', 'xms', 'xch', 'xrd'];
const ORCH = ['xk8', 'xk8', 'xos', 'xvm'];
// the core components get runtime and orchestration platforms too
Object.entries(CORE_STACK).forEach(([id, s]) => { s.forEach(x => RUNTIME[x] && edge(id, RUNTIME[x], 'runs')); edge(id, id.startsWith('ce') || id.startsWith('cc') || id === 'csch' ? 'xk8' : 'xvm', 'runs'); });
edge('ccon', 'xkf', 'runs'); edge('cetl', 'xch', 'runs');

/* ---------- subject areas ---------- */
const DOM = [
  ['dfrd', 'Fraud and risk', [['dsco', 'Scoring models'], ['dcase', 'Case handling']]],
  ['dids', 'Identity and access', [['dauth', 'Authentication'], ['dcons', 'Consent and privacy']]],
  ['dord', 'Order management', [['dcat', 'Product catalogue'], ['dful', 'Fulfilment']]],
  ['dpay', 'Payments', [['dcard', 'Card payments'], ['dset', 'Settlement']]],
  ['dloy', 'Loyalty and rewards', [['dpts', 'Points and tiers']]],
  ['ddoc', 'Document management', [['dret', 'Retention rules'], ['dsig', 'E-signature']]],
  ['dreg', 'Regulatory reporting', [['dgdpr', 'GDPR'], ['dtrep', 'Tax reporting']]],
  ['dchn', 'Digital channels', [['dmux', 'Mobile UX'], ['dnot', 'Notifications']]],
  ['dfld', 'Field operations', [['dsch', 'Crew scheduling'], ['dinvt', 'Stock and inventory']]],
];
DOM.forEach(([id, t, subs]) => { node(id, 'domain', t, 'Subject area'); subs.forEach(([s, st]) => node(s, 'domain', st, 'Section', id)); });
node('droam', 'domain', 'Roaming', 'Section', 'dtel');
node('dicx', 'domain', 'Interconnect', 'Section', 'dtel');

/* ---------- products and components ---------- */
// id, title, owning teams, subject sections, main db, stacks, components [name, modules?]
const PRODUCTS = [
  ['pmob', 'Mobile Self-care', ['tmob'], ['dmux', 'dnot', 'dcus'], 'xpg', ['Kotlin', 'TypeScript'], [['App shell'], ['Account screens', ['Bills', 'Top-up']], ['Push gateway'], ['Offline cache'], ['Feature flags']]],
  ['pptl', 'Partner Portal', ['tcrm', 'tux'], ['dcus', 'dcons'], 'xpg', ['TypeScript', 'Java'], [['Partner onboarding'], ['Commission reports'], ['Partner API'], ['Portal UI']]],
  ['pfrd', 'Fraud Guard', ['tfrd'], ['dsco', 'dcase'], 'xch', ['Python', 'Java'], [['Rule engine', ['Velocity rules', 'Geo rules']], ['Scoring service'], ['Case manager'], ['Alert inbox'], ['Watchlists'], ['Model registry']]],
  ['pord', 'Order Hub', ['tord'], ['dcat', 'dful'], 'xpg', ['Java'], [['Order capture'], ['Product catalogue', ['Offers', 'Bundles']], ['Fulfilment orchestrator'], ['Order tracking'], ['Returns']]],
  ['ppgw', 'Payment Gateway', ['tpay'], ['dcard', 'dset'], 'xpg', ['Go', 'Java'], [['Card router'], ['Tokenisation vault'], ['Settlement batch'], ['Refunds'], ['3-D Secure'], ['Merchant console']]],
  ['pidm', 'Identity Service', ['tid'], ['dauth', 'dcons'], 'xpg', ['Java', 'Go'], [['Login and SSO', ['OIDC provider', 'SAML bridge']], ['User directory'], ['Consent store'], ['Audit trail'], ['MFA']]],
  ['pntf', 'Notification Center', ['tgw'], ['dnot'], 'xpg', ['Go', 'TypeScript'], [['Template studio'], ['SMS adapter'], ['E-mail adapter'], ['Delivery tracker']]],
  ['parc', 'Document Archive', ['trep'], ['dret', 'dsig'], 'xms', ['C#'], [['Ingest service'], ['Retention engine'], ['Full-text search'], ['E-signature'], ['Archive viewer']]],
  ['ploy', 'Loyalty Engine', ['tcrm'], ['dpts'], 'xpg', ['Java'], [['Points ledger'], ['Tier rules'], ['Rewards catalogue'], ['Partner earn and burn']]],
  ['pinv', 'Inventory Manager', ['tord'], ['dinvt'], 'xora', ['Java', 'PL/SQL'], [['Stock ledger'], ['Warehouse sync'], ['Reservations'], ['Replenishment']]],
  ['pana', 'Analytics Cloud', ['tdata', 'tbi'], ['dfin', 'dint'], 'xch', ['Python', 'TypeScript'], [['Data lake loader'], ['Semantic layer'], ['Dashboards'], ['Notebook service'], ['Usage metering']]],
  ['pfsv', 'Field Service', ['tmob'], ['dsch', 'dinvt'], 'xms', ['C#', 'Kotlin'], [['Crew planner'], ['Mobile work orders'], ['Route optimiser'], ['Parts usage']]],
  ['pctr', 'Contract Manager', ['tbill'], ['dsig', 'dfin'], 'xora', ['Java', 'PL/SQL'], [['Contract register'], ['Renewal workflow'], ['Clause library'], ['Approvals']]],
  ['ppri', 'Pricing Studio', ['tbill'], ['dtar', 'dcat'], 'xora', ['Java', 'TypeScript'], [['Price plan editor'], ['Simulation'], ['Publication'], ['Price history']]],
];
const TEAM_PRODUCTS = { tcore: ['pbill', 'pgw'], tbill: ['pbill'], tcrm: ['pcrm'], tdata: ['pgw', 'prep'], trep: ['prep'], tgw: ['pgw'] };
const compsOf = {};               // product -> component ids (components and modules)
const coreProductComps = { pbill: ['ctar', 'ctax', 'cdisc', 'crat', 'cinv', 'cpay'], pcrm: ['creg', 'ccc', 'ccmp'], pgw: ['cetl', 'ccon', 'csch'], prep: ['crd', 'cexp'] };
Object.assign(compsOf, coreProductComps);
const domOf = { pbill: ['dtar', 'dtax', 'dfin'], pcrm: ['dcus'], pgw: ['dint'], prep: ['dfin'] };
const dbOf = { pbill: 'xora', pcrm: 'xpg', pgw: 'xpg', prep: 'xpg' };
let cn = 0;
PRODUCTS.forEach(([pid, title, teams, doms, db, stacks, comps]) => {
  node(pid, 'product', title, 'Product');
  teams.forEach(t => (TEAM_PRODUCTS[t] = TEAM_PRODUCTS[t] || []).push(pid));
  compsOf[pid] = []; domOf[pid] = doms; dbOf[pid] = db;
  const addComp = (name, par, kind) => {
    const id = 'c' + pid.slice(1) + (++cn);
    node(id, 'component', name, kind, par);
    compsOf[pid].push(id);
    const st = sample(stacks, chance(.3) ? 2 : 1);
    attr(id, 'stack', ...st);
    edge(id, db, 'runs');
    if (chance(.15)) edge(id, pick(DBS.filter(x => x !== db)), 'runs');
    st.forEach(s => RUNTIME[s] && edge(id, RUNTIME[s], 'runs'));
    edge(id, pick(ORCH), 'runs');
    if (chance(.25)) edge(id, pick(['xkf', 'xkf', 'xrb']), 'runs');
    edge(id, pick(doms), 'area');
    return id;
  };
  comps.forEach(([name, mods]) => {
    const c = addComp(name, pid, 'Component');
    (mods || []).forEach(m => addComp(m, c, 'Module'));
  });
});

/* ---------- organisation and people ---------- */
const DEPTS = [
  ['ops', 'Infrastructure and DevOps', [['tsre', 'SRE team', ['DevOps'], [['Development', .3]]], ['tdba', 'DBA group', ['DBA'], [['DevOps', .3], ['Development', .15]]], ['tcloud', 'Cloud platform team', ['DevOps'], [['Development', .2]]]]],
  ['ana', 'Analytics', [['tbi', 'BI team', ['Data'], [['Analysis', .4]]], ['tds', 'Data science', ['Data'], [['Development', .35]]]]],
  ['ux', 'Product design', [['tux', 'UX research and design', ['Design'], [['Analysis', .3], ['Development', .15]]]]],
];
DEPTS.forEach(([id, t]) => node(id, 'dept', t, 'Department', 'co'));
// new teams in existing departments, plus the people of the existing core teams
const TEAMS = [
  // id, title, parent, primary roles, [secondary role, probability], size
  ['tcore', null, 'dev', ['Development'], [['DevOps', .3], ['DBA', .15]], 9],
  ['tbill', null, 'dev', ['Development'], [['DevOps', .15], ['Analysis', .1]], 10],
  ['tcrm', null, 'dev', ['Development'], [['Design', .2], ['DevOps', .1]], 10],
  ['tdata', null, 'dev', ['Data'], [['Development', .45]], 7],
  ['tgw', 'Gateway team', 'dev', ['Development'], [['DevOps', .25]], 9],
  ['trep', 'Reporting team', 'dev', ['Development'], [['Data', .3]], 8],
  ['tmob', 'Mobile team', 'dev', ['Development'], [['Design', .25], ['Testing', .1]], 12],
  ['tid', 'Identity team', 'dev', ['Development'], [['DevOps', .2]], 8],
  ['tpay', 'Payments team', 'dev', ['Development'], [['DevOps', .2], ['DBA', .1]], 10],
  ['tord', 'Order management team', 'dev', ['Development'], [['Analysis', .15], ['DevOps', .1]], 13],
  ['tfrd', 'Fraud team', 'dev', ['Development'], [['Data', .45]], 8],
  ['tqab', 'Billing QA', 'qa', ['Testing'], [['Development', .2], ['Analysis', .15]], 8],
  ['tqac', 'CRM and channels QA', 'qa', ['Testing'], [['Development', .2]], 8],
  ['tqaa', 'Test automation', 'qa', ['Testing', 'Development'], [['DevOps', .35]], 7],
  ['tl1', 'Service desk L1', 'sup', ['Support'], [['Documentation', .1]], 14],
  ['tl2', 'Product support L2', 'sup', ['Support'], [['DBA', .12], ['Testing', .1]], 12],
  ['tl3', 'Expert support L3', 'sup', ['Support'], [['Development', .5], ['DBA', .2]], 8],
  ['tdm', 'Delivery managers', 'pmo', ['Management'], [['Analysis', .3]], 7],
  ['tba', 'Business analysis', 'pmo', ['Analysis'], [['Testing', .2], ['Documentation', .15]], 10],
  ['tdoc', 'Documentation', 'pmo', ['Documentation'], [['Analysis', .3]], 5],
  ['tsre', null, 'ops', ...DEPTS[0][2][0].slice(2), 9],
  ['tdba', null, 'ops', ...DEPTS[0][2][1].slice(2), 6],
  ['tcloud', null, 'ops', ...DEPTS[0][2][2].slice(2), 8],
  ['tbi', null, 'ana', ...DEPTS[1][2][0].slice(2), 8],
  ['tds', null, 'ana', ...DEPTS[1][2][1].slice(2), 6],
  ['tux', null, 'ux', ...DEPTS[2][2][0].slice(2), 7],
];
const TEAM_TITLE = { tsre: 'SRE team', tdba: 'DBA group', tcloud: 'Cloud platform team', tbi: 'BI team', tds: 'Data science', tux: 'UX research and design' };
TEAMS.forEach(([id, t, par]) => { if (!N.has(id)) node(id, 'dept', t || TEAM_TITLE[id], 'Team', par); });

const FIRST = ['Aleksandra', 'Andrei', 'Ana', 'Arman', 'Aziz', 'Bogdan', 'Daria', 'David', 'Dina', 'Eduard', 'Elif', 'Emil', 'Eva', 'Farid', 'Georgi', 'Gulnara', 'Hanna', 'Ilya',
  'Inga', 'Jana', 'Janis', 'Karina', 'Kirill', 'Laura', 'Lev', 'Lina', 'Luka', 'Madina', 'Marat', 'Marko', 'Mila', 'Milos', 'Nadia', 'Nikita', 'Nino', 'Oleg', 'Petra', 'Polina',
  'Rustam', 'Sabina', 'Sandro', 'Sofia', 'Stefan', 'Svetlana', 'Tamar', 'Timur', 'Una', 'Vera', 'Viktor', 'Vlad', 'Yana', 'Zara', 'Zoran', 'Liam', 'Noah', 'Mia', 'Elena', 'Ruslan', 'Teodora', 'Aram'];
const LAST = ['Abashidze', 'Aliyev', 'Andersen', 'Arutyunyan', 'Babic', 'Balodis', 'Berzina', 'Bondar', 'Danielyan', 'Dzhaksybekov', 'Egorova', 'Filipovic', 'Gavrilov', 'Gelashvili',
  'Grigoryan', 'Horvat', 'Ivanovic', 'Jankovic', 'Kalnina', 'Kapanadze', 'Karimov', 'Klimova', 'Kovac', 'Kozak', 'Krastins', 'Kurbanova', 'Lazarev', 'Liepina', 'Lukic', 'Makarova',
  'Markovic', 'Melnik', 'Mikhailov', 'Nazarova', 'Nikolic', 'Omarov', 'Ozols', 'Pavlovic', 'Petrosyan', 'Popescu', 'Radic', 'Romanova', 'Sargsyan', 'Savic', 'Sedova', 'Shevchenko',
  'Simic', 'Sorokin', 'Stankovic', 'Tamm', 'Tsereteli', 'Usmanova', 'Vasic', 'Vinogradova', 'Vuković', 'Yakovleva', 'Zhukov', 'Zivkovic', 'Berg', 'Lindqvist'];
const usedNames = new Set([...N.values()].filter(n => n.type === 'employee').map(n => n.title));
const personName = () => { for (;;) { const n = `${pick(FIRST)} ${pick(LAST)}`; if (!usedNames.has(n)) { usedNames.add(n); return n; } } };
const TITLE = { Development: ['Developer', 'Developer', 'Senior developer', 'Junior developer', 'Software engineer'], Testing: ['QA engineer', 'Senior QA engineer', 'Test analyst'],
  DevOps: ['DevOps engineer', 'Site reliability engineer', 'Platform engineer'], DBA: ['Database administrator', 'Oracle DBA', 'PostgreSQL DBA'], Data: ['Data engineer', 'Data analyst', 'Data scientist'],
  Analysis: ['Business analyst', 'Systems analyst', 'Senior business analyst'], Support: ['Support engineer, L1', 'Support engineer, L2', 'Support engineer, L3'],
  Management: ['Delivery manager', 'Project manager', 'Programme manager'], Documentation: ['Technical writer'], Design: ['Product designer', 'UX researcher', 'UI designer'] };
const supportLevel = { tl1: 'Support engineer, L1', tl2: 'Support engineer, L2', tl3: 'Support engineer, L3' };

let en = 18;
const people = [];               // {id, team, roles}
const addPerson = (team, roles, sub) => {
  const id = 'e' + (++en);
  node(id, 'employee', personName(), sub, team);
  attr(id, 'role', ...roles); attr(id, 'location', pick(LOCATIONS));
  people.push({ id, team, roles });
  return id;
};
// heads of the new departments, and team leads
DEPTS.forEach(([id, t]) => addPerson(id, id === 'ops' ? ['Management', 'DevOps'] : id === 'ana' ? ['Management', 'Data'] : ['Management', 'Design'], 'Head of ' + t.toLowerCase().replace('infrastructure and devops', 'infrastructure')));
TEAMS.forEach(([tid, , , primary, secondary, size]) => {
  const have = [...N.values()].filter(n => n.type === 'employee' && n.par.includes(tid)).length;
  for (let i = have; i < Math.round(size * 1.3); i++) {
    const roles = [...primary];
    secondary.forEach(([r, p]) => chance(p) && roles.push(r));
    const lead = i === have && have === 0;
    if (lead && !roles.includes('Management')) roles.push('Management');
    const main = primary[0];
    const sub = lead ? (main === 'Support' ? 'Support team lead' : main === 'Testing' ? 'QA lead' : main === 'Management' ? 'Head of delivery' : 'Team lead')
      : supportLevel[tid] || pick(TITLE[main]);
    addPerson(tid, [...new Set(roles)], sub);
  }
});

/* ---------- people's links ---------- */
const teamOf = id => N.get(id).par[0];
const prodsOfTeam = t => TEAM_PRODUCTS[t] || [];
const allProducts = [...N.values()].filter(n => n.type === 'product').map(n => n.id);
const domainsOfProducts = ps => [...new Set(ps.flatMap(p => domOf[p] || []))];
people.forEach(({ id, team, roles }) => {
  const ps = prodsOfTeam(team);
  const comps = ps.flatMap(p => compsOf[p]);
  if ((roles.includes('Development') || roles.includes('Data')) && comps.length) {
    sample(comps, int(1, 3)).forEach(c => edge(id, c, 'supports'));
    // what the code they touch runs on, inferred from GitLab activity
    if (chance(.5)) { const c = pick(comps); const rt = [...ekeys].find(k => k.startsWith(c + ' x') && k.endsWith(' runs')); if (rt) edge(id, rt.split(' ')[1], 'knows', int(55, 92)); }
    if (chance(.35)) edge(id, pick(domainsOfProducts(ps)), 'knows', chance(.5) ? int(55, 85) : 0);
  }
  if (roles.includes('Support')) sample(team === 'tl1' ? allProducts : allProducts.slice(0, 10), int(1, 3)).forEach(p => edge(id, p, 'supports'));
  if (roles.includes('Support') && team !== 'tl1' && chance(.4)) sample(Object.values(compsOf).flat(), int(1, 2)).forEach(c => edge(id, c, 'supports'));
  if (roles.includes('DBA')) sample(['xora', 'xpg', 'xms', 'xch', 'xrd'], int(1, 3)).forEach(x => edge(id, x, 'knows'));
  if (roles.includes('DevOps')) sample(['xk8', 'xos', 'xvm', 'xkf', 'xrb'], int(1, 3)).forEach(x => edge(id, x, 'knows', chance(.3) ? int(60, 90) : 0));
  if (roles.includes('Analysis')) sample([...N.values()].filter(n => n.type === 'domain' && n.par.length).map(n => n.id), int(1, 3)).forEach(d => edge(id, d, 'knows'));
  if (roles.includes('Testing') && chance(.5)) edge(id, pick(['xora', 'xpg']), 'knows', int(55, 80));
});

/* ---------- clients ---------- */
const IND = {
  Telecom: [['Telecom', 'Mobile', 'Networks'], ['pbill', 'pcrm', 'pmob', 'pfrd', 'pord', 'ppri']],
  Energy: [['Energy', 'Power', 'Utilities'], ['pbill', 'pfsv', 'prep', 'pcrm', 'pctr']],
  Banking: [['Bank', 'Credit', 'Finance'], ['pfrd', 'pidm', 'ppgw', 'prep', 'pcrm']],
  Retail: [['Retail', 'Markets', 'Stores'], ['ploy', 'ppgw', 'pord', 'pcrm', 'pmob', 'pinv']],
  Logistics: [['Logistics', 'Freight', 'Cargo'], ['pord', 'pinv', 'pfsv', 'pntf']],
  Insurance: [['Insurance', 'Assurance'], ['pctr', 'parc', 'pidm', 'pcrm', 'pana']],
  'Public sector': [['City Council', 'Transport Authority', 'Water Board'], ['parc', 'pidm', 'pfsv', 'prep', 'pana']],
};
const REGIONS = ['Baltics', 'Nordics', 'Central Europe', 'Caucasus', 'Central Asia', 'Balkans'];
const BRAND = ['Aurora', 'Cobalt', 'Granite', 'Harbor', 'Juniper', 'Meridian', 'Nordic', 'Orion', 'Pinecrest', 'Quartz', 'Redwood', 'Silverline', 'Summit', 'Tidewater', 'Vega',
  'Westfield', 'Zenith', 'Amber', 'Brightwater', 'Crescent', 'Delta', 'Evergreen', 'Falcon', 'Golden Bay', 'Horizon', 'Ironwood', 'Keystone', 'Lakeside', 'Maple', 'Northgate',
  'Oakridge', 'Polaris', 'Riverstone', 'Sapphire', 'Starling', 'Trident', 'Union', 'Valley', 'Willow', 'Yellowstone', 'Alpine', 'Baltic', 'Caspian', 'Danube', 'Elbrus', 'Fjord',
  'Kaspi Coast', 'Lumen', 'Mosaic', 'Nova'];
const clients = [];
BRAND.forEach((b, i) => {
  const ind = Object.keys(IND)[i % 7 === 6 && chance(.5) ? 6 : int(0, 6)];
  const [nouns, prods] = IND[ind];
  const id = 'k' + (i + 1);
  node(id, 'client', `${b} ${pick(nouns)}`, 'Client');
  attr(id, 'industry', ind); attr(id, 'region', pick(REGIONS));
  const used = sample(prods, int(1, 4));
  used.forEach(p => edge(id, p, 'uses'));
  edge(id, pick(['xora', 'xora', 'xpg', 'xpg', 'xms']), 'runs');
  clients.push({ id, used, ind });
});

/* ---------- projects and epics ---------- */
const QUARTERS = ['2026 Q3', '2026 Q4', '2027 Q1', '2027 Q2', '2027 Q3', '2027 Q4', '2028 Q1', '2028 Q2'];
const pmPeople = people.filter(p => p.roles.includes('Management') && (p.team === 'tdm' || chance(.3))).map(p => p.id);
const keys = new Set(['PGP', 'NWR', 'SUP', 'RPF']);
const jkey = t => { let k = t.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 3).padEnd(3, 'X'); let i = 0; while (keys.has(k)) k = k.slice(0, 2) + String.fromCharCode(65 + (i++ % 26)); keys.add(k); return k; };
let pn = 0, epn = 7;
const peopleOfProducts = ps => people.filter(p => ps.some(x => prodsOfTeam(p.team).includes(x))).map(p => p.id);
const qaPeople = people.filter(p => p.roles.includes('Testing')).map(p => p.id);
const baPeople = people.filter(p => p.roles.includes('Analysis')).map(p => p.id);
const addProject = (title, products, { client, status, target, epics }) => {
  const id = 'j' + (++pn), key = jkey(title);
  node(id, 'project', title, `Jira project ${key}`);
  attr(id, 'status', status);
  if (client) edge(client, id, 'client');
  if (target) edge(id, target, 'target');
  sample(pmPeople, int(1, 2)).forEach(p => edge(p, id, 'works'));
  const team = peopleOfProducts(products);
  const ids = [];
  const q0 = int(0, 4);
  epics.forEach(([name, comps, ms], i) => {
    const eid = 'ep' + (++epn);
    node(eid, 'epic', name, `${ms ? 'Milestone' : 'Epic'} ${key}-${ms ? 'M' + (i + 1) : int(2, 99)}`, id);
    const q = QUARTERS[Math.min(QUARTERS.length - 1, q0 + Math.floor(i / 2))];
    attr(eid, 'quarter', q);
    attr(eid, 'status', status === 'Done' ? 'Done' : status === 'Planned' ? 'Planned' : pick(['Done', 'In progress', 'In progress', 'Planned']));
    if (ms) ids.forEach(x => chance(.7) && edge(eid, x, 'needs'));
    else {
      comps.forEach(c => edge(eid, c, 'changes'));
      sample(team, int(1, 4)).forEach(p => edge(p, eid, 'works'));
      if (chance(.5) && qaPeople.length) edge(pick(qaPeople), eid, 'works');
      if (chance(.35) && baPeople.length) edge(pick(baPeople), eid, 'works');
      ids.push(eid);
    }
  });
  return id;
};
const compName = c => N.get(c).title;
const STATUS = ['Active', 'Active', 'Active', 'Planned', 'On hold', 'Done'];
// client rollouts
clients.filter(() => chance(.32)).forEach(({ id, used }) => {
  const name = N.get(id).title.split(' ')[0];
  const comps = used.flatMap(p => compsOf[p]);
  const ep = sample(comps, int(2, 4)).map(c => [`${name}: ${compName(c).toLowerCase()} setup`, [c]]);
  ep.push([`${name} data migration`, sample(comps, 1)]);
  ep.push([`${name} go-live`, [], true]);
  addProject(`${N.get(id).title} rollout`, used, { client: id, status: pick(STATUS), epics: ep });
});
// internal programmes
const INTERNAL = [
  ['Kubernetes migration 2027', ['pgw', 'pntf', 'pidm', 'ppgw'], 'xk8', c => `Move ${c} to Kubernetes`],
  ['Oracle licence reduction', ['pinv', 'pctr', 'ppri'], 'xpg', c => `Port ${c} to PostgreSQL`],
  ['Single sign-on everywhere', ['pidm', 'pptl', 'pmob', 'pcrm'], null, c => `SSO for ${c}`],
  ['Mobile app 3.0', ['pmob'], null, c => `${c} redesign`],
  ['Fraud ML scoring', ['pfrd', 'pana'], null, c => `${c}: ML features`],
  ['Order Hub v2', ['pord'], null, c => `${c} v2`],
  ['Archive retention policy', ['parc'], null, c => `${c} retention rules`],
  ['PSD3 readiness', ['ppgw', 'pidm'], null, c => `${c}: PSD3 changes`],
  ['Loyalty relaunch', ['ploy', 'pmob'], null, c => `${c} relaunch`],
  ['Analytics Cloud GA', ['pana'], null, c => `${c} hardening`],
  ['Observability 2027', ['pgw', 'pord', 'ppgw', 'pbill'], null, c => `Tracing in ${c}`],
  ['Partner Portal redesign', ['pptl'], null, c => `${c} new UI`],
  ['Accessibility audit', ['pmob', 'pptl', 'pcrm'], null, c => `${c} accessibility fixes`],
  ['Field Service offline mode', ['pfsv'], null, c => `${c} offline`],
  ['Pricing Studio beta', ['ppri'], null, c => `${c} beta`],
  ['Contract e-signature', ['pctr', 'parc'], null, c => `${c} e-signature`],
  ['Security hardening 2027', ['pidm', 'ppgw', 'pgw'], null, c => `${c} security review`],
  ['Notification Center scale-up', ['pntf'], 'xkf', c => `${c} on Kafka`],
  ['GDPR data map', ['pcrm', 'pidm', 'parc'], null, c => `${c} personal-data map`],
  ['Report designer 5', ['prep'], null, c => `${c} v5`],
];
INTERNAL.forEach(([title, ps, target, en_]) => {
  const comps = sample(ps.flatMap(p => compsOf[p]), int(3, 6));
  const ep = comps.map(c => [en_(compName(c)), [c]]);
  if (chance(.6)) ep.push([`${title}: release`, [], true]);
  addProject(title, ps, { status: pick(STATUS), target, epics: ep });
});
// a few support contracts beyond the core one
[['Support 2027 · Telecom clients', ['pbill', 'pcrm', 'pmob']], ['Support 2027 · Banking clients', ['pfrd', 'ppgw', 'pidm']], ['Support 2027 · Public sector', ['parc', 'pfsv']]].forEach(([t, ps]) => {
  const id = addProject(t, ps, { status: 'Active', epics: [] });
  ps.forEach(p => edge(id, p, 'covers'));
  sample(people.filter(p => p.roles.includes('Support')).map(p => p.id), int(4, 8)).forEach(p => edge(p, id, 'works'));
});

/* ---------- Jira tasks ---------- */
// Generated last, so the entities above come out the same as before. Dates are days before "today";
// the mockup counts from the day it is opened and the SQL from the day it is loaded.
// Status names are Jira workflow statuses; the app maps each to one of five categories (see STATUS_CAT).
const STATUS_CAT = {
  'Backlog': 'todo', 'To Do': 'todo', 'Selected for development': 'todo',
  'In Progress': 'prog', 'In Development': 'prog',
  'Code Review': 'review', 'In Testing': 'review', 'Ready for QA': 'review',
  'Blocked': 'blocked', 'Waiting for customer': 'blocked',
  'Done': 'done', 'Closed': 'done', "Won't Do": 'done',
};
const STATUS_OF = { todo: [['To Do', 5], ['Backlog', 3], ['Selected for development', 2]], prog: [['In Progress', 7], ['In Development', 2]],
  review: [['Code Review', 4], ['In Testing', 4], ['Ready for QA', 2]], blocked: [['Blocked', 3], ['Waiting for customer', 1]], done: [['Done', 8], ['Closed', 2], ["Won't Do", .6]] };
const wpick = ws => { let r = rnd() * ws.reduce((a, [, w]) => a + w, 0); for (const [v, w] of ws) if ((r -= w) <= 0) return v; return ws[0][0]; };
const MIX = { 'Done': [['done', 94], ['todo', 6]], 'In progress': [['done', 42], ['prog', 15], ['review', 12], ['todo', 24], ['blocked', 7]],
  'Planned': [['todo', 84], ['prog', 8], ['blocked', 3], ['done', 5]], support: [['done', 55], ['prog', 12], ['review', 8], ['todo', 15], ['blocked', 10]] };
const REF = Date.UTC(2026, 11, 29);
const sprintOf = ago => { const d = new Date(REF - ago * 864e5), y = d.getUTCFullYear(), doy = Math.floor((d - Date.UTC(y, 0, 1)) / 864e5); return `${y} S${Math.min(26, Math.floor(doy / 14) + 1)}`; };
const kindOf = id => N.get(id).type;
const latTo = (id, t, dir) => E.filter(([s, d, tt]) => tt === t && (dir ? d === id : s === id)).map(([s, d]) => dir ? s : d);
const childrenOf = id => [...N.values()].filter(n => n.par.includes(id)).map(n => n.id);
const productOfComp = c => { let n = N.get(c); while (n && n.type !== 'product') n = N.get(n.par[0]); return n ? n.id : null; };
const roleOf = id => N.get(id).attrs.role || [];
const devsOf = ps => people.filter(p => ps.some(x => prodsOfTeam(p.team).includes(x)) && (p.roles.includes('Development') || p.roles.includes('Data'))).map(p => p.id);
const QA_FOR = { pbill: 'tqab', pctr: 'tqab', ppri: 'tqab', pinv: 'tqab', ppgw: 'tqab', pcrm: 'tqac', pmob: 'tqac', pptl: 'tqac', ploy: 'tqac', pntf: 'tqac' };
const qaOf = ps => { const ts = new Set(ps.map(p => QA_FOR[p] || 'tqaa')); const q = people.filter(p => ts.has(p.team) && p.roles.includes('Testing')).map(p => p.id); return q.length ? q : qaPeople; };
const supportPeople = people.filter(p => p.roles.includes('Support')).map(p => p.id);
const OBJ = ['bulk edit', 'audit log entries', 'CSV export', 'filter by date range', 'retry policy', 'rate limits', 'multi-currency amounts', 'partial refunds',
  'role-based access', 'status webhook', 'search by phone number', 'paging in long lists', 'SLA timers', 'draft saving', 'e-mail notifications', 'PDF preview',
  'time zone handling', 'saved views', 'field validation', 'keyboard shortcuts', 'import from Excel', 'change history'];
const BUG = ['rounding error on totals', 'timeout under load', 'error on empty input', 'wrong date in export', 'duplicate records after retry', 'memory leak in worker',
  'slow query on large accounts', 'screen freezes on save', 'missing translation', 'wrong tax for EU clients', 'race condition in scheduler', 'error 500 on expired token',
  'stale cache after update', 'totals differ from report', 'lost update on concurrent edit', 'broken sort order'];
const CHORE = ['upgrade dependencies', 'add integration tests', 'update runbook', 'refactor config loading', 'add metrics and alerts', 'move CI pipeline', 'remove old feature flags',
  'review index usage', 'write API docs', 'refresh staging data', 'load test', 'fix security scan findings'];
const SPECIAL = [[/Port|PostgreSQL|PG\b/, ['port {c} packages to PL/pgSQL', 'compare {c} results on PostgreSQL', 'rewrite Oracle hints in {c}']],
  [/Kubernetes/, ['Helm chart for {c}', 'readiness probes for {c}', 'move {c} secrets to Vault']], [/SSO/, ['OIDC login for {c}', 'map roles from the identity service in {c}']],
  [/Tracing|Observability/, ['trace spans in {c}', 'dashboards for {c}']], [/accessibility/i, ['screen reader labels in {c}', 'contrast fixes in {c}']],
  [/setup|go-live|migration|rollout/i, ['configure {c} for the client', 'data mapping for {c}', 'acceptance test plan for {c}']], [/Kafka/, ['publish {c} events to Kafka', 'consumer lag alerts for {c}']]];
const cap1 = s => s[0].toUpperCase() + s.slice(1);
const titleFor = (type, comp, epicTitle) => {
  const c = comp ? N.get(comp).title : 'service';
  const sp = SPECIAL.find(([re]) => re.test(epicTitle || ''));
  if (sp && type !== 'B' && chance(.45)) return cap1(pick(sp[1]).replace('{c}', c));
  if (type === 'B') return `${c}: ${pick(BUG)}`;
  if (type === 'T') return `${c}: ${pick(CHORE)}`;
  return `${c}: ${pick(['add', 'support', 'allow', 'show', 'improve'])} ${pick(OBJ)}`;
};
const TASKS = [];
const counter = {};
const mkTask = (proj, key, container, epicTitle, status, comps0, assign, test, report) => {
  const cat = wpick(MIX[status] || MIX['In progress']);
  const type = status === 'support' ? wpick([['B', 6], ['T', 3], ['S', 1]]) : wpick([['S', 5], ['T', 3], ['B', 2]]);
  const comps = comps0.length ? [pick(comps0)] : [];
  if (comps.length && chance(.18)) { const p = productOfComp(comps[0]); const sib = p ? compsOf[p].filter(x => x !== comps[0]) : []; if (sib.length) comps.push(pick(sib)); }
  const prio = wpick([[1, 1], [2, 2.5], [3, 5], [4, 1.5]]);
  const created = cat === 'done' ? int(40, 420) : int(3, 260);
  let updated, resolved = '';
  if (cat === 'done') { resolved = status === 'Done' ? int(15, 380) : int(0, Math.min(created - 1, 150)); updated = Math.max(0, resolved - int(0, 2)); }
  else if (cat === 'todo') updated = chance(.35) ? int(30, Math.max(31, created)) : int(0, Math.min(created, 30));
  else updated = chance(.15) ? int(30, Math.max(31, Math.min(created, 120))) : int(0, Math.min(created, 12));
  updated = Math.min(updated, created);
  const sprint = cat === 'done' ? sprintOf(resolved) : cat === 'todo' ? (chance(.35) ? sprintOf(chance(.5) ? 0 : -14) : '') : sprintOf(Math.min(updated, 13));
  const a = cat === 'todo' && chance(.3) ? '' : assign() || '';
  const t = type !== 'T' && (cat === 'review' || cat === 'done' || (cat === 'prog' && chance(.3))) && chance(.8) ? test() || '' : '';
  const r = report(type, a) || a || '';
  counter[proj] = (counter[proj] || 99) + 1;
  TASKS.push({ key: `${key}-${counter[proj]}`, title: titleFor(type, comps[0], epicTitle), type, status: wpick(STATUS_OF[cat]), prio, c: container, p: proj, a, t, r: r === a && type === 'B' ? '' : r, comps, created, updated, resolved, sprint });
};
const projects = [...N.values()].filter(n => n.type === 'project');
projects.forEach(pr => {
  const key = (pr.sub.match(/Jira project (\w+)/) || [])[1]; if (!key) return;
  const epics = childrenOf(pr.id).filter(e => kindOf(e) === 'epic' && !N.get(e).sub.startsWith('Milestone'));
  const pWorkers = latTo(pr.id, 'works', 1);
  const pms = pWorkers.filter(p => roleOf(p).includes('Management'));
  const covers = latTo(pr.id, 'covers', 0);
  if (!epics.length) {
    // a support contract: bugs and requests against the products it covers, no epics
    const comps = covers.flatMap(p => compsOf[p] || []), sup = pWorkers.filter(p => roleOf(p).includes('Support'));
    const devs = devsOf(covers);
    const n = int(90, 150);
    for (let i = 0; i < n; i++) mkTask(pr.id, key, pr.id, pr.title, 'support', comps,
      () => chance(.6) && sup.length ? pick(sup) : pick(devs.length ? devs : sup),
      () => pick(qaOf(covers)), () => pick(chance(.7) ? supportPeople.filter(p => teamOf(p) === 'tl1') : sup.length ? sup : supportPeople));
    return;
  }
  epics.forEach(eid => {
    const ep = N.get(eid), st = (ep.attrs.status || ['In progress'])[0];
    let comps = latTo(eid, 'changes', 0).filter(c => kindOf(c) === 'component');
    if (!comps.length) comps = epics.flatMap(e => latTo(e, 'changes', 0)).filter(c => kindOf(c) === 'component');
    const prods = uniqA(comps.map(productOfComp));
    const workers = latTo(eid, 'works', 1);
    const devs = workers.filter(p => !roleOf(p).includes('Testing') && !roleOf(p).includes('Analysis'));
    const pool = devsOf(prods), testers = [...workers.filter(p => roleOf(p).includes('Testing')), ...sample(qaOf(prods), 2)];
    const bas = workers.filter(p => roleOf(p).includes('Analysis'));
    const core = /^ep[1-7]$/.test(eid);
    const n = Math.round((st === 'Planned' ? int(4, 14) : int(18, 44)) * (core ? 1.6 : 1));
    for (let i = 0; i < n; i++) mkTask(pr.id, key, chance(.04) ? pr.id : eid, ep.title, st, comps,
      () => chance(.78) && devs.length ? pick(devs) : pick(pool.length ? pool : people.map(p => p.id)),
      () => pick(testers),
      (type, a) => type === 'S' ? pick(bas.length && chance(.6) ? bas : pms.length ? pms : workers.length ? workers : pWorkers)
        : type === 'B' ? pick(chance(.6) ? testers : supportPeople) : a || pick(devs.length ? devs : pool));
  });
});
function uniqA(a) { return [...new Set(a.filter(Boolean))]; }

/* ---------- write ---------- */
const nodes = [...N.values()];
const parentEdges = nodes.reduce((a, n) => a + n.par.length, 0);
const attrsTxt = a => Object.entries(a).map(([k, v]) => `${k}=${v.join('+')}`).join(';');
for (const n of nodes) for (const v of [n.title, n.sub, ...Object.values(n.attrs).flat()]) if (/[|`;=+\n]/.test(v)) throw new Error('reserved character in ' + v);

const nodesTxt = nodes.map(n => [n.id, n.type, n.title, n.sub, n.par.join(','), attrsTxt(n.attrs)].join('|').replace(/\|+$/, '')).join('\n');
const edgesTxt = E.map(([s, d, t, c]) => [s, d, t, c || ''].join(' ').trim()).reduce((rows, e) => {
  const last = rows[rows.length - 1];
  if (last.length > 1400) rows.push([e]); else last.push(e);
  return rows;
}, [[]]).map(r => r.join('|')).join('\n|');
const block = [
  '/* @sample-data:begin (generated by tools/sample/generate.mjs: edit core.mjs or the generator, not this block) */',
  '/* id|type|title|sub|parents|attributes (key=value+value;key=value) */',
  'const NODES = `' + nodesTxt + '`;',
  '',
  '/* src dst type [confidence% when inferred from GitLab / Jira activity] */',
  'const EDGES = `' + edgesTxt + '`;',
  '',
  'const NOTES = ' + JSON.stringify(NOTES, null, 2).replace(/^ {2}"(\w+)":/gm, '  $1:') + ';',
  '',
  '/* Jira workflow status -> category (todo, prog = in progress, review = review / test, blocked, done) */',
  'const STATUS_CAT = ' + JSON.stringify(STATUS_CAT) + ';',
  '/* Jira tasks: key|title|type (S story, T task, B bug)|status|priority (1 highest..4 low)|epic, or project when the task has no epic|',
  '   assignee|tester|reporter|components (+)|created|updated|resolved (days before today)|sprint */',
  'const TASKS = `' + TASKS.map(t => [t.key, t.title, t.type, t.status, t.prio, t.c, t.a, t.t, t.r, t.comps.join('+'), t.created, t.updated, t.resolved, t.sprint].join('|')).join('\n') + '`;',
  '/* @sample-data:end */',
].join('\n');

const mockPath = resolve(ROOT, 'mockup/index.html');
const html = readFileSync(mockPath, 'utf8');
const re = /\/\* @sample-data:begin[\s\S]*?@sample-data:end \*\//;
if (!re.test(html)) throw new Error('markers not found in mockup/index.html');
writeFileSync(mockPath, html.replace(re, () => block));

const q = v => v == null || v === '' ? 'null' : `'${String(v).replace(/'/g, "''")}'`;
const emailOf = new Map();
const used = new Set();
nodes.filter(n => n.type === 'employee').forEach(n => {
  const [f, ...l] = n.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(' ');
  let login = f[0] + l.join(''), i = 1;
  while (used.has(login)) login = f[0] + l.join('') + (++i);
  used.add(login);
  emailOf.set(n.id, [`${f[0]}.${l.join('')}${i > 1 ? i : ''}@northstar.example`, login]);
});
const source = n => ({ dept: 'hr', employee: 'hr', product: 'corpdb', component: 'corpdb', client: 'corpdb', env: 'corpdb', domain: 'confluence', project: 'jira', epic: 'jira' })[n.type];
const chunks = (a, k) => Array.from({ length: Math.ceil(a.length / k) }, (_, i) => a.slice(i * k, i * k + k));
let sql = `-- Sample data: a fictional software company (same as mockup/index.html).
-- Generated by tools/sample/generate.mjs; do not edit by hand.
-- Loaded once by SampleDataLoader when plexus.sample-data=true and the node table is empty.
-- ${nodes.length} entities, ${E.length + parentEdges} links.
`;
for (const part of chunks(nodes, 200)) {
  sql += '\ninsert into node (id, type, title, sub, notes, source, external_id, email, login) values\n' + part.map(n => {
    const [em, lg] = emailOf.get(n.id) || [];
    return `  (${q(n.id)}, ${q(n.type)}, ${q(n.title)}, ${q(n.sub) === 'null' ? "''" : q(n.sub)}, ${q(NOTES[n.id])}, '${source(n)}', ${q(n.id)}, ${q(em)}, ${q(lg)})`;
  }).join(',\n') + ';\n';
}
const attrRows = nodes.flatMap(n => Object.entries(n.attrs).flatMap(([k, vs]) => vs.map(v => [n.id, k, v])));
for (const part of chunks(attrRows, 400)) sql += '\ninsert into node_attr (node_id, key, value) values\n' + part.map(r => `  (${r.map(q).join(', ')})`).join(',\n') + ';\n';
const allEdges = [...nodes.flatMap(n => n.par.map(p => [p, n.id, 'parent', 0])), ...E];
for (const part of chunks(allEdges, 400)) {
  sql += '\ninsert into edge (src, dst, type, confidence, origin, source) values\n' + part.map(([s, d, t, c]) =>
    `  (${q(s)}, ${q(d)}, ${q(t)}, ${c}, '${c ? 'inferred' : 'imported'}', '${c ? 'gitlab' : t === 'parent' ? source(N.get(d)) : 'sample'}')`).join(',\n') + ';\n';
}
writeFileSync(resolve(ROOT, 'backend/src/main/resources/db/sample/sample-data.sql'), sql);

// Jira tasks: their own file, loaded after the entities (see SampleDataLoader)
for (const t of TASKS) if (/[|`\n]/.test(t.title)) throw new Error('reserved character in ' + t.title);
const TYPE = { S: 'Story', T: 'Task', B: 'Bug' }, PRIO = ['', 'Highest', 'High', 'Medium', 'Low'];
const ago = d => d === '' ? 'null' : `now() - interval '${d} day'`;
let tsql = `-- Sample Jira tasks for the sample company (generated by tools/sample/generate.mjs; do not edit by hand).
-- Dates are relative to the moment the file is loaded. ${TASKS.length} tasks.
`;
for (const part of chunks(TASKS, 300)) {
  tsql += '\ninsert into task (key, project_id, epic_id, title, type, status, jira_category, priority, sprint, created_at, updated_at, resolved_at) values\n' + part.map(t => {
    const cat = STATUS_CAT[t.status];
    return `  (${q(t.key)}, ${q(t.p)}, ${t.c === t.p ? 'null' : q(t.c)}, ${q(t.title)}, '${TYPE[t.type]}', ${q(t.status)}, '${cat === 'todo' ? 'new' : cat === 'done' ? 'done' : 'indeterminate'}', '${PRIO[t.prio]}', ${q(t.sprint)}, ${ago(t.created)}, ${ago(t.updated)}, ${ago(t.resolved)})`;
  }).join(',\n') + ';\n';
}
const links = TASKS.flatMap(t => [...[['assignee', t.a], ['tester', t.t], ['reporter', t.r]].filter(([, v]) => v).map(([r, v]) => [t.key, v, r]), ...t.comps.map(c => [t.key, c, 'component'])]);
for (const part of chunks(links, 500)) tsql += '\ninsert into task_link (task_key, entity_id, role) values\n' + part.map(r => `  (${r.map(q).join(', ')})`).join(',\n') + ';\n';
writeFileSync(resolve(ROOT, 'backend/src/main/resources/db/sample/sample-tasks.sql'), tsql);

const count = t => nodes.filter(n => n.type === t).length;
console.log(`${nodes.length} entities, ${E.length + parentEdges} links (${parentEdges} parent), ${attrRows.length} attribute values`);
const cats = TASKS.reduce((a, t) => (a[STATUS_CAT[t.status]] = (a[STATUS_CAT[t.status]] || 0) + 1, a), {});
console.log(`${TASKS.length} tasks, ${links.length} task links`, cats, `unassigned ${TASKS.filter(t => !t.a).length}, no epic ${TASKS.filter(t => t.c === t.p).length}`);
console.log(Object.fromEntries(['dept', 'employee', 'project', 'epic', 'product', 'component', 'domain', 'env', 'client'].map(t => [t, count(t)])));
