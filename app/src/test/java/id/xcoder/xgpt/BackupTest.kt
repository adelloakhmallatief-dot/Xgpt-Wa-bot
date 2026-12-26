package id.xcoder.xgpt

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class BackupTest {
    @get:Rule val folder = TemporaryFolder()

    @Test fun roundTrip() {
        val source = folder.newFolder("a", "data")
        File(source, "sessions/628").mkdirs()
        File(source, "sessions/628/creds.json").writeText("rahasia")
        File(source, "xgpt.db").writeText("db")
        val file = Backup.create(source, Backup.Settings("sk-test", "model-x"), "password123")

        val target = folder.newFolder("b", "data")
        File(target, "lama.txt").writeText("lama")
        assertThrows(IllegalArgumentException::class.java) { Backup.restore(file, target, "salahsalah") }
        assertEquals("lama", File(target, "lama.txt").readText())

        val settings = Backup.restore(file, target, "password123")
        assertEquals("sk-test", settings.apiKey)
        assertEquals("model-x", settings.model)
        assertEquals("rahasia", File(target, "sessions/628/creds.json").readText())
        assertEquals(false, File(target, "lama.txt").exists())
    }

    /** Kecocokan dengan versi Windows; file disiapkan oleh CI. */
    @Test fun worksWithDesktop() {
        val fromDesktop = System.getenv("XGPT_FROM_DESKTOP") ?: return
        val target = folder.newFolder("x", "data")
        assertEquals("sk-win", Backup.restore(File(fromDesktop).readBytes(), target, "password123").apiKey)
        assertEquals("windows", File(target, "asal.txt").readText())

        val source = folder.newFolder("y", "data")
        File(source, "asal.txt").writeText("android")
        File(System.getenv("XGPT_FROM_ANDROID")!!)
            .writeBytes(Backup.create(source, Backup.Settings("sk-android", "m"), "password123"))
    }

    @Test fun rejectsShortPasswordAndForeignFile() {
        val dir = folder.newFolder("data")
        assertThrows(IllegalArgumentException::class.java) { Backup.create(dir, Backup.Settings("", ""), "123") }
        assertThrows(IllegalArgumentException::class.java) { Backup.restore(ByteArray(64), dir, "password123") }
    }
}
