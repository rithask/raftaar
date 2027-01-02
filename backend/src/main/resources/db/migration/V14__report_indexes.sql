create index if not exists recent_route_decisions on trip (started_at desc)
    where status = 'ASSIGNED' and start_lat is not null;
create index if not exists due_expense_schedule on recurring_expense (next_due, id);
create index if not exists expense_duplicate_lookup on expense (vehicle_id, spent_on, lower(title), amount);
