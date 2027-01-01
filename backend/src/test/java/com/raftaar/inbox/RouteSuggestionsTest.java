package com.raftaar.inbox;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class RouteSuggestionsTest {
    private Trip journey(Long vehicle, boolean returning) {
        Trip trip = new Trip();
        trip.vehicleId = vehicle;
        trip.startLat = returning ? 11.28 : 11.27;
        trip.endLat = returning ? 11.27 : 11.28;
        trip.startLon = trip.endLon = 75.79;
        trip.movementType = "CAR";
        return trip;
    }

    @Test
    void countsBothDirectionsWithoutAssigning() {
        var suggestions = new RouteSuggestions(List.of(journey(1L, true), journey(1L, false), journey(1L, true), journey(2L, false)));
        Trip pending = journey(null, false);
        suggestions.suggest(pending);
        assertEquals(1L, pending.suggestedVehicleId);
        assertEquals(3, pending.routeMatches);
        assertNull(pending.vehicleId);
        assertEquals(Trip.Status.PENDING, pending.status);
    }

    @Test
    void preservesExistingSuggestionWhenHistoryIsAmbiguousOrIncomplete() {
        Trip pending = journey(null, true);
        pending.suggestedVehicleId = 3L;
        var suggestions = new RouteSuggestions(List.of(journey(1L, false), journey(1L, true), journey(2L, false)));
        suggestions.suggest(pending);
        assertEquals(3L, pending.suggestedVehicleId);
        suggestions.suggest(new Trip());
        assertEquals(0, pending.routeMatches);
    }
}
