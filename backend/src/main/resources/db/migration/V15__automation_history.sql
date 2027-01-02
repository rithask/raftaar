create table automation_event (
    id bigserial primary key,
    occurred_at timestamptz not null default now(),
    vehicle_id bigint references vehicle(id) on delete cascade,
    detail text not null
);
create function log_route_assignment() returns trigger language plpgsql as $$
begin
    if new.automatic_matches is not null then
        insert into automation_event(vehicle_id, detail) values(new.vehicle_id,
            'Trip #' || new.id || case when new.automatic_matches = 0 then ' · only matching vehicle'
            else ' · ' || new.automatic_matches || ' matching journeys' end);
    end if;
    return new;
end $$;
create trigger record_route_assignment after insert on trip for each row execute function log_route_assignment();
