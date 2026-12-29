package id.xcoder.xgpt

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.LocalSocket
import android.net.LocalSocketAddress
import android.net.Uri
import android.widget.Switch
import android.widget.ImageView
import android.view.Gravity
import android.provider.Settings
import android.graphics.drawable.GradientDrawable
import android.graphics.Typeface
import android.graphics.Color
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

    private val green = Color.rgb(3, 169, 252) // biru logo
    private val background = Color.rgb(15, 17, 23)
    private val surface = Color.rgb(24, 27, 36)
    private val dim = Color.rgb(139, 145, 163)
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
    private fun round(color: Int) = GradientDrawable().apply { setColor(color); cornerRadius = dp(14).toFloat() }

    private fun text(parent: LinearLayout, value: String, size: Float, color: Int = Color.WHITE) =
        TextView(this).apply {
            text = value
            textSize = size
            setTextColor(color)
            setPadding(0, dp(4), 0, dp(4))
            parent.addView(this)
        }

    private fun card(parent: LinearLayout, title: String?) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        this.background = round(surface)
        setPadding(dp(16), dp(14), dp(16), dp(14))
        parent.addView(this, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(12) })
        if (title != null) text(this, title, 16f).typeface = Typeface.DEFAULT_BOLD
    }

    private fun row(parent: LinearLayout) = LinearLayout(this).also { parent.addView(it) }

    private fun button(parent: LinearLayout, label: String, primary: Boolean = false, action: () -> Unit) {
        val view = Button(this).apply {
            text = label
            isAllCaps = false
            setTextColor(if (primary) this@MainActivity.background else Color.WHITE)
            this.background = round(if (primary) green else Color.rgb(38, 43, 56))
            setOnClickListener { action() }
        }
        val horizontal = parent.orientation == LinearLayout.HORIZONTAL
        parent.addView(view, LinearLayout.LayoutParams(if (horizontal) 0 else -1, dp(48), if (horizontal) 1f else 0f)
            .apply { setMargins(dp(3), dp(6), dp(3), 0) })
    }

    private fun input(parent: LinearLayout, label: String, type: Int) = EditText(this).apply {
        hint = label
        inputType = type
        setTextColor(Color.WHITE)
        setHintTextColor(dim)
        parent.addView(this)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = background
        window.navigationBarColor = background
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(32))
        }

        val header = row(root).apply { gravity = Gravity.CENTER_VERTICAL }
        header.addView(ImageView(this).apply { setImageResource(R.drawable.ic_logo) }, dp(56), dp(56))
        val titles = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        header.addView(titles)
        text(titles, "Brankly WhatsApp", 22f).typeface = Typeface.DEFAULT_BOLD
        text(titles, "v1.2.0 • bot di HP kamu", 13f, dim)

        val control = card(root, null)
        status = text(control, "OFFLINE", 28f, green).apply { typeface = Typeface.DEFAULT_BOLD }
        val first = row(control)
        button(first, "START", true) { startForegroundService(Intent(this, EngineService::class.java)) }
        button(first, "STOP") {
            startService(Intent(this, EngineService::class.java).setAction(EngineService.ACTION_STOP))
        }
        val second = row(control)
        button(second, "PAUSE") { send("pause") }
        button(second, "RESUME") { send("resume") }
        val autoFile = File(filesDir, "autostart")
        control.addView(Switch(this).apply {
            text = "Nyala otomatis setelah HP restart"
            setTextColor(Color.WHITE)
            setPadding(0, dp(12), 0, 0)
            isChecked = autoFile.exists()
            setOnCheckedChangeListener { _, on -> if (on) autoFile.createNewFile() else autoFile.delete() }
        })
        button(control, "Matikan optimasi baterai") {
            startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
        }

        stats = text(card(root, "Statistik"), "Mesin belum berjalan", 16f)

        val login = card(root, "Nomor WhatsApp")
        val phone = input(login, "Contoh 628123456789", InputType.TYPE_CLASS_PHONE)
        button(login, "Minta kode pairing", true) { send("pair", phone.text.toString()) }
        text(login, "WhatsApp > Perangkat tertaut > Tautkan perangkat > Tautkan dengan nomor telepon. " +
            "Jangan bagikan kode. Maksimal 5 nomor.", 13f, dim)
        accounts = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        login.addView(accounts)

        val secrets = SecretStore(this)
        val ai = card(root, "AI (OpenRouter)")
        val apiKey = input(ai, if (secrets.hasApiKey()) "API key tersimpan (isi untuk ganti)" else "API key",
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        val model = input(ai, "Model AI", InputType.TYPE_CLASS_TEXT).apply { setText(secrets.model()) }
        button(ai, "Simpan") {
            secrets.saveModel(model.text.toString().trim())
            val value = apiKey.text.toString().trim()
            if (value.isNotEmpty()) {
                secrets.saveApiKey(value)
                apiKey.text.clear()
            }
            Toast.makeText(this, "Tersimpan", Toast.LENGTH_SHORT).show()
        }

        val backup = card(root, "Cadangan data")
        text(backup, "File terkunci password, bisa dipakai di Android dan Windows.", 13f, dim)
        val buttons = row(backup)
        button(buttons, "Ekspor") {
            startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/octet-stream")
                .putExtra(Intent.EXTRA_TITLE, "brankly-cadangan.brankly"), EXPORT)
        }
        button(buttons, "Impor") {
            startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*"), IMPORT)
        }

        logs = text(card(root, "Log aktivitas"), "-", 12f, dim).apply { typeface = Typeface.MONOSPACE }

        setContentView(ScrollView(this).apply {
            fitsSystemWindows = true
            setBackgroundColor(this@MainActivity.background)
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
            status.text = "● OFFLINE"
            status.setTextColor(dim)
            stats.text = "Mesin belum berjalan"
            showAccounts(null)
            return
        }
        status.text = "● " + r.optString("state")
        status.setTextColor(if (r.optString("state") == "PAUSED") Color.rgb(255, 193, 7) else Color.rgb(37, 211, 102))
        showAccounts(r.optJSONArray("accounts"))
        stats.text = "💬  ${r.optInt("received")}   pesan diterima\n" +
            "⚡  ${r.optInt("commands")}   command dijalankan\n" +
            "👥  ${r.optInt("groups")}   grup dipantau"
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
                setTextColor(Color.WHITE)
                setPadding(0, 24, 0, 4)
            })
            if (code.isNotEmpty()) accounts.addView(TextView(this).apply {
                text = code
                textSize = 30f
                setTextColor(green)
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
