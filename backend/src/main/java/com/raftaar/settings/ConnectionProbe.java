package com.raftaar.settings;

import com.raftaar.geopulse.GeoPulseClient;
import com.raftaar.hisaab.HisaabClient;
import org.springframework.web.bind.annotation.*;
import java.time.Instant;
import java.util.Objects;

@RestController
@RequestMapping("/api/integrations")
public class ConnectionProbe {
    private final GeoPulseClient geoPulse;
    private final HisaabClient hisaab;

    public ConnectionProbe(GeoPulseClient geoPulse, HisaabClient hisaab) {
        this.geoPulse = geoPulse;
        this.hisaab = hisaab;
    }

    public record Result(boolean connected, long milliseconds) {}

    @PostMapping("/{name}/test")
    public Result test(@PathVariable String name) {
        long start = System.nanoTime();
        Instant now = Instant.now();
        try {
            switch (name) {
                case "geopulse" -> {
                    if (!geoPulse.configured()) return new Result(false, 0);
                    Objects.requireNonNull(geoPulse.timeline(now.minusSeconds(300), now));
                }
                case "hisaab" -> {
                    if (!hisaab.configured()) return new Result(false, 0);
                    Objects.requireNonNull(hisaab.changes(now.minusSeconds(300), null, null));
                }
                default -> throw new IllegalArgumentException("Unknown integration");
            }
            return new Result(true, (System.nanoTime() - start) / 1_000_000);
        } catch (org.springframework.web.client.RestClientException | NullPointerException failure) {
            return new Result(false, (System.nanoTime() - start) / 1_000_000);
        }
    }
}
