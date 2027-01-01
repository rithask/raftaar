-- Match the stable month cursor order, including trips that share a start time.
create index trip_vehicle_history on trip (vehicle_id, started_at desc, id desc);
drop index trip_vehicle;
