package id.xcoder.xgpt

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Typeface
import android.net.LocalSocket
import android.net.LocalSocketAddress
import android.os.Build
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.min

/** Menerima tugas dari mesin Node.js: stiker, gambar, dan konfigurasi AI. */
class MediaBridge(private val context: Context) {
    fun run() {
        val path = File(context.filesDir, "media.sock").path
        while (true) {
            runCatching {
                LocalSocket().use { socket ->
                    socket.connect(LocalSocketAddress(path, LocalSocketAddress.Namespace.FILESYSTEM))
                    val output = socket.outputStream
                    socket.inputStream.bufferedReader().forEachLine { line ->
                        output.write((handle(JSONObject(line)).toString() + "\n").toByteArray())
                        output.flush()
                    }
                }
            }
            Thread.sleep(1000)
        }
    }

    private fun handle(job: JSONObject): JSONObject {
        val reply = JSONObject().put("id", job.getInt("id"))
        return try {
            when (job.getString("op")) {
                "config" -> {
                    val secrets = SecretStore(context)
                    reply.put("apiKey", secrets.apiKey()).put("model", secrets.model())
                }
                "brat" -> writeSticker(brat(job.getString("text")), job.getString("output"))
                "sticker" -> writeSticker(fit(load(job.getString("input"))), job.getString("output"))
                "toimg" -> File(job.getString("output")).outputStream().use {
                    load(job.getString("input")).compress(Bitmap.CompressFormat.PNG, 100, it)
                }
                "streak" -> File(job.getString("output")).outputStream().use {
                    streak(job.getInt("count")).compress(Bitmap.CompressFormat.PNG, 100, it)
                }
                else -> error("op tidak dikenal")
            }
            reply.put("ok", true)
        } catch (e: Throwable) {
            reply.put("ok", false).put("error", e.message ?: "gagal")
        }
    }

    private fun load(path: String): Bitmap {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, bounds)
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > 2048) sample *= 2
        return BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample })
            ?: error("Gambar tidak bisa dibaca")
    }

    private fun square(color: Int): Pair<Bitmap, Canvas> {
        val bitmap = Bitmap.createBitmap(512, 512, Bitmap.Config.ARGB_8888)
        return bitmap to Canvas(bitmap).apply { drawColor(color) }
    }

    private fun fit(source: Bitmap): Bitmap {
        val (result, canvas) = square(Color.TRANSPARENT)
        val scale = min(512f / source.width, 512f / source.height)
        val w = (source.width * scale).toInt()
        val h = (source.height * scale).toInt()
        val left = (512 - w) / 2
        val top = (512 - h) / 2
        canvas.drawBitmap(source, null, Rect(left, top, left + w, top + h), Paint(Paint.FILTER_BITMAP_FLAG))
        return result
    }

    /** Teks hitam di latar putih, agak buram; ukuran huruf menyesuaikan. */
    private fun brat(text: String): Bitmap {
        val (result, canvas) = square(Color.WHITE)
        val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            typeface = Typeface.create("sans-serif-condensed", Typeface.NORMAL)
            maskFilter = BlurMaskFilter(1.5f, BlurMaskFilter.Blur.NORMAL)
        }
        var size = 160f
        var layout: StaticLayout
        do {
            paint.textSize = size
            layout = StaticLayout.Builder.obtain(text, 0, text.length, paint, 460)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL).build()
            size -= 4f
        } while (size > 20f && (layout.height > 460 ||
                text.split(Regex("\\s+")).any { paint.measureText(it) > 460f }))
        canvas.translate(26f, (512 - min(layout.height, 460)) / 2f)
        layout.draw(canvas)
        return result
    }

    private fun streak(count: Int): Bitmap {
        val (result, canvas) = square(Color.rgb(24, 18, 32))
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textAlign = Paint.Align.CENTER
            color = Color.WHITE
            typeface = Typeface.DEFAULT_BOLD
        }
        paint.textSize = 170f
        canvas.drawText("🔥", 256f, 210f, paint)
        paint.textSize = 150f
        canvas.drawText(count.toString(), 256f, 370f, paint)
        paint.textSize = 48f
        canvas.drawText("HARI STREAK", 256f, 440f, paint)
        return result
    }

    @Suppress("DEPRECATION")
    private fun writeSticker(bitmap: Bitmap, path: String) {
        val format = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY
        else Bitmap.CompressFormat.WEBP
        var quality = 90
        val out = ByteArrayOutputStream()
        do {
            out.reset()
            bitmap.compress(format, quality, out)
            quality -= 10
        } while (out.size() > 100_000 && quality >= 30)
        File(path).writeBytes(out.toByteArray())
    }
}
