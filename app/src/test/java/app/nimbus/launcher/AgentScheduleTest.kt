package app.nimbus.launcher

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDateTime

class AgentScheduleTest {
    @Test fun parsesSeveralTimes() {
        assertEquals("daily 09:00,18:00", AgentSchedule.parse("every day at 9am and 6pm"))
        assertEquals("daily 09:00,18:00", AgentSchedule.parse("daily 18:00, 9:00"))
        assertEquals("weekdays 08:30,17:00", AgentSchedule.parse("weekdays 8:30, 17:00"))
    }

    @Test fun parsesSingleForms() {
        assertEquals("daily 09:00", AgentSchedule.parse("daily 9:00"))
        assertEquals("every 3h", AgentSchedule.parse("every 3 hours"))
        assertEquals("every 3h", AgentSchedule.parse("every 3h"))
        assertNull(AgentSchedule.parse("once at 2026-12-10T09:00"))
        assertNull(AgentSchedule.parse("sometimes"))
    }

    @Test fun nextPicksTheEarliestTime() {
        val now = LocalDateTime.parse("2026-12-10T10:00")
        assertEquals(LocalDateTime.parse("2026-12-10T18:00"), AgentSchedule.next("daily 09:00,18:00", now, now))
        assertEquals(LocalDateTime.parse("2026-12-11T09:00"), AgentSchedule.next("daily 09:00,18:00", LocalDateTime.parse("2026-12-10T19:00"), now))
    }
}
