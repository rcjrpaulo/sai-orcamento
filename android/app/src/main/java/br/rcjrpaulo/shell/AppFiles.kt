package br.rcjrpaulo.shell

import android.content.res.AssetManager
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.IOException

/**
 * Serves the web app from inside the package. The address is only a name: nothing is requested from the internet,
 * which the app cannot access. It uses https because the browser only allows cryptography on secure addresses.
 */
class AppFiles(private val assets: AssetManager) {
    fun respond(url: Uri): WebResourceResponse {
        if (url.scheme != "https" || url.host != HOST) return notFound()
        val path = url.path.orEmpty().trimStart('/').ifEmpty { "index.html" }
        return try {
            WebResourceResponse(mimeType(path), "utf-8", assets.open(path)).apply {
                responseHeaders = mapOf("X-Content-Type-Options" to "nosniff", "Cache-Control" to "no-store")
            }
        } catch (_: IOException) {
            notFound()
        }
    }

    private fun notFound(): WebResourceResponse {
        val empty = ByteArrayInputStream(ByteArray(0))
        return WebResourceResponse("text/plain", "utf-8", STATUS_NOT_FOUND, "Not Found", null, empty)
    }

    companion object {
        // Domain Google reserves for content packaged inside apps.
        const val HOST = "appassets.androidplatform.net"
        const val START = "https://$HOST/"
        private const val STATUS_NOT_FOUND = 404
        private val MIME_TYPES = mapOf(
            "html" to "text/html",
            "css" to "text/css",
            "js" to "text/javascript",
            "json" to "application/json",
            "webmanifest" to "application/manifest+json",
            "svg" to "image/svg+xml",
            "png" to "image/png",
        )

        fun mimeType(path: String) = MIME_TYPES[path.substringAfterLast('.')] ?: "application/octet-stream"
    }
}
