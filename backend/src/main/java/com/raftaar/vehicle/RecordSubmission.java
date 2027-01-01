package com.raftaar.vehicle;

import com.raftaar.expense.Expenses;
import com.raftaar.upkeep.ServiceRecords;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/** Claim a submission and create its record in the same transaction, including reminder updates. */
@RestController
@RequestMapping("/api/vehicles/{vehicleId}/records")
public class RecordSubmission {
    private final JdbcTemplate database;
    private final Expenses expenses;
    private final ServiceRecords services;
    private final Odometers odometers;

    public RecordSubmission(JdbcTemplate database, Expenses expenses, ServiceRecords services, Odometers odometers) {
        this.database = database;
        this.expenses = expenses;
        this.services = services;
        this.odometers = odometers;
    }

    @PostMapping("/expenses/{requestId}")
    @Transactional
    public void expense(@PathVariable Long vehicleId, @PathVariable UUID requestId, @RequestBody Expenses.Input input) {
        if (claim(requestId)) expenses.add(vehicleId, input);
    }

    @PostMapping("/services/{requestId}")
    @Transactional
    public void service(@PathVariable Long vehicleId, @PathVariable UUID requestId, @RequestBody ServiceRecords.Input input) {
        if (claim(requestId)) services.add(vehicleId, input);
    }

    @PostMapping("/odometer/{requestId}")
    @Transactional
    public void reading(@PathVariable Long vehicleId, @PathVariable UUID requestId, @RequestBody Odometers.Input input) {
        if (claim(requestId)) odometers.add(vehicleId, input);
    }

    private boolean claim(UUID requestId) {
        return database.update("insert into record_receipt(request_id) values (?) on conflict do nothing", requestId) == 1;
    }
}
