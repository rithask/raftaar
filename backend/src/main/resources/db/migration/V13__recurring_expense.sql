create table recurring_expense (
    id bigserial primary key,
    vehicle_id bigint not null references vehicle(id) on delete cascade,
    title text not null,
    category text not null,
    amount numeric(12,2) not null check (amount > 0),
    first_due date not null,
    next_due date not null,
    interval_months integer not null check (interval_months in (1,3,12)),
    unique(vehicle_id, title, first_due)
);
