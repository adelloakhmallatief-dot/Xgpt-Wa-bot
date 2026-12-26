package id.xcoder.xgpt

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * API key dienkripsi dengan kunci di Android Keystore. Disimpan sebagai file (bukan
 * SharedPreferences) karena dibaca juga oleh proses :engine.
 */
class SecretStore(context: Context) {
    private val secretFile = File(context.filesDir, "apikey.bin")
    private val modelFile = File(context.filesDir, "model.txt")

    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build())
        return gen.generateKey()
    }

    fun saveApiKey(value: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
        secretFile.writeBytes(cipher.iv + cipher.doFinal(value.toByteArray())) // IV 12 byte di depan
    }

    fun apiKey(): String {
        if (!secretFile.exists()) return ""
        val bytes = secretFile.readBytes()
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, 12))
        return String(cipher.doFinal(bytes, 12, bytes.size - 12))
    }

    fun hasApiKey() = secretFile.exists()
    fun model() = if (modelFile.exists()) modelFile.readText() else DEFAULT_MODEL
    fun saveModel(value: String) = modelFile.writeText(value.ifBlank { DEFAULT_MODEL })

    private companion object {
        const val ALIAS = "xgpt_api_key"
        const val DEFAULT_MODEL = "openrouter/free"
    }
}
