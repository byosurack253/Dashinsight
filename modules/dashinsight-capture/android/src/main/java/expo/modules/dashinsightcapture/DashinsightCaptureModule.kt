package expo.modules.dashinsightcapture

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.media.projection.MediaProjectionManager
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.tasks.await

class DashinsightCaptureModule : Module() {
  private var startPromise: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("DashinsightCapture")

    Function("isSupported") {
      true
    }

    Function("isCapturing") {
      ScreenCaptureService.running
    }

    AsyncFunction("startShare") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("E_NO_ACTIVITY", "DashInsight needs an active screen to start capture.", null)
        return@AsyncFunction
      }
      if (Build.VERSION.SDK_INT >= 33) {
        ActivityCompat.requestPermissions(activity, arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), NOTIFICATION_REQUEST)
      }
      startPromise = promise
      val manager = activity.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
      activity.startActivityForResult(manager.createScreenCaptureIntent(), CAPTURE_REQUEST)
    }

    AsyncFunction("stopShare") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      val intent = Intent(context, ScreenCaptureService::class.java).apply {
        action = ScreenCaptureService.ACTION_STOP
      }
      context.startService(intent)
      ScreenCaptureService.running = false
      true
    }

    AsyncFunction("captureFrame") { promise: Promise ->
      if (!ScreenCaptureService.running) {
        promise.reject("E_NOT_CAPTURING", "Start screen share before capturing a frame.", null)
        return@AsyncFunction
      }
      val path = ScreenCaptureService.instance?.captureLatestFrame() ?: ScreenCaptureService.latestFramePath
      if (path.isNullOrBlank()) {
        promise.reject("E_NO_FRAME", "No screen frame is available yet. Wait a moment and try again.", null)
        return@AsyncFunction
      }
      val ocrText = recognize(path)
      promise.resolve(
        mapOf(
          "uri" to "file://$path",
          "ocrText" to ocrText,
        ),
      )
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != CAPTURE_REQUEST) return@OnActivityResult
      val promise = startPromise
      startPromise = null
      if (payload.resultCode != Activity.RESULT_OK || payload.data == null) {
        promise?.reject("E_DENIED", "Screen share was cancelled. DashInsight only captures after you start it.", null)
        return@OnActivityResult
      }
      val context = appContext.reactContext
      if (context == null) {
        promise?.reject("E_NO_CONTEXT", "DashInsight could not start the capture service.", null)
        return@OnActivityResult
      }
      ScreenCaptureService.pendingResultCode = payload.resultCode
      ScreenCaptureService.pendingData = payload.data
      val intent = Intent(context, ScreenCaptureService::class.java).apply {
        action = ScreenCaptureService.ACTION_START
      }
      ContextCompat.startForegroundService(context, intent)
      promise?.resolve(true)
    }
  }

  private fun recognize(path: String): String {
    return try {
      val bitmap = BitmapFactory.decodeFile(path) ?: return ""
      val image = InputImage.fromBitmap(bitmap, 0)
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      val result = runBlocking { recognizer.process(image).await() }
      result.text ?: ""
    } catch (_: Exception) {
      ""
    }
  }

  companion object {
    private const val CAPTURE_REQUEST = 7124
    private const val NOTIFICATION_REQUEST = 7125
  }
}
