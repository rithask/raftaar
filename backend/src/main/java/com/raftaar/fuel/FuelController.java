package com.raftaar.fuel;

import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api")
public class FuelController {
    private final FuelEntries fuelEntries;

    public FuelController(FuelEntries fuelEntries) {
        this.fuelEntries = fuelEntries;
    }

    /** Every fill-up; or, with {@code before}, the {@code months} whole months before it (the Fuel tab's older months). */
    @GetMapping("/vehicles/{vehicleId}/fuel")
    public List<FuelEntries.FuelRow> list(@PathVariable Long vehicleId, @RequestParam(required = false) Instant before,
                                          @RequestParam(defaultValue = "6") int months) {
        return before == null ? fuelEntries.list(vehicleId) : fuelEntries.monthsBefore(vehicleId, before, Math.clamp(months, 1, 120));
    }

    /** One fill-up with its mileage (search opening one older than the vehicle page sends). */
    @GetMapping("/fuel/{id}")
    public FuelEntries.FuelRow row(@PathVariable Long id) {
        return fuelEntries.row(id);
    }

    @PostMapping("/vehicles/{vehicleId}/fuel")
    public FuelEntry add(@PathVariable Long vehicleId, @RequestBody FuelEntries.Input input) {
        return fuelEntries.add(vehicleId, input);
    }

    @PutMapping("/fuel/{id}")
    public FuelEntry update(@PathVariable Long id, @RequestBody FuelEntries.Input input) {
        return fuelEntries.update(id, input);
    }

    @PostMapping("/fuel/{id}/resolve")
    public FuelEntry resolveIssue(@PathVariable Long id) {
        return fuelEntries.resolveIssue(id);
    }

    @DeleteMapping("/fuel/{id}")
    public void delete(@PathVariable Long id) {
        fuelEntries.delete(id);
    }
}
