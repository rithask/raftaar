package com.raftaar.expense;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

@Service
public class RecurringExpenses {
    private final JdbcTemplate database;
    private final Expenses expenses;

    public RecurringExpenses(JdbcTemplate database, Expenses expenses) {
        this.database = database;
        this.expenses = expenses;
    }

    public record Schedule(long id, long vehicleId, String title, Expense.Category category, BigDecimal amount,
                           LocalDate firstDue, LocalDate nextDue, int intervalMonths) {
        LocalDate followingDate() {
            YearMonth month = YearMonth.from(nextDue).plusMonths(intervalMonths);
            return month.atDay(Math.min(firstDue.getDayOfMonth(), month.lengthOfMonth()));
        }
    }

    public List<Schedule> list() {
        return schedules("order by next_due, id");
    }

    private List<Schedule> schedules(String condition) {
        return database.query("select * from recurring_expense " + condition, (row, index) ->
                new Schedule(row.getLong("id"), row.getLong("vehicle_id"), row.getString("title"),
                        Expense.Category.valueOf(row.getString("category")), row.getBigDecimal("amount"),
                        row.getObject("first_due", LocalDate.class), row.getObject("next_due", LocalDate.class),
                        row.getInt("interval_months")));
    }

    @Transactional
    public void create(Schedule schedule) {
        if (schedule.title() == null || schedule.title().isBlank() || schedule.category() == null
                || schedule.amount() == null || schedule.amount().signum() <= 0
                || schedule.firstDue() == null || schedule.firstDue().isBefore(LocalDate.now())
                || !List.of(1, 3, 12).contains(schedule.intervalMonths())) {
            throw new IllegalArgumentException("Choose a future or current date, a title, a positive amount and a frequency.");
        }
        int inserted = database.update("""
                insert into recurring_expense(vehicle_id,title,category,amount,first_due,next_due,interval_months)
                select id, ?, ?, ?, ?, ?, ? from vehicle where id = ? and not archived
                on conflict do nothing
                """, schedule.title().strip(), schedule.category().name(), schedule.amount(), schedule.firstDue(),
                schedule.firstDue(), schedule.intervalMonths(), schedule.vehicleId());
        if (inserted == 0) throw new IllegalArgumentException("Check the active vehicle and any existing schedules.");
        runDue();
    }

    public void stop(long identifier) {
        database.update("delete from recurring_expense where id = ?", identifier);
    }

    @Scheduled(initialDelayString = "PT30S", fixedDelayString = "PT1H")
    @Transactional
    public void runDue() {
        var due = schedules("""
                where next_due <= current_date and vehicle_id in (select id from vehicle where not archived)
                order by next_due, id for update skip locked
                """);
        for (Schedule schedule : due) {
            boolean alreadyLogged = Boolean.TRUE.equals(database.queryForObject("""
                    select exists(select 1 from expense where vehicle_id = ? and spent_on = ?
                    and lower(title) = lower(?) and amount = ?)
                    """, Boolean.class, schedule.vehicleId(), schedule.nextDue(), schedule.title(), schedule.amount()));
            if (!alreadyLogged) {
                expenses.add(schedule.vehicleId(), new Expenses.Input(schedule.nextDue(), schedule.category(),
                        schedule.title(), schedule.amount(), null, null, "Recorded by recurring schedule #" + schedule.id()));
                database.update("insert into automation_event(vehicle_id, detail) values (?, ?)",
                        schedule.vehicleId(), "Expense · " + schedule.title() + " · " + schedule.nextDue());
            }
            database.update("update recurring_expense set next_due = ? where id = ?", schedule.followingDate(), schedule.id());
        }
    }
}
