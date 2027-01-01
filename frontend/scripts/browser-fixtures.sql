-- Run only after Spring has initialized a fresh, disposable PostgreSQL database.
BEGIN;
DO $$
BEGIN
    IF current_database() <> 'raftaar_browser_tests' OR EXISTS (SELECT FROM vehicle) OR EXISTS (SELECT FROM trip) THEN
        RAISE EXCEPTION 'Expected an empty raftaar_browser_tests database';
    END IF;
END $$;

INSERT INTO vehicle (name, kind, fuel_type, image_version, is_default, archived, sort_order, created_at)
VALUES ('Test Car', 'CAR', 'PETROL', 0, true, false, 1, now()),
       ('Test Bike', 'MOTORCYCLE', 'PETROL', 0, false, false, 2, now());

INSERT INTO trip (started_at, ended_at, distance_m, status, vehicle_id, stops_checked, created_at)
SELECT departure, departure + interval '10 minutes', 2500, 'ASSIGNED',
       (SELECT id FROM vehicle WHERE name = 'Test Car'), true, now()
FROM generate_series(timestamptz '2026-12-01 08:00 UTC', timestamptz '2026-12-01 08:00 UTC' - interval '729 days', interval '-1 day') AS departure;

INSERT INTO trip (started_at, ended_at, distance_m, status, stops_checked, created_at, start_lat, start_lon, end_lat, end_lon, movement_type)
SELECT departure, departure + interval '10 minutes', 2500, 'PENDING', true, now(), 11.27, 75.79, 11.29, 75.82, 'CAR'
FROM generate_series(timestamptz '2027-01-01 08:00 UTC', timestamptz '2027-01-02 07:00 UTC', interval '1 hour') AS departure;
UPDATE trip SET started_at = '2026-11-30 08:30 UTC', ended_at = '2026-11-30 08:40 UTC'
WHERE vehicle_id = 1 AND started_at = '2026-11-29 08:00 UTC';
INSERT INTO fuel_entry (vehicle_id, filled_at, odometer, volume, price_per_unit, total_cost)
SELECT 1, now() - (6 - sequence) * interval '16 days', 1000 + sequence * 300, 10, 100, 1000
FROM generate_series(1, 6) AS sequence;
INSERT INTO reminder (vehicle_id, title, due_odometer) VALUES (1, 'Brake check', 3500);
COMMIT;
