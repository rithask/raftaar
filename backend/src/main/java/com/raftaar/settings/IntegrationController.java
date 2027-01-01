package com.raftaar.settings;

import com.raftaar.common.SyncLog;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/integrations")
public class IntegrationController {
    private final Integrations integrations;

    private final SyncLog history;

    public IntegrationController(Integrations integrations, SyncLog history) {
        this.history = history;
        this.integrations = integrations;
    }

    @GetMapping("/history")
    public List<SyncLog.Run> history() {
        return history.history();
    }

    @GetMapping
    public List<Integrations.Integration> all() {
        return integrations.all();
    }

    @PostMapping("/{name}/run")
    public Map<String, String> run(@PathVariable String name) {
        return Map.of("result", integrations.run(name));
    }
}
