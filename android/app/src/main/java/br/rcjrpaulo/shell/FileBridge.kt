package br.rcjrpaulo.shell

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.widget.Toast
import java.io.IOException

/**
 * What the page can ask Android for (window.AndroidShell): keep a file in Downloads, open the share sheet and keep the
 * screen on. Only our own page runs in the WebView, so nobody else reaches these functions.
 */
class FileBridge(private val activity: Activity) {
    @JavascriptInterface
    fun saveFile(name: String, type: String, base64: String) {
        val saved = store(name, type, base64) != null
        show(if (saved) "Salvo em Downloads: ${safeName(name)}" else FAILURE)
    }

    @JavascriptInterface
    fun shareFile(name: String, type: String, base64: String, text: String) {
        val uri = store(name, type, base64) ?: return show(FAILURE)
        val send = Intent(Intent.ACTION_SEND).apply {
            this.type = type
            putExtra(Intent.EXTRA_STREAM, uri)
            if (text.isNotEmpty()) putExtra(Intent.EXTRA_TEXT, text)
            clipData = ClipData.newRawUri(name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        activity.runOnUiThread { activity.startActivity(Intent.createChooser(send, null)) }
    }

    /** For screens that are read from a distance, with nobody touching the phone. */
    @JavascriptInterface
    fun keepScreenOn(on: Boolean) = activity.runOnUiThread {
        val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        activity.window.setFlags(if (on) flag else 0, flag)
    }

    /** Writes in the Downloads folder, which needs no permission since Android 10. Returns null when it fails. */
    private fun store(name: String, type: String, base64: String): Uri? {
        val resolver = activity.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, safeName(name))
            put(MediaStore.Downloads.MIME_TYPE, type)
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
        }
        return try {
            val bytes = Base64.decode(base64, Base64.DEFAULT)
            resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)?.also { uri ->
                resolver.openOutputStream(uri)?.use { it.write(bytes) } ?: throw IOException("No output")
            }
        } catch (_: IOException) {
            null
        } catch (_: IllegalArgumentException) {
            null // not base64
        }
    }

    private fun show(message: String) =
        activity.runOnUiThread { Toast.makeText(activity, message, Toast.LENGTH_LONG).show() }

    companion object {
        private const val FAILURE = "Não foi possível salvar o arquivo."
        private const val MAX_NAME = 100

        /** Keeps the name inside the folder: no path, no control characters. */
        fun safeName(name: String) =
            name.replace(Regex("[^\\p{L}\\p{N}._ -]"), "_").trimStart('.').takeLast(MAX_NAME).ifEmpty { "arquivo" }

        /** Opens links (WhatsApp, e-mail, site) in the app that handles them. Anything else is ignored. */
        fun openOutside(activity: Activity, url: Uri): Boolean {
            if (url.scheme !in setOf("https", "mailto", "tel")) return false
            return try {
                activity.startActivity(Intent(Intent.ACTION_VIEW, url))
                true
            } catch (_: ActivityNotFoundException) {
                false
            }
        }
    }
}
