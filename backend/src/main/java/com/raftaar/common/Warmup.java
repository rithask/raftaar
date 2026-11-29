package com.raftaar.common;

import com.raftaar.inbox.Inbox;
import com.raftaar.vehicle.Garage;
import com.raftaar.vehicle.Vehicle;
import com.raftaar.vehicle.VehiclePage;
import com.raftaar.vehicle.VehicleRepo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/**
 * The first requests after the server starts are several times slower than later ones (measured: the garage 196 ms
 * at first, 23 ms once warm), while classes load, the JIT compiles and the database's statements are prepared.
 * Right after starting, this makes what every launch of the app asks for (the garage, each vehicle's page, the
 * inbox) a few times in the background, through to their JSON, so the first real request finds it all warm.
 * It doesn't hold up starting, and anything going wrong only ends it early.
 */
@Component
class Warmup {
    private static final Logger log = LoggerFactory.getLogger(Warmup.class);
    /** Enough rounds for the JIT to compile what these requests run most. */
    private static final int ROUNDS = 5;

    private final Garage garage;
    private final VehiclePage vehiclePage;
    private final Inbox inbox;
    private final VehicleRepo vehicles;
    private final ObjectMapper json;

    Warmup(Garage garage, VehiclePage vehiclePage, Inbox inbox, VehicleRepo vehicles, ObjectMapper json) {
        this.garage = garage;
        this.vehiclePage = vehiclePage;
        this.inbox = inbox;
        this.vehicles = vehicles;
        this.json = json;
    }

    @EventListener(ApplicationReadyEvent.class)
    void start() {
        Thread.ofVirtual().name("warm-up").start(this::run);
    }

    private void run() {
        long started = System.nanoTime();
        try {
            var ids = vehicles.findAll().stream().map((Vehicle vehicle) -> vehicle.id).toList();
            for (int round = 0; round < ROUNDS; round++) {
                json.writeValueAsBytes(garage.overview());
                for (Long id : ids) json.writeValueAsBytes(vehiclePage.load(id));
                json.writeValueAsBytes(inbox.overview());
            }
            log.debug("Warmed up in {} ms ({} vehicles)", (System.nanoTime() - started) / 1_000_000, ids.size());
        } catch (RuntimeException e) {
            log.debug("Warm-up stopped early: {}", e.getMessage());
        }
    }
}
