alter table trip add column previous_leg_id bigint unique references trip(id) on delete set null;
-- A trip moved back to the Inbox must never remain linked to another vehicle's history.
create function unlink_trip() returns trigger language plpgsql as $$
begin
    if old.vehicle_id is distinct from new.vehicle_id then
        new.previous_leg_id := null;
        update trip set previous_leg_id = null where previous_leg_id = old.id;
    end if;
    return new;
end $$;
create trigger unlink_trip before update of vehicle_id on trip for each row execute function unlink_trip();
