package com.raftaar.inbox;

import com.raftaar.expense.Expense;
import com.raftaar.fuel.FuelEntries;
import com.raftaar.fuel.FuelEntry;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api")
public class InboxController {
    private final Inbox inbox;
    private final Trips trips;
    private final Suggestions suggestions;
    private final VehicleTripHistory vehicleTripHistory;

    public InboxController(Inbox inbox, Trips trips, Suggestions suggestions, VehicleTripHistory vehicleTripHistory) {
        this.vehicleTripHistory = vehicleTripHistory;
        this.inbox = inbox;
        this.trips = trips;
        this.suggestions = suggestions;
    }

    @GetMapping("/inbox")
    public Inbox.Overview overview() {
        return inbox.overview();
    }

    @GetMapping("/inbox/handled")
    public Inbox.HandledPage handled(@RequestParam(required = false) Instant before, @RequestParam(defaultValue = "30") int limit) {
        // the first page: everything, including a payment stamped a little ahead of this server's clock
        return inbox.handled(before != null ? before : Instant.now().plus(Duration.ofDays(1)), Math.clamp(limit, 1, 100));
    }

    public record Assign(Long vehicleId) {}

    public record AssignAll(List<Long> tripIds, Long vehicleId) {}

    public record Dismiss(String reason) {}

    public record TripIds(List<Long> tripIds) {}

    public record UndoAdd(Long recordId) {}

    public record Category(String name) {}
    public record Categories(List<Long> tripIds, String name) {}

    @PutMapping("/trips/categories")
    public void categorize(@RequestBody Categories request) {
        trips.changeCategories(request.tripIds(), request.name());
    }

    @PutMapping("/trips/{id}/category")
    public void changeCategory(@PathVariable Long id, @RequestBody Category category) {
        trips.changeCategory(id, category.name());
    }

    public record RouteSample(double lat, double lng, Instant timestamp, Double altitude) {}

    @GetMapping("/trips/{id}/points")
    public List<RouteSample> points(@PathVariable Long id) {
        return trips.samples(id).stream()
                .map(point -> new RouteSample(point.coordinates().lat(), point.coordinates().lng(), point.timestamp(), point.altitude()))
                .toList();
    }

    @PostMapping("/trips/{id}/assign")
    public Trip assign(@PathVariable Long id, @RequestBody Assign assign) {
        return trips.assign(id, assign.vehicleId());
    }

    @PostMapping("/trips/assign")
    public int assignAll(@RequestBody AssignAll assign) {
        return trips.assignAll(assign.tripIds(), assign.vehicleId());
    }

    @PostMapping("/trips/assign-queued")
    public int applyQueuedAssignment(@RequestBody AssignAll assignment) {
        return trips.applyQueuedAssignment(assignment.tripIds(), assignment.vehicleId());
    }

    @PostMapping("/trips/unassign")
    public int unassignAll(@RequestBody TripIds picked) {
        return trips.unassignAll(picked.tripIds());
    }

    @PostMapping("/trips/{id}/unassign")
    public Trip unassign(@PathVariable Long id) {
        return trips.unassign(id);
    }

    @GetMapping("/vehicles/{vehicleId}/trip-history")
    public VehicleTripHistory.Month tripHistory(@PathVariable Long vehicleId, @RequestParam(required = false) Instant before) {
        return vehicleTripHistory.load(vehicleId, before);
    }

    @GetMapping("/vehicles/{vehicleId}/trips")
    public List<Trip> forVehicle(@PathVariable Long vehicleId) {
        return trips.forVehicle(vehicleId);
    }

    @PostMapping("/suggestions/{id}/fuel")
    public FuelEntry acceptFuel(@PathVariable Long id, @RequestBody FuelEntries.Input input) {
        return suggestions.acceptFuel(id, input);
    }

    @PostMapping("/suggestions/{id}/expense")
    public Expense acceptExpense(@PathVariable Long id, @RequestBody Suggestions.ExpenseInput input) {
        return suggestions.acceptExpense(id, input);
    }

    @PostMapping("/suggestions/{id}/undo-add")
    public Suggestion undoAdd(@PathVariable Long id, @RequestBody UndoAdd undo) {
        return suggestions.undoAdd(id, undo.recordId());
    }

    @PostMapping("/suggestions/{id}/restore")
    public Suggestion restore(@PathVariable Long id) {
        return suggestions.restore(id);
    }

    @PostMapping("/suggestions/{id}/dismiss")
    public void dismiss(@PathVariable Long id, @RequestBody(required = false) Dismiss dismiss) {
        suggestions.dismiss(id, dismiss == null ? null : dismiss.reason());
    }
}
