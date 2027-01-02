package com.raftaar.settings;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import java.time.Instant;
import java.sql.Timestamp;

@RestController
@RequestMapping("/api/backups")
public class BackupSchedule {
    private final JdbcTemplate database;

    public BackupSchedule(JdbcTemplate database) {
        this.database = database;
    }

    public record Status(int keepCount, boolean requested, boolean online, Instant verifiedAt, Instant failedAt) {}

    private static Instant instant(Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toInstant();
    }

    @GetMapping
    public Status status() {
        return database.queryForObject("""
                select keep_count, requested, coalesce(heartbeat > now() - interval '3 minutes', false),
                       verified_at, failed_at from backup_schedule
                """, (row, index) -> new Status(row.getInt(1), row.getBoolean(2), row.getBoolean(3),
                instant(row.getTimestamp(4)), instant(row.getTimestamp(5))));
    }

    @PutMapping
    public void retain(@RequestBody int count) {
        if (count < 0 || count > 365) throw new IllegalArgumentException("Choose 0 to 365 backups.");
        database.update("update backup_schedule set keep_count = ?", count);
    }

    @PostMapping
    public void request() {
        int accepted = database.update("""
                update backup_schedule set requested = true
                where heartbeat > now() - interval '3 minutes' and not requested
                """);
        if (accepted == 0) throw new IllegalArgumentException("Backup worker unavailable or already busy.");
    }
}
