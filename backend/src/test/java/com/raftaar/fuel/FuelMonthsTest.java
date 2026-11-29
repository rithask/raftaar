package com.raftaar.fuel;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Fill-ups a few months at a time: pages meet exactly, with nothing missed or repeated. */
class FuelMonthsTest {
    static final ZoneId ZONE = ZoneId.systemDefault();

    static Instant at(int year, int month, int day, int hour) {
        return LocalDateTime.of(year, month, day, hour, 0).atZone(ZONE).toInstant();
    }

    /** One fill-up on the 1st and one on the last day of each month from Jan 2024 to Nov 2026, newest first. */
    static List<FuelEntries.FuelRow> rows() {
        var rows = new ArrayList<FuelEntries.FuelRow>();
        long id = 1;
        for (var month = java.time.YearMonth.of(2024, 1); !month.isAfter(java.time.YearMonth.of(2026, 11)); month = month.plusMonths(1)) {
            for (int day : new int[]{1, month.lengthOfMonth()}) {
                var fill = new FuelEntry();
                fill.id = id++;
                fill.filledAt = at(month.getYear(), month.getMonthValue(), day, day == 1 ? 0 : 23);
                rows.add(new FuelEntries.FuelRow(fill, null, null, null));
            }
        }
        return rows.reversed();
    }

    @Test
    void theFirstPageIsTheLastTwelveMonthsToTheNewest() {
        var all = rows();
        var first = FuelEntries.within(all, all.getFirst().entry().filledAt.plusNanos(1), 12);
        assertEquals(24, first.size(), "Dec 2025 to Nov 2026, two a month");
        assertEquals(at(2025, 12, 1, 0), first.getLast().entry().filledAt);
    }

    @Test
    void eachNextPageStartsWhereTheLastEnded() {
        var all = rows();
        var seen = new ArrayList<>(FuelEntries.within(all, all.getFirst().entry().filledAt.plusNanos(1), 12));
        while (seen.size() < all.size()) {
            // the next page: before the start of the oldest month seen so far, as the Fuel tab asks
            var oldest = seen.getLast().entry().filledAt.atZone(ZONE);
            Instant before = oldest.toLocalDate().withDayOfMonth(1).atStartOfDay(ZONE).toInstant();
            var page = FuelEntries.within(all, before, 6);
            assertFalse(page.isEmpty(), "no empty page before the end");
            seen.addAll(page);
        }
        assertEquals(all, seen, "every fill-up once, in order");
    }
}
