package id.xcoder.xgpt

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.LocalSocket
import android.net.LocalSocketAddress
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private val ui = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private lateinit var status: TextView
    private lateinit var stats: TextView
    private lateinit var logs: TextView
    private lateinit var pairing: TextView

    private val poll = object : Runnable {
        override fun run() {
            send("status")
            ui.postDelayed(this, 2000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 40, 40, 40)
        }
        fun text(value: String, size: Float) = TextView(this).apply {
            text = value
            textSize = size
            setPadding(0, 12, 0, 12)
            root.addView(this)
        }
        fun button(label: String, action: () -> Unit) = root.addView(Button(this).apply {
            text = label
            setOnClickListener { action() }
        })

        text("XGPT WhatsApp", 24f)
        status = text("OFFLINE", 20f)
        stats = text("", 15f)
        button("START") { startForegroundService(Intent(this, EngineService::class.java)) }
        button("PAUSE") { send("pause") }
        button("RESUME") { send("resume") }
        button("STOP") {
            startService(Intent(this, EngineService::class.java).setAction(EngineService.ACTION_STOP))
        }

        text("Login WhatsApp", 17f)
        val phone = EditText(this).apply {
            hint = "Nomor WhatsApp, contoh 628123456789"
            inputType = InputType.TYPE_CLASS_PHONE
        }
        root.addView(phone)
        button("MINTA KODE PAIRING") {
            send("pair", phone.text.toString())
        }
        pairing = text("", 28f).apply { setTextIsSelectable(true) }
        text("WhatsApp > Perangkat tertaut > Tautkan perangkat > Tautkan dengan nomor telepon. " +
            "Jangan bagikan kode ini.", 13f)
        button("HAPUS SESSION") {
            AlertDialog.Builder(this)
                .setMessage("Hapus session WhatsApp? Kamu harus pairing ulang.")
                .setPositiveButton("Hapus") { _, _ -> send("logout") }
                .setNegativeButton("Batal", null)
                .show()
        }

        val secrets = SecretStore(this)
        val apiKey = EditText(this).apply {
            hint = if (secrets.hasApiKey()) "API key tersimpan (isi untuk ganti)" else "OpenRouter API key"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        root.addView(apiKey)
        val model = EditText(this).apply {
            hint = "Model AI"
            setText(secrets.model())
            inputType = InputType.TYPE_CLASS_TEXT
        }
        root.addView(model)
        button("SIMPAN PENGATURAN AI") {
            secrets.saveModel(model.text.toString().trim())
            val value = apiKey.text.toString().trim()
            if (value.isNotEmpty()) {
                secrets.saveApiKey(value)
                apiKey.text.clear()
            }
            Toast.makeText(this, "Tersimpan", Toast.LENGTH_SHORT).show()
        }
        text("Log aktivitas", 17f)
        logs = text("-", 12f)

        setContentView(ScrollView(this).apply {
            fitsSystemWindows = true
            addView(root)
        })

        if (Build.VERSION.SDK_INT >= 33) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }
    }

    override fun onResume() {
        super.onResume()
        ui.post(poll)
    }

    override fun onPause() {
        ui.removeCallbacks(poll) // hemat baterai saat dashboard tertutup
        super.onPause()
    }

    override fun onDestroy() {
        io.shutdown()
        super.onDestroy()
    }

    private fun send(cmd: String, phone: String? = null) {
        val path = File(filesDir, EngineService.SOCKET).path
        io.execute {
            val reply = runCatching {
                LocalSocket().use { socket ->
                    socket.connect(LocalSocketAddress(path, LocalSocketAddress.Namespace.FILESYSTEM))
                    socket.soTimeout = 1500
                    socket.outputStream.write((JSONObject().put("cmd", cmd).put("phone", phone).toString() + "\n").toByteArray())
                    JSONObject(socket.inputStream.bufferedReader().readLine())
                }
            }.getOrNull()
            ui.post {
                val error = reply?.optString("error").orEmpty()
                when {
                    error.isNotEmpty() -> Toast.makeText(this, error, Toast.LENGTH_LONG).show()
                    reply == null && cmd != "status" ->
                        Toast.makeText(this, "Tekan START dulu", Toast.LENGTH_SHORT).show()
                    else -> render(reply)
                }
            }
        }
    }

    private fun render(r: JSONObject?) {
        if (r == null) {
            status.text = "OFFLINE"
            stats.text = "Mesin belum berjalan"
            pairing.text = ""
            return
        }
        status.text = r.optString("state")
        pairing.text = r.optString("pairingCode")
        stats.text = "WhatsApp: ${r.optString("whatsapp")}\n" +
            "Pesan diterima: ${r.optInt("received")}\n" +
            "Command dijalankan: ${r.optInt("commands")}\n" +
            "Grup dipantau: ${r.optInt("groups")}"
        val lines = r.optJSONArray("logs") ?: return
        logs.text = (0 until lines.length()).joinToString("\n") { lines.getString(it) }
    }
}
