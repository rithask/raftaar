package com.raftaar.inbox;

import com.raftaar.geopulse.GeoPulseClient;
import com.raftaar.vehicle.VehicleRepo;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

class TripPointsTest {
    private final GeoPulseClient geoPulse = mock(GeoPulseClient.class);
    private final TripRepo repository = mock(TripRepo.class);
    private final Trips trips = new Trips(repository, mock(VehicleRepo.class), geoPulse);

    @Test
    void returnsOnlyUsableCoordinatesInTravelOrder() {
        Trip trip = new Trip();
        trip.geopulseId = 100L;
        trip.startedAt = Instant.EPOCH;
        trip.endedAt = trip.startedAt.plusSeconds(600);
        when(repository.require(1L, "Trip")).thenReturn(trip);
        when(geoPulse.configured()).thenReturn(true);
        var first = new GeoPulseClient.Coordinates(12, 77);
        var last = new GeoPulseClient.Coordinates(12.1, 77.2);
        when(geoPulse.points(trip.startedAt, trip.endedAt, 5000)).thenReturn(List.of(
                new GeoPulseClient.Point(trip.startedAt, first, null, null),
                new GeoPulseClient.Point(trip.startedAt, null, 10.0, null),
                new GeoPulseClient.Point(trip.startedAt, first, 51.0, null),
                new GeoPulseClient.Point(trip.endedAt, last, 50.0, null)));

        assertEquals(List.of(first, last), trips.points(1L));
    }

    @Test
    void skipsIncompleteTrips() {
        when(repository.require(1L, "Trip")).thenReturn(new Trip());
        when(geoPulse.configured()).thenReturn(true);
        assertEquals(List.of(), trips.points(1L));
        verify(geoPulse, never()).points(any(), any(), anyInt());
    }
}
