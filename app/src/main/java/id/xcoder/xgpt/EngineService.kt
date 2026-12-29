package id.xcoder.xgpt

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.Process
import java.io.File
import java.util.zip.ZipInputStream

object NodeBridge {
    init {
        System.loadLibrary("c++_shared")
        System.loadLibrary("node")
        System.loadLibrary("xgptbridge")
    }
    external fun start(args: Array<String>, home: String, tmp: String): Int
}

/** Berjalan di proses :engine. Node hanya bisa start sekali per proses, jadi STOP = matikan proses. */
class EngineService : Service() {
    private var started = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            Process.killProcess(Process.myPid())
            return START_NOT_STICKY
        }
        showNotification()
        if (!started) {
            started = true
            Thread(null, { runNode() }, "node", 8L * 1024 * 1024).start()
            Thread({ MediaBridge(this).run() }, "media").start()
            // Agar bot tetap merespons saat layar mati. Dilepas otomatis saat proses dimatikan (STOP).
            getSystemService(PowerManager::class.java)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "xgpt:engine").acquire()
        }
        return START_STICKY
    }

    private fun runNode() {
        val project = File(filesDir, "nodejs-project")
        project.deleteRecursively() // kode saja; data ada di filesDir/data
        unzipProject(project)
        NodeBridge.start(
            arrayOf("node", File(project, "main.js").path,
                File(filesDir, "data").path, File(filesDir, SOCKET).path),
            filesDir.path, cacheDir.path
        )
        Process.killProcess(Process.myPid())
    }

    private fun unzipProject(target: File) {
        val root = target.canonicalPath + File.separator
        ZipInputStream(assets.open("nodejs-project.zip")).use { zip ->
            while (true) {
                val entry = zip.nextEntry ?: break
                val out = File(target, entry.name)
                require(out.canonicalPath.startsWith(root))
                if (entry.isDirectory) continue
                out.parentFile?.mkdirs()
                out.outputStream().use { zip.copyTo(it) }
            }
        }
    }

    private fun showNotification() {
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL, "Mesin bot", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val notification = Notification.Builder(this, CHANNEL)
            .setContentTitle("Brankly WhatsApp berjalan")
            .setSmallIcon(android.R.drawable.stat_notify_sync_noanim)
            .setContentIntent(open)
            .setOngoing(true)
            .build()
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(1, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(1, notification)
        }
    }

    companion object {
        const val ACTION_STOP = "id.xcoder.xgpt.STOP"
        const val SOCKET = "engine.sock"
        private const val CHANNEL = "engine"
    }
}
