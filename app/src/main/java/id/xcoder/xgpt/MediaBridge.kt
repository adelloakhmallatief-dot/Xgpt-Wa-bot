package id.xcoder.xgpt

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Typeface
import android.media.MediaMetadataRetriever
import android.net.LocalSocket
import android.net.LocalSocketAddress
import android.os.Build
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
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
                "qbrat" -> {
                    val words = job.getString("text").split(Regex("\\s+"))
                    val full = words.joinToString(" ")
                    writeFrames(List(words.size) { brat(words.take(it + 1).joinToString(" "), full) },
                        job.getString("output"))
                }
                "video" -> writeFrames(videoFrames(job.getString("input")), job.getString("output"))
                "dadu" -> writeSticker(die(job.getInt("count")), job.getString("output"))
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
    private fun brat(text: String, sizing: String = text): Bitmap {
        val (result, canvas) = square(Color.WHITE)
        val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            typeface = Typeface.create("sans-serif-condensed", Typeface.NORMAL)
        }
        var size = 160f
        var layout: StaticLayout
        // Ukuran huruf dihitung dari kalimat penuh agar tidak berubah tiap frame.
        do {
            paint.textSize = size
            layout = StaticLayout.Builder.obtain(sizing, 0, sizing.length, paint, 460)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL).build()
            size -= 4f
        } while (size > 20f && (layout.height > 460 ||
                sizing.split(Regex("\\s+")).any { paint.measureText(it) > 460f }))
        canvas.translate(26f, (512 - min(layout.height, 460)) / 2f)
        StaticLayout.Builder.obtain(text, 0, text.length, paint, 460)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL).build().draw(canvas)
        // Buram lewat perkecil lalu perbesar; BlurMaskFilter membuat emoji jadi siluet hitam.
        val small = Bitmap.createScaledBitmap(result, 320, 320, true)
        return Bitmap.createScaledBitmap(small, 512, 512, true)
    }

    /** Maksimal 24 frame dari 6 detik pertama. */
    private fun videoFrames(path: String): List<Bitmap> {
        val video = MediaMetadataRetriever()
        try {
            video.setDataSource(path)
            val length = video.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong() ?: 0L
            val count = (min(length, 6000L) / 250).toInt().coerceIn(1, 24)
            return (0 until count).mapNotNull { i ->
                video.getFrameAtTime(i * 250_000L, MediaMetadataRetriever.OPTION_CLOSEST)?.let { fit(it) }
            }.ifEmpty { error("Video tidak bisa dibaca") }
        } finally {
            video.release()
        }
    }

    @Suppress("DEPRECATION")
    private fun writeFrames(frames: List<Bitmap>, path: String) {
        val format = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY
        else Bitmap.CompressFormat.WEBP
        DataOutputStream(File(path).outputStream().buffered()).use { file ->
            for (frame in frames) {
                val out = ByteArrayOutputStream()
                frame.compress(format, 45, out)
                file.writeInt(Integer.reverseBytes(out.size())) // little-endian
                out.writeTo(file)
            }
        }
    }

    private fun die(value: Int): Bitmap {
        val (result, canvas) = square(Color.TRANSPARENT)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
        canvas.drawRoundRect(56f, 56f, 456f, 456f, 72f, 72f, paint)
        paint.color = Color.rgb(20, 22, 30)
        val spots = mapOf(1 to "4", 2 to "26", 3 to "246", 4 to "0268", 5 to "02468", 6 to "023568")
        for (c in spots.getValue(value)) {
            val cell = c - '0'
            canvas.drawCircle(146f + 110f * (cell % 3), 146f + 110f * (cell / 3), 40f, paint)
        }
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
