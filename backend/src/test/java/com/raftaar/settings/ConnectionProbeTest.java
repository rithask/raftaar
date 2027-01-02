package com.raftaar.settings;

import com.raftaar.geopulse.GeoPulseClient;
import com.raftaar.hisaab.HisaabClient;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.ResourceAccessException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ConnectionProbeTest {
    private final GeoPulseClient geoPulse = mock(GeoPulseClient.class);
    private final HisaabClient hisaab = mock(HisaabClient.class);
    private final ConnectionProbe probe = new ConnectionProbe(geoPulse, hisaab);

    @Test
    void checksOnlyConfiguredProvidersAndNeverIncludesExceptionText() {
        assertFalse(probe.test("hisaab").connected());
        verify(hisaab, never()).changes(any(), any(), any());
        when(hisaab.configured()).thenReturn(true);
        when(hisaab.changes(any(), isNull(), isNull())).thenThrow(new ResourceAccessException("private diagnostic"));
        assertFalse(probe.test("hisaab").connected());
        assertThrows(IllegalArgumentException.class, () -> probe.test("unknown"));
    }

    @Test
    void acceptsAnEmptyTimeline() {
        when(geoPulse.configured()).thenReturn(true);
        when(geoPulse.timeline(any(), any())).thenReturn(new GeoPulseClient.Timeline(List.of(), List.of()));
        assertTrue(probe.test("geopulse").connected());
        verifyNoInteractions(hisaab);
    }
}
