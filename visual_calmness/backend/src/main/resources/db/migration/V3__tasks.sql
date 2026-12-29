-- Jira tasks: a local cache of issues pulled from Jira, kept apart from the entity graph.
-- There are far too many to be graph nodes; the API counts them onto links between entities
-- (a person and an epic, an epic and a component) and lists or groups them on request.

-- Jira workflow status -> one of five categories the UI shows. A status missing here falls back to
-- Jira's own status category (new -> todo, indeterminate -> prog, done -> done). Edit rows to fit your workflows.
create table task_status (
    name     text primary key,
    category text not null check (category in ('todo', 'prog', 'review', 'blocked', 'done'))
);

insert into task_status (name, category) values
    ('Backlog', 'todo'), ('To Do', 'todo'), ('Open', 'todo'), ('Selected for development', 'todo'), ('Reopened', 'todo'),
    ('In Progress', 'prog'), ('In Development', 'prog'),
    ('Code Review', 'review'), ('In Review', 'review'), ('In Testing', 'review'), ('Ready for QA', 'review'), ('QA', 'review'),
    ('Blocked', 'blocked'), ('On Hold', 'blocked'), ('Waiting for customer', 'blocked'),
    ('Done', 'done'), ('Closed', 'done'), ('Resolved', 'done'), ('Won''t Do', 'done');

create table task (
    key           text primary key,                                   -- Jira issue key, e.g. PGP-123
    project_id    text references node (id) on delete set null,
    epic_id       text references node (id) on delete set null,       -- null: the task has no epic
    title         text        not null,
    type          text        not null default 'Task',                -- Story, Task, Bug...
    status        text        not null,                               -- Jira status name
    jira_category text        not null default 'new' check (jira_category in ('new', 'indeterminate', 'done')),
    priority      text,
    sprint        text,
    created_at    timestamptz not null,
    updated_at    timestamptz not null,
    resolved_at   timestamptz,
    synced_at     timestamptz not null default now()
);

create index task_updated_idx on task (updated_at);
create index task_epic_idx on task (epic_id);
create index task_project_idx on task (project_id);

-- People in their roles, and the components a task touches.
create table task_link (
    task_key  text not null references task (key) on delete cascade,
    entity_id text not null references node (id) on delete cascade,
    role      text not null check (role in ('assignee', 'tester', 'reporter', 'component')),
    primary key (task_key, role, entity_id)
);

create index task_link_entity_idx on task_link (entity_id, role);

-- Incremental sync: only issues updated since the high-water mark are fetched again.
create table task_sync (
    source     text primary key,
    high_water timestamptz,
    last_full  timestamptz
);
