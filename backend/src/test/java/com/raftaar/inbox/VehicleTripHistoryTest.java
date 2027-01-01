package com.raftaar.inbox;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class VehicleTripHistoryTest {
    private final TripRepo trips = mock(TripRepo.class);
    private final VehicleTripHistory history = new VehicleTripHistory(trips);

    private Instant startOfMonth(int month) {
        return YearMonth.of(2026, month).atDay(1).atStartOfDay(ZoneId.systemDefault()).toInstant();
    }

    @Test
    void skipsEmptyMonthsAndKeepsBoundaryTripsTogether() {
        Instant april = startOfMonth(4);
        Instant january = startOfMonth(1);
        var totals = mock(VehicleTripHistory.Totals.class);
        when(trips.totalsForVehicle(1L)).thenReturn(totals);
        when(totals.getLatestStart()).thenReturn(april);
        when(totals.getTripCount()).thenReturn(3L);
        when(trips.existsByVehicleIdAndStartedAtBefore(1L, april)).thenReturn(true);
        when(trips.inWindow(1L, april, startOfMonth(5))).thenReturn(List.of(new Trip(), new Trip()));
        when(trips.latestStartBefore(1L, april)).thenReturn(Optional.of(january));
        when(trips.inWindow(1L, january, april)).thenReturn(List.of(new Trip()));

        var first = history.load(1L, null);
        assertEquals(2, first.items().size());
        assertEquals(3, first.totals().tripCount());
        assertEquals(april, first.next());
        var last = history.load(1L, first.next());
        assertEquals(1, last.items().size());
        assertNull(last.next());
        assertNull(last.totals());
        verify(trips, times(1)).totalsForVehicle(1L);
    }
}
