package com.raftaar.notifications;

import com.raftaar.common.Settings;
import com.raftaar.reports.VehicleReports;
import com.raftaar.vehicle.VehicleRepo;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;

@RestController
@RequestMapping("/api/delivery")
public class DeliverySchedule {
    private final Settings settings;
    private final Notifications notifications;
    private final VehicleReports reports;
    private final VehicleRepo vehicles;

    public DeliverySchedule(Settings settings, Notifications notifications, VehicleReports reports, VehicleRepo vehicles) {
        this.settings = settings;
        this.notifications = notifications;
        this.reports = reports;
        this.vehicles = vehicles;
    }

    public record Preferences(boolean monthly, int quietStart, int quietEnd, String zone) {
        boolean quiet(int hour) {
            return quietStart <= quietEnd ? hour >= quietStart && hour < quietEnd : hour >= quietStart || hour < quietEnd;
        }
    }

    @GetMapping
    public Preferences preferences() {
        return new Preferences(settings.get("reports.monthly").map(Boolean::parseBoolean).orElse(false),
                settings.get("quiet.start").map(Integer::parseInt).orElse(0),
                settings.get("quiet.end").map(Integer::parseInt).orElse(0), ZoneId.systemDefault().getId());
    }

    @PutMapping
    @Transactional
    public void save(@RequestBody Preferences choices) {
        if (choices.quietStart < 0 || choices.quietStart > 23 || choices.quietEnd < 0 || choices.quietEnd > 23)
            throw new IllegalArgumentException("Choose hours from 0 to 23.");
        settings.set("reports.monthly", choices.monthly);
        settings.set("quiet.start", choices.quietStart);
        settings.set("quiet.end", choices.quietEnd);
    }

    boolean quietNow() {
        return preferences().quiet(LocalTime.now().getHour());
    }

    @Scheduled(cron = "0 5 * * * *")
    void monthlyDigest() {
        Preferences choices = preferences();
        YearMonth month = YearMonth.now().minusMonths(1);
        if (!choices.monthly || choices.quiet(LocalTime.now().getHour()) || !notifications.configured()
                || settings.get("reports.sent").filter(month.toString()::equals).isPresent()) return;
        var lines = new ArrayList<String>();
        for (var vehicle : vehicles.findByArchivedFalse()) {
            var activities = reports.activities(vehicle.id, month.getYear()).stream()
                    .filter(activity -> YearMonth.from(activity.day()).equals(month)).toList();
            double cost = activities.stream().mapToDouble(VehicleReports.Activity::amount).sum();
            double distance = activities.stream().mapToDouble(VehicleReports.Activity::distance).sum();
            lines.add("%s · %.0f km · ₹%.0f".formatted(vehicle.name, distance, cost));
        }
        if (lines.isEmpty()) return;
        var outcome = notifications.send("Vehicle report · " + month, String.join("\n", lines), AppriseClient.Level.INFO, "/reports");
        if (outcome.sent() > 0) settings.set("reports.sent", month);
    }
}
