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

    @Test
    void automationNeedsFiveUnanimousManualDecisions() {
        var history = new java.util.ArrayList<Trip>();
        for (int index = 0; index < 5; index++) history.add(journey(1L, true));
        Trip pending = journey(null, false);
        new RouteSuggestions(history).assignIfCertain(pending);
        assertEquals(1L, pending.vehicleId);
        assertEquals(5, pending.automaticMatches);
        history.add(journey(2L, false));
        Trip uncertain = journey(null, false);
        new RouteSuggestions(history).assignIfCertain(uncertain);
        assertNull(uncertain.vehicleId);
        history.removeLast();
        history.getFirst().automaticMatches = 5;
        new RouteSuggestions(history).assignIfCertain(uncertain);
        assertNull(uncertain.vehicleId);
    }

    @Test
    void previewRespectsCustomThresholdWithoutAssigning() {
        var history = java.util.Collections.nCopies(8, journey(4L, false));
        Trip pending = journey(null, true);
        assertNull(new RouteSuggestions(history, 10).predict(pending));
        assertEquals(4L, new RouteSuggestions(history, 8).predict(pending));
        assertNull(pending.vehicleId);
        assertThrows(IllegalArgumentException.class, () -> new RouteSuggestions(history, 1));
    }
}
