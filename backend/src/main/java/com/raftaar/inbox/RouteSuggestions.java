package com.raftaar.inbox;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Learn repeated journeys in either direction. Require three examples and a clear majority. */
public final class RouteSuggestions {
    private record Route(String origin, String destination, String movement) {
        static Route from(Trip trip) {
            if (trip.startLat == null || trip.startLon == null || trip.endLat == null || trip.endLon == null) return null;
            String start = cell(trip.startLat, trip.startLon);
            String end = cell(trip.endLat, trip.endLon);
            if (start.equals(end)) return null;
            return start.compareTo(end) < 0 ? new Route(start, end, trip.movementType) : new Route(end, start, trip.movementType);
        }

        private static String cell(double latitude, double longitude) {
            return Math.round(latitude * 500) + "," + Math.round(longitude * 500);
        }
    }

    private final Map<Route, Map<Long, Integer>> frequencies = new HashMap<>();

    public RouteSuggestions(List<Trip> history) {
        for (Trip trip : history) {
            Route route = Route.from(trip);
            if (route != null && trip.vehicleId != null && trip.automaticMatches == null) {
                frequencies.computeIfAbsent(route, ignored -> new HashMap<>()).merge(trip.vehicleId, 1, Integer::sum);
            }
        }
    }

    /** Only a unanimous history of manual assignments can bypass review. */
    public void assignIfCertain(Trip trip) {
        var counts = frequencies.get(Route.from(trip));
        if (counts == null || counts.size() != 1 || trip.status != Trip.Status.PENDING) return;
        var decision = counts.entrySet().iterator().next();
        if (decision.getValue() < 5) return;
        trip.vehicleId = decision.getKey();
        trip.automaticMatches = decision.getValue();
        trip.status = Trip.Status.ASSIGNED;
    }

    void suggest(Trip trip) {
        var counts = frequencies.get(Route.from(trip));
        if (counts == null) return;
        int total = counts.values().stream().mapToInt(Integer::intValue).sum();
        counts.forEach((vehicle, count) -> {
            if (count >= 3 && count * 4 >= total * 3) {
                trip.suggestedVehicleId = vehicle;
                trip.routeMatches = count;
            }
        });
    }
}
