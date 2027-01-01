create table record_receipt (
    request_id uuid primary key,
    created_at timestamptz not null default now()
);
