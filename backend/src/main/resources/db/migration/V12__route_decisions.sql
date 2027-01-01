alter table trip add column automatic_matches integer;
create function clear_route_decision() returns trigger language plpgsql as $$
begin
    if old.vehicle_id is distinct from new.vehicle_id then new.automatic_matches := null; end if;
    return new;
end $$;
create trigger clear_route_decision before update of vehicle_id on trip
for each row execute function clear_route_decision();
