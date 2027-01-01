package com.raftaar.expense;

import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/automation/expenses")
public class RecurringExpenseController {
    private final RecurringExpenses expenses;

    public RecurringExpenseController(RecurringExpenses expenses) {
        this.expenses = expenses;
    }

    @GetMapping
    public List<RecurringExpenses.Schedule> list() {
        return expenses.list();
    }

    @PostMapping
    public void create(@RequestBody RecurringExpenses.Schedule schedule) {
        expenses.create(schedule);
    }

    @DeleteMapping("/{identifier}")
    public void stop(@PathVariable long identifier) {
        expenses.stop(identifier);
    }
}
