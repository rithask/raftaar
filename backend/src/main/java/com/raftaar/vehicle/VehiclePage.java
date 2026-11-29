package com.raftaar.vehicle;

import com.raftaar.expense.Expense;
import com.raftaar.fuel.FuelEntries;
import com.raftaar.inbox.Trip;
import com.raftaar.inbox.Trips;
import com.raftaar.upkeep.Reminders;
import com.raftaar.upkeep.ServiceRecords;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Everything the vehicle page shows, in one response and from one load of the vehicle's records: its summary,
 * fill-ups, reminders, services, expenses and trips. The same as asking each endpoint separately.
 */
@Service
@Transactional(readOnly = true)
public class VehiclePage {
    private final Vehicles vehicles;
    private final VehicleStats stats;
    private final FuelEntries fuelEntries;
    private final ServiceRecords serviceRecords;
    private final Reminders reminders;
    private final Trips trips;

    public VehiclePage(Vehicles vehicles, VehicleStats stats, FuelEntries fuelEntries, ServiceRecords serviceRecords, Reminders reminders,
                       Trips trips) {
        this.vehicles = vehicles;
        this.stats = stats;
        this.fuelEntries = fuelEntries;
        this.serviceRecords = serviceRecords;
        this.reminders = reminders;
        this.trips = trips;
    }

    /**
     * {@code fuel}: the last {@link #FUEL_MONTHS} months of fill-ups (up to the newest one), newest first; the older
     * months come from GET /vehicles/{id}/fuel?before= as the Fuel tab asks. {@code fuelCount}: all of them.
     */
    public record Page(VehicleStats.Summary summary, List<FuelEntries.FuelRow> fuel, int fuelCount, List<VehicleStats.ReminderView> reminders,
                       List<ServiceRecords.ServiceRow> services, List<Expense> expenses, List<Trip> trips) {}

    /** How many months of fill-ups a vehicle's page brings: the Fuel tab's first six, and the six after. */
    static final int FUEL_MONTHS = 12;

    public Page load(Long vehicleId) {
        Vehicle vehicle = vehicles.get(vehicleId);
        VehicleHistory history = stats.history(vehicle);
        VehicleStats.Summary summary = stats.summary(history);
        var fuel = fuelEntries.rows(vehicle, history.fills());
        var recent = fuel.isEmpty() ? fuel : FuelEntries.within(fuel, fuel.getFirst().entry().filledAt.plusNanos(1), FUEL_MONTHS);
        return new Page(summary, recent, fuel.size(), reminders.views(history.reminders(), summary.odometer()),
                serviceRecords.rows(history.services()), history.expenses(), trips.forVehicle(vehicleId));
    }
}
