package com.raftaar.notifications;

import com.raftaar.common.Settings;
import com.raftaar.reports.VehicleReports;
import com.raftaar.vehicle.Vehicle;
import com.raftaar.vehicle.VehicleRepo;
import org.junit.jupiter.api.Test;

import java.time.YearMonth;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DeliveryScheduleTest {
    @Test
    void quietHoursWrapAtMidnightAndExcludeEndHour() {
        var overnight = new DeliverySchedule.Preferences(false, 22, 7, "UTC");
        assertTrue(overnight.quiet(22));
        assertTrue(overnight.quiet(0));
        assertFalse(overnight.quiet(7));
        assertFalse(overnight.quiet(15));
        assertFalse(new DeliverySchedule.Preferences(false, 9, 9, "UTC").quiet(9));
    }

    @Test
    void digestOnlyIncludesLastMonthAndOnlySendsWhenEnabled() {
        Settings settings = mock(Settings.class);
        Notifications notifications = mock(Notifications.class);
        VehicleReports reports = mock(VehicleReports.class);
        VehicleRepo vehicles = mock(VehicleRepo.class);
        var schedule = new DeliverySchedule(settings, notifications, reports, vehicles);
        schedule.monthlyDigest();
        verifyNoInteractions(notifications);
        var vehicle = new Vehicle();
        vehicle.id = 3L;
        vehicle.name = "Test Car";
        var month = YearMonth.now().minusMonths(1);
        when(settings.get("reports.monthly")).thenReturn(Optional.of("true"));
        when(notifications.configured()).thenReturn(true);
        when(vehicles.findByArchivedFalse()).thenReturn(List.of(vehicle));
        when(reports.activities(vehicle.id, month.getYear())).thenReturn(List.of(
                new VehicleReports.Activity(month.atDay(1), "Expense", "Tax", 75, null, 0, null, null),
                new VehicleReports.Activity(month.atDay(2), "Trip", "Car", 0, null, 42, 10, null),
                new VehicleReports.Activity(month.minusMonths(1).atDay(1), "Fuel", "Pump", 880, null, 0, null, null)));
        when(notifications.send(anyString(), anyString(), any(), anyString()))
                .thenReturn(new Notifications.Outcome(1, 0, List.of()));
        schedule.monthlyDigest();
        verify(settings).set("reports.sent", month);
        when(settings.get("reports.sent")).thenReturn(Optional.of(month.toString()));
        schedule.monthlyDigest();
        verify(notifications, times(1)).send("Vehicle report · " + month, "Test Car · 42 km · ₹75", AppriseClient.Level.INFO, "/reports");
    }
}
