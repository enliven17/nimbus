package app.nimbus.launcher

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WakeRulesTest {
    private val home = WakeRules.Inputs(
        enabled = true, permission = true, modelReady = true, homeVisible = true, charging = false,
        screenOn = true, powerSave = false, micBusy = false, serviceRunning = false,
    )

    @Test fun listensOnHome() = assertTrue(WakeRules.shouldListen(home))

    @Test fun anyMissingRequirementStopsIt() {
        for (i in listOf(home.copy(enabled = false), home.copy(permission = false), home.copy(modelReady = false),
            home.copy(powerSave = true), home.copy(micBusy = true), home.copy(screenOn = false))) {
            assertFalse(i.toString(), WakeRules.shouldListen(i))
        }
    }

    @Test fun inAnotherAppOnlyWhileChargingWithService() {
        val away = home.copy(homeVisible = false)
        assertFalse(WakeRules.shouldListen(away))
        assertFalse(WakeRules.shouldListen(away.copy(charging = true)))
        assertTrue(WakeRules.shouldListen(away.copy(charging = true, serviceRunning = true)))
        assertTrue(WakeRules.shouldListen(away.copy(charging = true, serviceRunning = true, screenOn = false)))
        assertFalse(WakeRules.shouldListen(away.copy(charging = false, serviceRunning = true, screenOn = false)))
    }

    @Test fun serviceOnlyWhileChargingAndArmed() {
        assertFalse(WakeRules.wantService(home))
        assertTrue(WakeRules.wantService(home.copy(charging = true)))
        assertFalse(WakeRules.wantService(home.copy(charging = true, enabled = false)))
        assertFalse(WakeRules.wantService(home.copy(charging = true, powerSave = true)))
        assertFalse(WakeRules.wantService(home.copy(charging = true, permission = false)))
        // Command listening pauses the recognizer but keeps the service
        assertTrue(WakeRules.wantService(home.copy(charging = true, micBusy = true)))
    }

    @Test fun finalResults() {
        assertTrue(WakeRules.heard("""{"text": "hey nimbus"}""", partial = false))
        assertTrue(WakeRules.heard("""{"text": "[unk] hey nimbus [unk]"}""", partial = false))
        assertTrue(WakeRules.heard("""{"text": "Hey Nimbus."}""", partial = false))
        assertTrue(WakeRules.heard("""{"text": "hay nimbus"}""", partial = false))
        assertFalse(WakeRules.heard("""{"text": "nimbus"}""", partial = false))
        assertFalse(WakeRules.heard("""{"text": "hey [unk]"}""", partial = false))
        assertFalse(WakeRules.heard("""{"text": "nimbus hey"}""", partial = false))
        assertFalse(WakeRules.heard("""{"text": "hey nimbuses"}""", partial = false))
        assertFalse(WakeRules.heard("""{"text": ""}""", partial = false))
        assertFalse(WakeRules.heard("not json", partial = false))
    }

    @Test fun partialsNeedTheDecoderPastThePhrase() {
        assertFalse(WakeRules.heard("""{"partial": "hey nimbus"}""", partial = true))
        assertTrue(WakeRules.heard("""{"partial": "hey nimbus [unk]"}""", partial = true))
        assertFalse(WakeRules.heard("""{"text": "hey nimbus [unk]"}""", partial = true))
    }

    @Test fun cooldown() {
        assertFalse(WakeRules.cooledDown(10_000, 11_999))
        assertTrue(WakeRules.cooledDown(10_000, 12_000))
        assertTrue(WakeRules.cooledDown(0, 5_000))
    }
}
