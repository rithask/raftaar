package com.raftaar.inbox;

import com.raftaar.geopulse.GeoPulseClient;
import com.raftaar.vehicle.VehicleRepo;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.NoSuchElementException;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class BatchAssignmentTest {
    private final TripRepo repository = mock(TripRepo.class);
    private final VehicleRepo vehicles = mock(VehicleRepo.class);
    private final Trips trips = new Trips(repository, vehicles, mock(GeoPulseClient.class));

    @Test
    void oneVehicleLookupAndOneUpdateRegardlessOfSelectionSize() {
        var identifiers = Set.of(1L, 2L, 3L);
        when(repository.updateAssignment(identifiers, 7L, Trip.Status.ASSIGNED)).thenReturn(3);

        assertEquals(3, trips.assignAll(List.of(1L, 2L, 3L, 2L), 7L));

        verify(vehicles).require(7L, "Vehicle");
        verify(repository).updateAssignment(identifiers, 7L, Trip.Status.ASSIGNED);
        verifyNoMoreInteractions(repository, vehicles);
    }

    @Test
    void incompleteUpdateRaisesAnExceptionForTransactionRollback() {
        when(repository.updateAssignment(Set.of(1L, 2L), null, Trip.Status.PENDING)).thenReturn(1);
        assertThrows(NoSuchElementException.class, () -> trips.unassignAll(List.of(1L, 2L)));
    }
}
