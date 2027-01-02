package com.raftaar.inbox;


import java.time.Instant;
import java.util.List;
import java.util.Optional;
import com.raftaar.common.EntityRepo;
import org.springframework.data.domain.Limit;
import java.util.Collection;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface TripRepo extends EntityRepo<Trip> {
    @Query("select trip from Trip trip where trip.vehicleId is not null and (:vehicleId is null or trip.vehicleId = :vehicleId) order by trip.startedAt, trip.id")
    java.util.stream.Stream<Trip> exportHistory(Long vehicleId);

    @Modifying
    @Query("update Trip trip set trip.vehicleId = :vehicleId, trip.status = :status where trip.id in :tripIds")
    int updateAssignment(Collection<Long> tripIds, Long vehicleId, Trip.Status status);

    @Modifying
    @Query("""
            update Trip trip set trip.vehicleId = :vehicleId, trip.status = :status
            where trip.id in :tripIds and (trip.status = 'PENDING'
              or (trip.status = :status and trip.vehicleId is not distinct from :vehicleId))
            """)
    int applyQueuedAssignment(Collection<Long> tripIds, Long vehicleId, Trip.Status status);

    @Query("select count(trip) as tripCount, sum(trip.distanceM) as distanceMeters, max(trip.startedAt) as latestStart from Trip trip where trip.vehicleId = :vehicleId")
    VehicleTripHistory.Totals totalsForVehicle(Long vehicleId);

    @Query("select max(trip.startedAt) from Trip trip where trip.vehicleId = :vehicleId and trip.startedAt < :before")
    Optional<Instant> latestStartBefore(Long vehicleId, Instant before);

    @Query("""
            select trip from Trip trip where trip.vehicleId = :vehicleId
            and trip.startedAt >= :start and trip.startedAt < :before
            order by trip.startedAt desc, trip.id desc
            """)
    List<Trip> inWindow(Long vehicleId, Instant start, Instant before);

    boolean existsByVehicleIdAndStartedAtBefore(Long vehicleId, Instant before);

    @Query("""
            select trip from Trip trip join Vehicle vehicle on vehicle.id = trip.vehicleId
            where vehicle.archived = false and trip.status = 'ASSIGNED' and trip.startLat is not null
            order by trip.startedAt desc
            """)
    List<Trip> recentAssignments(Limit limit);

    Optional<Trip> findByGeopulseId(Long id);
    List<Trip> findByStatusOrderByStartedAtDesc(Trip.Status status);
    List<Trip> findByVehicleIdOrderByStartedAtDesc(Long vehicleId);
    List<Trip> findByVehicleIdAndStatusAndEndedAtAfter(Long vehicleId, Trip.Status status, Instant after);
    List<Trip> findByVehicleIdInAndStatusAndEndedAtAfter(Collection<Long> vehicleIds, Trip.Status status, Instant after);
    List<Trip> findByStartedAtBetween(Instant from, Instant to);
    List<Trip> findByStopsCheckedFalseAndStatusNot(Trip.Status status);
    /** Sorted ones (on a vehicle or not mine), newest first, from before {@code before}. */
    List<Trip> findByStatusNotAndStartedAtBeforeOrderByStartedAtDescIdDesc(Trip.Status status, Instant before, Limit limit);
    List<Trip> findByStatusNotAndStartedAtOrderByIdDesc(Trip.Status status, Instant at);
    long countByStatus(Trip.Status status);
}
