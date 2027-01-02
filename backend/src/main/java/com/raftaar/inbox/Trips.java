package com.raftaar.inbox;

import com.raftaar.common.Text;
import com.raftaar.geopulse.GeoPulseClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.raftaar.vehicle.VehicleRepo;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.HashSet;
import java.util.NoSuchElementException;

/** GeoPulse trips: putting them on a vehicle, or marking them as not on any of yours. */
@Service
public class Trips {
    private static final Logger log = LoggerFactory.getLogger(Trips.class);
    private final TripRepo trips;
    private final VehicleRepo vehicles;

    private final GeoPulseClient geoPulse;

    public Trips(TripRepo trips, VehicleRepo vehicles, GeoPulseClient geoPulse) {
        this.geoPulse = geoPulse;
        this.trips = trips;
        this.vehicles = vehicles;
    }

    @Transactional
    public void changeCategories(List<Long> identifiers, String name) {
        if (identifiers == null || identifiers.isEmpty() || identifiers.size() > 500)
            throw new IllegalArgumentException("Select between 1 and 500 trips.");
        var records = trips.findAllById(identifiers);
        if (records.size() != identifiers.size() || records.stream().anyMatch(trip -> trip.status != Trip.Status.PENDING))
            throw new IllegalArgumentException("Some trips have changed. Refresh the inbox.");
        String category = name == null ? "" : name.strip();
        if (category.length() > 48) throw new IllegalArgumentException("Use at most 48 characters.");
        records.forEach(trip -> trip.category = category.isEmpty() ? null : category);
    }

    @Transactional
    public void changeCategory(Long id, String name) {
        Trip trip = trips.require(id, "Trip");
        String category = name == null ? "" : name.strip();
        if (category.length() > 48) throw new IllegalArgumentException("Use at most 48 characters.");
        trip.category = category.isEmpty() ? null : category;
    }

    public List<GeoPulseClient.Coordinates> points(Long id) {
        return samples(id).stream().map(GeoPulseClient.Point::coordinates).toList();
    }

    // Avoid keeping a database transaction open during the GeoPulse request.
    public List<GeoPulseClient.Point> samples(Long id) {
        Trip trip = trips.require(id, "Trip");
        if (!geoPulse.configured() || trip.geopulseId == null || trip.startedAt == null || trip.endedAt == null
                || !trip.endedAt.isAfter(trip.startedAt)) return List.of();
        return geoPulse.points(trip.startedAt, trip.endedAt, 5000).stream()
                .filter(GeoPulseClient.Point::hasUsableCoordinates)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<Trip> forVehicle(Long vehicleId) {
        return trips.findByVehicleIdOrderByStartedAtDesc(vehicleId);
    }

    /** {@code vehicleId} null means "not on any of my vehicles": the trip is ignored. */
    public Trip assign(Long tripId, Long vehicleId) {
        Trip trip = trips.require(tripId, "Trip");
        if (vehicleId == null) {
            trip.status = Trip.Status.IGNORED;
            trip.vehicleId = null;
        } else {
            vehicles.require(vehicleId, "Vehicle");
            trip.status = Trip.Status.ASSIGNED;
            trip.vehicleId = vehicleId;
        }
        log.debug("Trip {} {}", tripId, vehicleId == null ? "ignored" : "assigned to vehicle " + vehicleId);
        return trips.save(trip);
    }

    @Transactional
    public int assignAll(List<Long> tripIds, Long vehicleId) {
        if (vehicleId != null) vehicles.require(vehicleId, "Vehicle");
        return updateAssignment(tripIds, vehicleId, vehicleId == null ? Trip.Status.IGNORED : Trip.Status.ASSIGNED);
    }

    /** A replay may repeat the same decision, but must never replace a different one. */
    @Transactional
    public int applyQueuedAssignment(List<Long> tripIds, Long vehicleId) {
        if (tripIds.isEmpty()) return 0;
        if (vehicleId != null) vehicles.require(vehicleId, "Vehicle");
        var identifiers = new HashSet<>(tripIds);
        var status = vehicleId == null ? Trip.Status.IGNORED : Trip.Status.ASSIGNED;
        int updated = trips.applyQueuedAssignment(identifiers, vehicleId, status);
        if (updated != identifiers.size()) {
            throw new IllegalStateException("A trip changed elsewhere. Review this selection in the Inbox.");
        }
        return updated;
    }

    @Transactional
    public int unassignAll(List<Long> tripIds) {
        return updateAssignment(tripIds, null, Trip.Status.PENDING);
    }

    private int updateAssignment(List<Long> tripIds, Long vehicleId, Trip.Status status) {
        if (tripIds.isEmpty()) return 0;
        var uniqueIds = new HashSet<>(tripIds);
        int updated = trips.updateAssignment(uniqueIds, vehicleId, status);
        // Throw inside the transaction so a stale selection cannot partially succeed.
        if (updated != uniqueIds.size()) throw new NoSuchElementException("Trip not found");
        log.info("{} moved to {} (vehicle {})", Text.plural(updated, "trip"), status, vehicleId);
        return updated;
    }

    /** Back to the Inbox. */
    public Trip unassign(Long tripId) {
        Trip trip = trips.require(tripId, "Trip");
        trip.status = Trip.Status.PENDING;
        trip.vehicleId = null;
        log.debug("Trip {} back in the Inbox", tripId);
        return trips.save(trip);
    }
}
