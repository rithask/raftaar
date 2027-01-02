package com.raftaar.settings;

import com.raftaar.common.Settings;
import com.raftaar.inbox.RouteSuggestions;
import com.raftaar.inbox.Trip;
import com.raftaar.inbox.TripRepo;
import org.springframework.data.domain.Limit;
import org.springframework.jdbc.core.JdbcTemplate;
import java.time.Instant;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/automation/routes")
public class RouteAutomation {
    private final Settings settings;

    private final TripRepo trips;
    private final JdbcTemplate database;

    public RouteAutomation(Settings settings, TripRepo trips, JdbcTemplate database) {
        this.trips = trips;
        this.database = database;
        this.settings = settings;
    }

    @GetMapping
    public boolean enabled() {
        return settings.get("automation.routes").map(Boolean::parseBoolean).orElse(false);
    }

    @PutMapping
    public void change(@RequestBody boolean enabled) {
        settings.set("automation.routes", enabled);
    }

    public record Event(Instant occurredAt, String vehicle, String detail) {}

    @GetMapping("/history")
    public List<Event> history() {
        return database.query("""
                select occurred_at, name, detail from automation_event join vehicle on vehicle.id = vehicle_id
                order by automation_event.id desc limit 50
                """, (row, index) -> new Event(row.getTimestamp(1).toInstant(), row.getString(2), row.getString(3)));
    }

    @GetMapping("/minimum")
    public int minimum() {
        return settings.get("automation.minimum").map(Integer::parseInt).orElse(5);
    }

    @PutMapping("/minimum")
    public void changeMinimum(@RequestBody int minimum) {
        if (minimum < 5 || minimum > 50) throw new IllegalArgumentException("Choose 5 to 50 trips.");
        settings.set("automation.minimum", minimum);
    }

    @GetMapping("/preview")
    public long preview(@RequestParam int minimum) {
        var rules = new RouteSuggestions(trips.recentAssignments(Limit.of(500)), minimum);
        return trips.findByStatusOrderByStartedAtDesc(Trip.Status.PENDING).stream()
                .filter(trip -> rules.predict(trip) != null).count();
    }
}
