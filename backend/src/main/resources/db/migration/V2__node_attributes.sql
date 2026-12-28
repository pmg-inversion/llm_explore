-- Multi-valued attributes of an entity, used to group entities in the layer planes:
-- an employee's roles and skills (Development, DevOps...), location, a project's status,
-- an epic's quarter, a component's tech stack, a client's industry and region.
create table node_attr (
    node_id text not null references node (id) on delete cascade,
    key     text not null,
    value   text not null,
    primary key (node_id, key, value)
);
create index node_attr_key_value on node_attr (key, value);
