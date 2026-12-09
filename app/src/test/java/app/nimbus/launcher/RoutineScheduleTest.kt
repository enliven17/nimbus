package app.nimbus.launcher

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDateTime

class RoutineScheduleTest {
    private fun t(s: String) = LocalDateTime.parse(s)
    private val anchor = t("2026-12-07T10:00") // a Monday

    @Test fun parsesCommonForms() {
        assertEquals("daily 08:00", RoutineSchedule.parse("daily at 8:00"))
        assertEquals("daily 20:30", RoutineSchedule.parse("every evening at 8:30pm"))
        assertEquals("daily 07:05", RoutineSchedule.parse("07:05"))
        assertEquals("weekdays 07:30", RoutineSchedule.parse("Weekdays 7:30am"))
        assertEquals("every 3h", RoutineSchedule.parse("every 3 hours"))
        assertEquals("once 2026-12-10T09:00", RoutineSchedule.parse("once at 2026-12-10T9:00"))
        assertNull(RoutineSchedule.parse("sometimes"))
        assertNull(RoutineSchedule.parse("daily 25:00"))
        assertNull(RoutineSchedule.parse("every 0 hours"))
        assertNull(RoutineSchedule.parse("once 2026-13-40T09:00"))
    }

    @Test fun dailyIsTodayOrTomorrow() {
        assertEquals(t("2026-12-09T08:00"), RoutineSchedule.next("daily 08:00", t("2026-12-09T07:59"), anchor))
        assertEquals(t("2026-12-10T08:00"), RoutineSchedule.next("daily 08:00", t("2026-12-09T08:00"), anchor))
    }

    @Test fun weekdaysSkipTheWeekend() {
        // Friday after the time -> Monday
        assertEquals(t("2026-12-14T07:30"), RoutineSchedule.next("weekdays 07:30", t("2026-12-11T09:00"), anchor))
        assertEquals(t("2026-12-14T07:30"), RoutineSchedule.next("weekdays 07:30", t("2026-12-12T06:00"), anchor))
        assertEquals(t("2026-12-11T07:30"), RoutineSchedule.next("weekdays 07:30", t("2026-12-10T08:00"), anchor))
    }

    @Test fun everyNHoursStepsFromTheAnchor() {
        assertEquals(t("2026-12-07T13:00"), RoutineSchedule.next("every 3h", t("2026-12-07T10:00"), anchor))
        assertEquals(t("2026-12-07T16:00"), RoutineSchedule.next("every 3h", t("2026-12-07T13:00"), anchor))
        assertEquals(t("2026-12-08T10:00"), RoutineSchedule.next("every 3h", t("2026-12-08T08:30"), anchor))
    }

    @Test fun onceOnlyInTheFuture() {
        assertEquals(t("2026-12-10T09:00"), RoutineSchedule.next("once 2026-12-10T09:00", t("2026-12-09T09:00"), anchor))
        assertNull(RoutineSchedule.next("once 2026-12-10T09:00", t("2026-12-10T09:00"), anchor))
    }
}
