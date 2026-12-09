package app.nimbus.launcher

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** The JVM accepts the U regex flag but Android's ICU engine throws on it, crashing at class load. */
class RegexFlagsTest {
    @Test fun noUnicodeCharacterClassFlag() {
        val src = File("src/main/java/app/nimbus/launcher")
        assertTrue(src.isDirectory)
        val bad = src.listFiles()!!.filter { it.extension == "kt" }.filter { Regex("\\(\\?[a-zA-Z]*U").containsMatchIn(it.readText()) }
        assertTrue("U flag in ${bad.map { it.name }}", bad.isEmpty())
    }

    @Test fun patternsCompileAndMatch() {
        assertTrue(Memory.looksSecret("şifre 1234"))
        assertTrue(ScreenText.blocked("com.android.settings", "x", "Screen lock") != null)
    }
}
