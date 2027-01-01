package com.raftaar.reports;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/vehicles/{vehicleId}/reports")
public class VehicleReports {
    private final JdbcClient database;

    public VehicleReports(JdbcClient database) {
        this.database = database;
    }

    public record Activity(LocalDate day, String kind, String title, double amount, Double price,
                           double distance, Integer hour, Double odometer) {}

    @GetMapping
    public List<Activity> activities(@PathVariable long vehicleId, @RequestParam int year) {
        LocalDate start = LocalDate.of(year, 1, 1);
        LocalDate end = start.plusYears(1);
        ZoneId zone = ZoneId.systemDefault();
        return database.sql("""
                select cast(timezone(:zone, filled_at) as date) as day, 'Fuel' as kind, station_name as title,
                       total_cost as amount, price_per_unit as price, 0 as distance, null::integer as hour, odometer
                from fuel_entry where vehicle_id = :vehicle and filled_at >= :begin and filled_at < :until
                union all
                select serviced_on, 'Service', title, cost, null, 0, null, odometer
                from service_record where vehicle_id = :vehicle and serviced_on >= :start and serviced_on < :end
                union all
                select spent_on, 'Expense', title, amount, null, 0, null, odometer
                from expense where vehicle_id = :vehicle and spent_on >= :start and spent_on < :end
                union all
                select cast(timezone(:zone, started_at) as date), 'Trip', movement_type, 0, null,
                       distance_m / 1000, extract(hour from timezone(:zone, started_at)), null
                from trip where status = 'ASSIGNED' and vehicle_id = :vehicle and started_at >= :begin and started_at < :until
                order by day
                """)
                .param("vehicle", vehicleId).param("zone", zone.getId())
                .param("start", start).param("end", end)
                .param("begin", start.atStartOfDay(zone).toOffsetDateTime())
                .param("until", end.atStartOfDay(zone).toOffsetDateTime())
                .query(Activity.class).list();
    }
}
