package com.raftaar.common;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import java.util.List;

import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;

/**
 * When each integration last ran, what it did, and its last error. Also keeps two runs of one from overlapping, and
 * is the one place a run's result or failure is logged, whether it ran on schedule or from "Sync now".
 */
@Service
public class SyncLog {
    private static final Logger log = LoggerFactory.getLogger(SyncLog.class);
    private final Settings settings;
    private final ConcurrentHashMap<String, ReentrantLock> locks = new ConcurrentHashMap<>();

    private final JdbcTemplate database;

    public SyncLog(Settings settings, JdbcTemplate database) {
        this.database = database;
        this.settings = settings;
    }

    public record Status(Instant lastRun, String lastResult, String lastError, Instant lastErrorAt, boolean running) {}

    public interface Job {
        String run() throws Exception;
    }

    /** Runs {@code job} unless it's already running; returns what it did. {@code title} names it in the log. */
    public String run(String name, String title, Job job) {
        ReentrantLock lock = locks.computeIfAbsent(name, k -> new ReentrantLock());
        if (!lock.tryLock()) {
            log.debug("{} is already running; not starting it again", title);
            return "Already running";
        }
        long started = System.nanoTime();
        try {
            String result = job.run();
            log.info("{}: {} ({} ms)", title, result, (System.nanoTime() - started) / 1_000_000);
            settings.set(name + ".lastRun", Instant.now());
            settings.set(name + ".lastResult", result);
            settings.set(name + ".lastError", null);
            remember(name, true, result);
            return result;
        } catch (Exception e) {
            Failures.log(log, title, e);
            String msg = Failures.reason(e);
            if (msg.length() > 500) msg = msg.substring(0, 500);
            settings.set(name + ".lastRun", Instant.now());
            settings.set(name + ".lastError", msg);
            settings.set(name + ".lastErrorAt", Instant.now());
            remember(name, false, msg);
            throw new IllegalStateException(msg, e);
        } finally {
            lock.unlock();
        }
    }

    public record Run(String integration, Instant completedAt, boolean successful, String detail) {}

    private void remember(String name, boolean successful, String detail) {
        try {
            database.update("insert into sync_run(integration, successful, detail) values (?, ?, ?)", name, successful, detail);
            database.update("delete from sync_run where id <= (select max(id) - 200 from sync_run)");
        } catch (RuntimeException error) {
            log.warn("Could not retain sync history for {}", name, error);
        }
    }

    public List<Run> history() {
        return database.query("select * from sync_run order by id desc limit 30", (row, index) ->
                new Run(row.getString("integration"), row.getTimestamp("completed_at").toInstant(),
                        row.getBoolean("successful"), row.getString("detail")));
    }

    public Status status(String name) {
        var lock = locks.get(name);
        return new Status(settings.instant(name + ".lastRun").orElse(null), settings.get(name + ".lastResult").orElse(null),
                settings.get(name + ".lastError").orElse(null), settings.instant(name + ".lastErrorAt").orElse(null),
                lock != null && lock.isLocked());
    }
}
