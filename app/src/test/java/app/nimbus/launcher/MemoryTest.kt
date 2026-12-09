package app.nimbus.launcher

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MemoryTest {
    private var stored: String? = null
    private val memory = Memory({ stored }, { stored = it })

    @Test fun addListRemoveClear() {
        val a = memory.add("  Ali is   my brother ", now = 1)
        memory.add("Likes oat milk", now = 2)
        assertEquals(listOf("Likes oat milk", "Ali is my brother"), memory.all().map { it.text })
        assertTrue(memory.remove(a.id))
        assertFalse(memory.remove(a.id))
        assertEquals(1, Memory({ stored }, { stored = it }).all().size) // survives a reload
        memory.clear()
        assertTrue(memory.all().isEmpty())
    }

    @Test fun sameFactIsNotDuplicated() {
        memory.add("Lives in Izmir", now = 1)
        memory.add("lives in izmir", now = 2)
        assertEquals(1, memory.all().size)
    }

    @Test(expected = IllegalArgumentException::class) fun refusesPasswords() { memory.add("My wifi password is hunter2") }

    @Test fun secretDetection() {
        assertTrue(Memory.looksSecret("card 4111 1111 1111 1111"))
        assertTrue(Memory.looksSecret("bankanın şifre 1234"))
        assertTrue(Memory.looksSecret("my PIN is 0000"))
        assertFalse(Memory.looksSecret("Ali's number is +90 555 123 45 67"))
        assertFalse(Memory.looksSecret("Plays pinball on Fridays"))
    }

    @Test fun ranksByKeywordOverlapThenRecency() {
        val facts = listOf(
            Memory.Fact("1", "Works at a bakery", 3),
            Memory.Fact("2", "Ali is the user's brother", 1),
            Memory.Fact("3", "Brother Ali likes football", 2),
        )
        assertEquals(listOf("3", "2", "1"), Memory.rank(facts, "send ali football scores").map { it.id })
        assertEquals(listOf("1", "3", "2"), Memory.rank(facts, "").map { it.id })
    }

    @Test fun digestRespectsCap() {
        val facts = (1..100).map { Memory.Fact("$it", "Fact number $it about something fairly long", it.toLong()) }
        val d = Memory.digest(facts, "", Memory.CAP_BYTES)
        assertTrue(d.toByteArray().size <= Memory.CAP_BYTES)
        assertTrue(d.startsWith("- Fact number 100"))
    }

    @Test fun prefixIsEmptyWhenOffOrEmpty() {
        assertEquals("", memory.prefix("hi"))
        memory.add("Name is Cem")
        assertTrue(memory.prefix("hi").contains("- Name is Cem"))
        assertEquals("", Memory({ stored }, { stored = it }, enabled = { false }).prefix("hi"))
    }
}
