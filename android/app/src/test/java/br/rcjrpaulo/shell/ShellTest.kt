package br.rcjrpaulo.shell

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.view.WindowManager
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowToast

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ShellTest {
    private val activity: MainActivity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
    private val files = AppFiles(activity.assets)

    @Test
    fun `opens the packaged page`() {
        assertEquals("https://appassets.androidplatform.net/", shadowOf(activity.web).lastLoadedUrl)
        val page = files.respond(Uri.parse(AppFiles.START))
        assertEquals("text/html", page.mimeType)
        assertTrue(page.data.bufferedReader().readText().contains("\"platform\":\"android\""))
    }

    @Test
    fun `asks for no permission, not even internet`() {
        val info = activity.packageManager.getPackageInfo(activity.packageName, PackageManager.GET_PERMISSIONS)
        assertNull(info.requestedPermissions)
    }

    @Test
    fun `anything outside the package is not found`() {
        for (url in listOf("https://example.com/", "http://${AppFiles.HOST}/", "${AppFiles.START}nada.js", "${AppFiles.START}../x")) {
            assertEquals(url, 404, files.respond(Uri.parse(url)).statusCode)
        }
    }

    @Test
    fun `modules and images have the type the browser requires`() {
        assertEquals("text/javascript", AppFiles.mimeType("js/ui/main.js"))
        assertEquals("image/svg+xml", AppFiles.mimeType("images/logo.svg"))
        assertEquals("application/octet-stream", AppFiles.mimeType("x"))
    }

    @Test
    fun `a file name never leaves the folder`() {
        assertEquals("orçamento 1.pdf", FileBridge.safeName("orçamento 1.pdf"))
        assertEquals("_.._etc_passwd", FileBridge.safeName("../../etc/passwd"))
        assertEquals("arquivo", FileBridge.safeName(""))
    }

    @Test
    fun `invalid content is reported to the person`() {
        FileBridge(activity).saveFile("a.txt", "text/plain", "QUJDR")
        assertEquals("Não foi possível salvar o arquivo.", ShadowToast.getTextOfLatestToast())
    }

    @Test
    fun `the screen stays on only while the page asks`() {
        val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        for (on in listOf(true, false)) {
            FileBridge(activity).keepScreenOn(on)
            assertEquals(on, activity.window.attributes.flags and flag != 0)
        }
    }

    @Test
    fun `only known kinds of link open outside`() {
        assertTrue(FileBridge.openOutside(activity, Uri.parse("https://wa.me/?text=oi")))
        assertEquals(Intent.ACTION_VIEW, shadowOf(activity).nextStartedActivity.action)
        assertFalse(FileBridge.openOutside(activity, Uri.parse("file:///data/x")))
        assertFalse(FileBridge.openOutside(activity, Uri.parse("intent://x")))
    }

    @Test
    fun `chosen photos go back to the page`() {
        val chosen = mutableListOf<List<Uri>?>()
        val pick = { data: Intent?, result: Int ->
            activity.web.webChromeClient!!.onShowFileChooser(activity.web, { chosen += it?.toList() }, Params)
            shadowOf(activity).receiveResult(shadowOf(activity).nextStartedActivityForResult.intent, result, data)
        }
        val (a, b) = listOf(Uri.parse("content://a"), Uri.parse("content://b"))
        pick(Intent().setData(a), Activity.RESULT_OK)
        pick(Intent().apply { clipData = ClipData.newRawUri("", a).apply { addItem(ClipData.Item(b)) } }, Activity.RESULT_OK)
        pick(null, Activity.RESULT_CANCELED)
        assertEquals(listOf(listOf(a), listOf(a, b), null), chosen)
    }

    @Test
    fun `a photo taken with the camera goes to the page and a cancelled one leaves no trace`() {
        val answers = mutableListOf<List<Uri>?>()
        for (result in listOf(Activity.RESULT_OK, Activity.RESULT_CANCELED)) {
            activity.web.webChromeClient!!.onShowFileChooser(activity.web, { answers += it?.toList() }, Params)
            val chooser = shadowOf(activity).nextStartedActivityForResult.intent
            assertTrue(chooser.hasExtra(Intent.EXTRA_INITIAL_INTENTS))
            shadowOf(activity).receiveResult(chooser, result, null)
        }
        assertEquals("media", answers[0]!!.single().authority)
        assertNull(answers[1])
        assertEquals(1, shadowOf(activity.contentResolver).deleteStatements.size)
    }

    private object Params : android.webkit.WebChromeClient.FileChooserParams() {
        override fun getMode() = MODE_OPEN_MULTIPLE
        override fun getAcceptTypes() = arrayOf("image/*")
        override fun isCaptureEnabled() = false
        override fun getTitle() = null
        override fun getFilenameHint() = null
        override fun createIntent() = Intent()
    }
}
