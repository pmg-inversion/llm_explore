// Hand-made core of the sample company: the stories the demo is built around (Tariff Engine, PostgreSQL port, Northwind).
// generate.mjs extends it with a few hundred generated entities.
export const NODES = `co|dept|Northstar Software|Company|
dev|dept|Development|Department|co
sup|dept|Customer support|Department|co
qa|dept|Quality assurance|Department|co
pmo|dept|Project office|Department|co
tcore|dept|Core platform team|Team|dev
tbill|dept|Billing team|Team|dev
tcrm|dept|CRM team|Team|dev
tdata|dept|Data team|Team|dev
e1|employee|Anna Sokolova|Head of development|dev
e2|employee|Ivan Petrov|Lead developer, billing|tbill
e3|employee|Maria Chen|Senior developer|tbill
e4|employee|Dmitry Volkov|Oracle DBA|tcore
e5|employee|Elena Kuznetsova|PostgreSQL engineer|tcore
e6|employee|Sergey Orlov|Developer|tbill
e7|employee|Olga Novikova|Business analyst, telecom|pmo
e8|employee|Pavel Smirnov|Project manager|pmo
e9|employee|Tatiana Morozova|QA lead|qa
e10|employee|Alexei Fedorov|Support engineer, L2|sup
e11|employee|Nina Pavlova|Support engineer, L3|sup
e12|employee|Leonid Lebedev|CRM team lead|tcrm
e13|employee|Kate Ivanova|Frontend developer|tcrm
e14|employee|Roman Egorov|Data engineer|tdata
e15|employee|Yulia Kozlova|Technical writer|pmo
e16|employee|Artem Zaitsev|Developer|tcore
e17|employee|Irina Belova|QA engineer|qa
e18|employee|Boris Titov|Head of support|sup
pbill|product|Billing Suite|Product|
pcrm|product|CRM Hub|Product|
pgw|product|Data Gateway|Product|
prep|product|Reporting Studio|Product|
ctar|component|Tariff Engine|Component|pbill
ctax|component|Tax rules|Module|ctar
cdisc|component|Discounts|Module|ctar
crat|component|Rating|Component|pbill
cinv|component|Invoicing|Component|pbill
cpay|component|Payments|Component|pbill
creg|component|Customer registry|Component|pcrm
ccc|component|Contact center|Component|pcrm
ccmp|component|Campaigns|Component|pcrm
cetl|component|ETL core|Component|pgw
ccon|component|Connectors|Component|pgw
csch|component|Scheduler|Component|pgw
crd|component|Report designer|Component|prep
cexp|component|Export service|Component|prep
dtel|domain|Telecom billing|Subject area|
dtar|domain|Tariffication|Section|dtel
dtax|domain|Taxation|Section|dtel
dcus|domain|Customer management|Subject area|
dint|domain|Data integration|Subject area|
dfin|domain|Financial reporting|Subject area|
xdb|env|DBMS|Platform group|
xora|env|Oracle 19c|DBMS|xdb
xpg|env|PostgreSQL 15|DBMS|xdb
jpg|project|PostgreSQL port 2027|Jira project PGP|
jnw|project|Northwind rollout|Jira project NWR|
jsup|project|Support 2026–27|Jira project SUP|
jperf|project|Rating performance|Jira project RPF|
ep1|epic|Port Tariff Engine to PG|Epic PGP-12|jpg
ep2|epic|Port Invoicing to PG|Epic PGP-31|jpg
ep3|epic|PG regression matrix|Epic PGP-40|jpg
ep4|epic|Northwind tariff plans|Epic NWR-7|jnw
ep5|epic|Northwind CRM integration|Epic NWR-15|jnw
ep6|epic|Go-live, March 2027|Milestone NWR-M1|jnw
ep7|epic|Rating batch speed-up|Epic RPF-3|jperf
knw|client|Northwind Telecom|Client|
kbb|client|Bluebay Energy|Client|
kar|client|Arcadia Bank|Client|`;

/* src dst type [confidence% when inferred from GitLab / Jira activity] */
export const EDGES = `ctar xora runs|ctar xpg runs|ctax xora runs|cdisc xora runs|crat xora runs|cinv xora runs|cinv xpg runs|cpay xora runs|creg xpg runs|creg xora runs|ccc xpg runs|ccmp xpg runs|cetl xpg runs|ccon xpg runs|csch xpg runs|crd xpg runs|cexp xpg runs
|ctar dtar area|ctax dtax area|cdisc dtar area|crat dtar area|cinv dfin area|cpay dfin area|creg dcus area|ccc dcus area|ccmp dcus area|cetl dint area|ccon dint area|csch dint area|crd dfin area|cexp dfin area
|e2 ctar supports|e2 crat supports|e3 cinv supports|e3 ctax supports|e6 cpay supports|e6 cdisc supports|e11 ctar supports|e11 cinv supports|e10 pbill supports|e10 pcrm supports|e12 creg supports|e12 ccmp supports|e13 ccc supports|e13 crd supports|e14 cetl supports|e14 ccon supports|e14 cexp supports|e16 csch supports
|e4 xora knows|e5 xpg knows|e16 xpg knows|e2 dtar knows|e2 xora knows|e7 dtel knows|e7 dtax knows|e3 dfin knows|e12 dcus knows|e14 dint knows|e11 xora knows 78|e3 xpg knows 64|e6 xpg knows 71|e13 dfin knows 58|e9 dtar knows 61
|e8 jpg works|e8 jnw works|e1 jpg works|e15 jpg works|e2 ep1 works|e5 ep1 works|e3 ep2 works|e5 ep2 works|e9 ep3 works|e17 ep3 works|e7 ep4 works|e6 ep4 works|e12 ep5 works|e13 ep5 works|e2 ep7 works|e16 ep7 works|e4 ep7 works|e10 jsup works|e11 jsup works|e18 jsup works
|ep1 ctar changes|ep1 ctax changes|ep1 cdisc changes|ep2 cinv changes|ep3 xpg target|jpg xpg target|knw xpg target|ep4 ctar changes|ep4 cdisc changes|ep5 creg changes|ep5 ccon changes|ep7 crat changes
|jsup pbill covers|jsup pcrm covers|jsup pgw covers|ep6 ep4 needs|ep6 ep5 needs
|knw pbill uses|knw pcrm uses|kbb pbill uses|kbb prep uses|kar pcrm uses|kar pgw uses|kar prep uses|knw jnw client|kbb xora runs|kar xora runs`;

export const NOTES = {
  ctar:'Core rating rules engine. PL/SQL packages are being ported to PL/pgSQL under PGP-12; Oracle stays the reference build until go-live.',
  csch:'Only one maintainer. Knowledge transfer to the Data team is planned for Q1.',
  e2:'Go-to person for tariff logic and Oracle-specific defects. Reviews every merge request in billing/tariff-engine.',
  jpg:'Goal: every Billing Suite component certified on PostgreSQL 15 by the end of 2027.',
  ep6:'Needs both Northwind epics closed. Gate review on 1 March 2027.',
  dtar:'Confluence space BILL-DOM: tariff plans, rounding rules, roaming zones.',
  knw:'Moving from Oracle to PostgreSQL as part of the rollout.'
};
