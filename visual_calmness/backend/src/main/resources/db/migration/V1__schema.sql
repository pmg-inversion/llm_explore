-- Typed property graph: every entity is a node, every relationship an edge.

create extension if not exists pg_trgm;

create table node (
    id          text primary key,             -- stable id, e.g. 'ctar' or 'jira:PGP-12'
    type        text not null,                -- dept | employee | project | epic | product | component | domain | env | client
    title       text not null,
    sub         text not null default '',     -- role, kind or key shown under the title
    notes       text,                         -- free text, edited by people; never overwritten by sync
    source      text not null default 'manual', -- hr | corpdb | jira | gitlab | confluence | manual | sample
    external_id text,                         -- id in the source system
    email       text,                         -- identity resolution across HR, Jira, GitLab, Confluence
    login       text,
    updated_at  timestamptz not null default now()
);
create unique index node_source_external on node (source, external_id) where external_id is not null;
create index node_type on node (type);
create index node_email on node (lower(email));
create index node_title_trgm on node using gin (lower(title) gin_trgm_ops);

create table edge (
    id          bigserial primary key,
    src         text not null references node (id) on delete cascade,
    dst         text not null references node (id) on delete cascade,
    type        text not null,                -- parent | supports | knows | works | changes | runs | area | uses | client | target | covers | needs
    confidence  smallint not null default 0,  -- 0 = asserted; 1..100 = inferred, in percent
    origin      text not null default 'imported', -- imported | inferred | manual (manual always wins)
    source      text not null default 'manual',
    valid_from  date,
    valid_to    date,
    updated_at  timestamptz not null default now(),
    unique (src, dst, type)
);
create index edge_src on edge (src);
create index edge_dst on edge (dst);

create table sync_run (
    id          bigserial primary key,
    source      text not null,
    started_at  timestamptz not null default now(),
    finished_at timestamptz,
    status      text not null default 'running', -- running | ok | failed
    nodes       int not null default 0,
    edges       int not null default 0,
    message     text
);
