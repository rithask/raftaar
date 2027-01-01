package com.raftaar.inbox;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;

/** Each cursor is an exclusive month boundary. Skip inactive months without fetching empty pages. */
@Service
@Transactional(readOnly = true)
public class VehicleTripHistory {
    private final TripRepo trips;

    public VehicleTripHistory(TripRepo trips) {
        this.trips = trips;
    }

    public interface Totals {
        Instant getLatestStart();
        long getTripCount();
        BigDecimal getDistanceMeters();
    }

    public record Summary(long tripCount, BigDecimal distanceMeters) {}
    public record Month(List<Trip> items, Instant next, Summary totals) {}

    public Month load(Long vehicleId, Instant before) {
        if (before == null) {
            Totals totals = trips.totalsForVehicle(vehicleId);
            Summary summary = new Summary(totals.getTripCount(), totals.getDistanceMeters());
            return loadMonth(vehicleId, totals.getLatestStart(), null, summary);
        }
        return loadMonth(vehicleId, trips.latestStartBefore(vehicleId, before).orElse(null), before, null);
    }

    private Month loadMonth(Long vehicleId, Instant latest, Instant before, Summary totals) {
        if (latest == null) return new Month(List.of(), null, totals);
        ZoneId zone = ZoneId.systemDefault();
        var month = latest.atZone(zone).toLocalDate().withDayOfMonth(1);
        Instant start = month.atStartOfDay(zone).toInstant();
        Instant upperBound = before == null ? month.plusMonths(1).atStartOfDay(zone).toInstant() : before;
        Instant next = trips.existsByVehicleIdAndStartedAtBefore(vehicleId, start) ? start : null;
        return new Month(trips.inWindow(vehicleId, start, upperBound), next, totals);
    }
}
