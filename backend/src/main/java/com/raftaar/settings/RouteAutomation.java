package com.raftaar.settings;

import com.raftaar.common.Settings;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/automation/routes")
public class RouteAutomation {
    private final Settings settings;

    public RouteAutomation(Settings settings) {
        this.settings = settings;
    }

    @GetMapping
    public boolean enabled() {
        return settings.get("automation.routes").map(Boolean::parseBoolean).orElse(false);
    }

    @PutMapping
    public void change(@RequestBody boolean enabled) {
        settings.set("automation.routes", enabled);
    }
}
