package com.raftaar.inbox;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/trips/{tripId}/previous-leg")
public class TripLegs {
    private final JdbcTemplate database;

    public TripLegs(JdbcTemplate database) {
        this.database = database;
    }

    @PutMapping("/{previousId}")
    @Transactional
    public void merge(@PathVariable long tripId, @PathVariable long previousId) {
        database.queryForList("select id from trip where id in (?, ?) order by id for update", tripId, previousId);
        int changed = database.update("""
                update trip later set previous_leg_id = earlier.id from trip earlier
                where later.id = ? and earlier.id = ? and later.id <> earlier.id
                  and earlier.vehicle_id = later.vehicle_id
                  and earlier.previous_leg_id is null and later.previous_leg_id is null
                  and later.started_at between earlier.ended_at and earlier.ended_at + interval '30 minutes'
                  and earlier.started_at < later.started_at
                  and not exists (select 1 from trip other where other.previous_leg_id in (earlier.id, later.id))
                  and not exists (select 1 from trip other where other.vehicle_id = later.vehicle_id
                      and other.started_at > earlier.started_at and other.started_at < later.started_at)
                """, tripId, previousId);
        if (changed != 1) throw new IllegalArgumentException("Choose two consecutive trips within 30 minutes.");
    }

    @DeleteMapping
    public void split(@PathVariable long tripId) {
        database.update("update trip set previous_leg_id = null where id = ?", tripId);
    }
}
