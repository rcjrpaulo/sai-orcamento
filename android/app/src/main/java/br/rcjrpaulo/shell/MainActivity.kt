package br.rcjrpaulo.shell

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher

/** The only screen: a WebView with the web app that is inside the package. */
class MainActivity : Activity() {
    lateinit var web: WebView
        private set
    private var fileRequest: ValueCallback<Array<Uri>>? = null
    private var newPhoto: Uri? = null

    @SuppressLint("SetJavaScriptEnabled") // only our own page runs here: no other address is ever loaded
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            addJavascriptInterface(FileBridge(this@MainActivity), "AndroidShell")
            webViewClient = PageClient(AppFiles(assets))
            webChromeClient = FilePicker()
        }
        val frame = FrameLayout(this)
        frame.addView(web, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        keepClearOfSystemBars(frame)
        setContentView(frame)
        registerBack()
        if (state == null || web.restoreState(state) == null) web.loadUrl(AppFiles.START)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    /** Android 15+ draws the app under the status bar and the keyboard; the page needs the free area. */
    private fun keepClearOfSystemBars(frame: View) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
        frame.setOnApplyWindowInsetsListener { view, insets ->
            val types = WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime()
            val area = insets.getInsets(types)
            view.setPadding(area.left, area.top, area.right, area.bottom)
            WindowInsets.CONSUMED
        }
    }

    private fun registerBack() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { goBack() }
    }

    @Deprecated("Android 12 and older")
    override fun onBackPressed() = goBack()

    private fun goBack() {
        if (web.canGoBack()) web.goBack() else finish()
    }

    @Deprecated("The replacement needs the AndroidX library")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != PICK_FILE) return super.onActivityResult(requestCode, resultCode, data)
        fileRequest?.onReceiveValue(pickedFiles(resultCode, data))
        fileRequest = null
    }

    private fun pickedFiles(resultCode: Int, data: Intent?): Array<Uri>? {
        val chosen = when {
            resultCode != RESULT_OK -> null
            data?.clipData != null -> data.clipData!!.let { clip -> Array(clip.itemCount) { clip.getItemAt(it).uri } }
            else -> data?.data?.let { arrayOf(it) }
        }
        val photo = newPhoto
        newPhoto = null
        // The camera answers without data: the photo is in the address we gave it.
        if (chosen == null && photo != null && resultCode == RESULT_OK) return arrayOf(photo)
        photo?.let(::discard)
        return chosen
    }

    private fun discard(photo: Uri) {
        contentResolver.delete(photo, null, null)
    }

    /** The camera as an option next to the gallery. It writes in the gallery, so no permission is needed. */
    private fun cameraIntent(): Intent? {
        val values = ContentValues().apply { put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg") }
        newPhoto = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return null
        return Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, newPhoto)
    }

    private inner class PageClient(private val files: AppFiles) : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = files.respond(request.url)

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (request.url.host == AppFiles.HOST) return false
            FileBridge.openOutside(this@MainActivity, request.url)
            return true
        }
    }

    private inner class FilePicker : WebChromeClient() {
        override fun onShowFileChooser(
            view: WebView,
            callback: ValueCallback<Array<Uri>>,
            params: FileChooserParams,
        ): Boolean {
            fileRequest?.onReceiveValue(null)
            fileRequest = callback
            val types = params.acceptTypes.filter { it.contains('/') }.toTypedArray()
            val pick = Intent(Intent.ACTION_GET_CONTENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                // Backups saved by other apps may come without the JSON type, so the picker shows every file for them.
                type = types.singleOrNull()?.takeUnless { it == "application/json" } ?: "*/*"
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
            }
            val chooser = Intent.createChooser(pick, null)
            if (pick.type.orEmpty().startsWith("image/")) {
                cameraIntent()?.let { chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(it)) }
            }
            startActivityForResult(chooser, PICK_FILE)
            return true
        }
    }

    private companion object {
        const val PICK_FILE = 1
    }
}
