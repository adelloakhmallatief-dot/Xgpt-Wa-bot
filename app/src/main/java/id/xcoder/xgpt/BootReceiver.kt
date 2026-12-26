package id.xcoder.xgpt

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.io.File

/** Menyalakan bot setelah HP restart, hanya bila pengguna mengaktifkannya. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val wanted = intent.action == Intent.ACTION_BOOT_COMPLETED ||
            intent.action == Intent.ACTION_MY_PACKAGE_REPLACED
        if (wanted && File(context.filesDir, "autostart").exists()) {
            context.startForegroundService(Intent(context, EngineService::class.java))
        }
    }
}
