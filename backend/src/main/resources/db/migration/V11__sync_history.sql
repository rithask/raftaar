create table sync_run (
    id bigserial primary key,
    integration text not null,
    completed_at timestamptz not null default now(),
    successful boolean not null,
    detail text not null
);
