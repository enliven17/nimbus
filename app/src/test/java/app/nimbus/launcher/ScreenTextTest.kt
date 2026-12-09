package app.nimbus.launcher

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ScreenTextTest {
    @Test fun scoreOrdersMatches() {
        assertEquals(4, ScreenText.score("send", "Send"))
        assertEquals(3, ScreenText.score("send", "Send SMS"))
        assertEquals(2, ScreenText.score("search", "Search or type URL".replace("Search", "Quick search")))
        assertEquals(1, ScreenText.score("new chat", "Start a new group chat"))
        assertEquals(0, ScreenText.score("call", "Settings"))
        assertEquals(0, ScreenText.score("", "Settings"))
    }

    @Test fun blocksOwnAppPermissionsAndSecuritySettings() {
        val own = "app.nimbus.launcher"
        assertNotNull(ScreenText.blocked(own, own, "Home"))
        assertNotNull(ScreenText.blocked("com.google.android.permissioncontroller", own, "Allow access?"))
        assertNotNull(ScreenText.blocked("com.android.settings", own, "Screen lock Choose a PIN"))
        assertNotNull(ScreenText.blocked("com.android.settings", own, "Accessibility Downloaded apps"))
        assertNull(ScreenText.blocked("com.android.settings", own, "Settings Search settings Network & internet"))
        assertNull(ScreenText.blocked("com.whatsapp", own, "Chats Ali"))
    }

    @Test fun clipShortensLongText() {
        val c = ScreenText.clip("a".repeat(200))
        assertEquals(ScreenText.MAX_TEXT, c.length)
        assertTrue(c.endsWith("…"))
        assertEquals("two words", ScreenText.clip("  two \n words "))
    }

    @Test fun numbersVersusNames() {
        assertTrue(Messaging.isNumber("+90 (555) 123-45-67"))
        assertTrue(Messaging.isNumber("5551234"))
        assertEquals(false, Messaging.isNumber("Ali"))
        assertEquals(false, Messaging.isNumber("Ali 2"))
    }
}
