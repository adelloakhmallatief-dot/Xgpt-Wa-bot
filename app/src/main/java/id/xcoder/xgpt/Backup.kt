package id.xcoder.xgpt

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.SecureRandom
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * File cadangan: "XGPT1" + salt(16) + iv(12) + zip terenkripsi AES-256-GCM.
 * Kunci diturunkan dari password, jadi bisa dibuka di HP lain.
 */
object Backup {
    private val MAGIC = "XGPT1".toByteArray()
    const val MIN_PASSWORD = 8

    class Settings(val apiKey: String, val model: String)

    private fun cipher(mode: Int, password: String, salt: ByteArray, iv: ByteArray): Cipher {
        val spec = PBEKeySpec(password.toCharArray(), salt, 210_000, 256)
        val key = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        return Cipher.getInstance("AES/GCM/NoPadding").apply {
            init(mode, SecretKeySpec(key, "AES"), GCMParameterSpec(128, iv))
        }
    }

    fun create(dataDir: File, settings: Settings, password: String): ByteArray {
        require(password.length >= MIN_PASSWORD) { "Password minimal $MIN_PASSWORD karakter" }
        val plain = ByteArrayOutputStream()
        ZipOutputStream(plain).use { zip ->
            fun add(name: String, bytes: ByteArray) {
                zip.putNextEntry(ZipEntry(name))
                zip.write(bytes)
                zip.closeEntry()
            }
            add("apikey", settings.apiKey.toByteArray())
            add("model", settings.model.toByteArray())
            dataDir.walkTopDown()
                .onEnter { it != File(dataDir, "tmp") }
                .filter { it.isFile && !it.name.endsWith(".sock") }
                .forEach { add("data/" + it.relativeTo(dataDir).invariantSeparatorsPath, it.readBytes()) }
        }
        val random = SecureRandom()
        val salt = ByteArray(16).also(random::nextBytes)
        val iv = ByteArray(12).also(random::nextBytes)
        return MAGIC + salt + iv + cipher(Cipher.ENCRYPT_MODE, password, salt, iv).doFinal(plain.toByteArray())
    }

    /** Data lama hanya diganti bila file dan password benar. */
    fun restore(file: ByteArray, dataDir: File, password: String): Settings {
        require(file.size > 33 && file.copyOfRange(0, 5).contentEquals(MAGIC)) { "Bukan file cadangan Brankly" }
        val plain = try {
            cipher(Cipher.DECRYPT_MODE, password, file.copyOfRange(5, 21), file.copyOfRange(21, 33))
                .doFinal(file, 33, file.size - 33)
        } catch (e: java.security.GeneralSecurityException) {
            throw IllegalArgumentException("Password salah atau file rusak")
        }
        val staging = File(dataDir.parentFile, "restore-tmp")
        staging.deleteRecursively()
        staging.mkdirs()
        val root = staging.canonicalPath + File.separator
        var apiKey = ""
        var model = ""
        ZipInputStream(ByteArrayInputStream(plain)).use { zip ->
            while (true) {
                val entry = zip.nextEntry ?: break
                when {
                    entry.name == "apikey" -> apiKey = String(zip.readBytes())
                    entry.name == "model" -> model = String(zip.readBytes())
                    entry.name.startsWith("data/") -> {
                        val out = File(staging, entry.name.removePrefix("data/"))
                        require(out.canonicalPath.startsWith(root)) { "File cadangan tidak aman" }
                        out.parentFile?.mkdirs()
                        out.writeBytes(zip.readBytes())
                    }
                }
            }
        }
        dataDir.deleteRecursively()
        check(staging.renameTo(dataDir)) { "Gagal memulihkan data" }
        return Settings(apiKey, model)
    }
}
