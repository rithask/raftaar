create table backup_schedule (
    singleton boolean primary key default true check (singleton),
    keep_count integer not null default 0 check (keep_count between 0 and 365),
    requested boolean not null default false,
    heartbeat timestamptz,
    verified_at timestamptz,
    failed_at timestamptz
);
insert into backup_schedule(singleton) values (true);
