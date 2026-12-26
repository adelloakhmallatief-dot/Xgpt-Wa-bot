package id.xcoder.xgpt

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.LocalSocket
import android.net.LocalSocketAddress
import android.net.Uri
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
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private companion object {
        const val EXPORT = 10
        const val IMPORT = 11
    }

    private val ui = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private lateinit var status: TextView
    private lateinit var stats: TextView
    private lateinit var logs: TextView
    private lateinit var accounts: LinearLayout
    private var shownAccounts = ""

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
        text("WhatsApp > Perangkat tertaut > Tautkan perangkat > Tautkan dengan nomor telepon. " +
            "Jangan bagikan kode ini. Bisa sampai 5 nomor: minta kode satu per satu.", 13f)
        text("Nomor tertaut", 17f)
        accounts = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(accounts)

        text("Cadangan data", 17f)
        text("Berisi nomor tertaut, pengaturan, streak, dan API key. Bot dihentikan dulu.", 13f)
        button("EKSPOR DATA") {
            startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/octet-stream")
                .putExtra(Intent.EXTRA_TITLE, "xgpt-cadangan.xgpt"), EXPORT)
        }
        button("IMPOR DATA") {
            startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*"), IMPORT)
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

    @Deprecated("Cukup untuk Activity tanpa AndroidX")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        val uri = data?.data
        if (resultCode != RESULT_OK || uri == null) return
        val export = requestCode == EXPORT
        val password = EditText(this).apply {
            hint = "Password, minimal ${Backup.MIN_PASSWORD} karakter"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        AlertDialog.Builder(this)
            .setTitle(if (export) "Kunci file cadangan" else "Impor akan mengganti data sekarang")
            .setMessage(if (export) "Ingat password ini. Tanpa password, file tidak bisa dibuka."
                else "Masukkan password file cadangan.")
            .setView(password)
            .setPositiveButton(if (export) "Ekspor" else "Impor") { _, _ ->
                transfer(uri, export, password.text.toString())
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun transfer(uri: Uri, export: Boolean, password: String) {
        // Mesin dimatikan dulu supaya data tidak berubah selagi disalin.
        startService(Intent(this, EngineService::class.java).setAction(EngineService.ACTION_STOP))
        Toast.makeText(this, "Memproses...", Toast.LENGTH_SHORT).show()
        val app = applicationContext
        io.execute {
            val result = runCatching {
                Thread.sleep(1500)
                val dataDir = File(app.filesDir, "data").apply { mkdirs() }
                val secrets = SecretStore(app)
                if (export) {
                    val bytes = Backup.create(dataDir, Backup.Settings(secrets.apiKey(), secrets.model()), password)
                    app.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(bytes) }
                    "Cadangan tersimpan"
                } else {
                    val bytes = app.contentResolver.openInputStream(uri)!!.use { it.readBytes() }
                    val settings = Backup.restore(bytes, dataDir, password)
                    if (settings.apiKey.isNotEmpty()) secrets.saveApiKey(settings.apiKey)
                    secrets.saveModel(settings.model)
                    "Data dipulihkan, tekan START"
                }
            }
            ui.post {
                Toast.makeText(app, result.getOrElse { "Gagal: ${it.message}" }, Toast.LENGTH_LONG).show()
                if (!export && result.isSuccess) recreate()
            }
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
            showAccounts(null)
            return
        }
        status.text = r.optString("state")
        showAccounts(r.optJSONArray("accounts"))
        stats.text = "Pesan diterima: ${r.optInt("received")}\n" +
            "Command dijalankan: ${r.optInt("commands")}\n" +
            "Grup dipantau: ${r.optInt("groups")}"
        val lines = r.optJSONArray("logs") ?: return
        logs.text = (0 until lines.length()).joinToString("\n") { lines.getString(it) }
    }

    /** Hanya digambar ulang bila berubah, supaya kode pairing tetap bisa disalin. */
    private fun showAccounts(list: JSONArray?) {
        val snapshot = list?.toString().orEmpty()
        if (snapshot == shownAccounts) return
        shownAccounts = snapshot
        accounts.removeAllViews()
        for (i in 0 until (list?.length() ?: 0)) {
            val item = list!!.getJSONObject(i)
            val phone = item.getString("phone")
            val code = item.optString("pairingCode")
            accounts.addView(TextView(this).apply {
                text = "+$phone\n${item.optString("whatsapp")}"
                textSize = 15f
                setPadding(0, 24, 0, 4)
            })
            if (code.isNotEmpty()) accounts.addView(TextView(this).apply {
                text = code
                textSize = 28f
                setTextIsSelectable(true)
            })
            accounts.addView(Button(this).apply {
                text = "HAPUS +$phone"
                setOnClickListener {
                    AlertDialog.Builder(this@MainActivity)
                        .setMessage("Hapus session +$phone? Kamu harus pairing ulang.")
                        .setPositiveButton("Hapus") { _, _ -> send("logout", phone) }
                        .setNegativeButton("Batal", null)
                        .show()
                }
            })
        }
    }
}
