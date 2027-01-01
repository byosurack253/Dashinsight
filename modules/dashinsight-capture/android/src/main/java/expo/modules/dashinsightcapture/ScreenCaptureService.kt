package expo.modules.dashinsightcapture

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.IBinder
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import java.io.File
import java.io.FileOutputStream

class ScreenCaptureService : Service() {
  private var mediaProjection: MediaProjection? = null
  private var virtualDisplay: VirtualDisplay? = null
  private var imageReader: ImageReader? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        stopCapture()
        stopSelf()
        return START_NOT_STICKY
      }
      else -> startCapture()
    }
    return START_STICKY
  }

  override fun onDestroy() {
    stopCapture()
    instance = null
    super.onDestroy()
  }

  private fun startCapture() {
    createChannel()
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }

    val data = pendingData ?: run {
      stopSelf()
      return
    }
    val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
    mediaProjection = manager.getMediaProjection(pendingResultCode, data)
    mediaProjection?.registerCallback(object : MediaProjection.Callback() {
      override fun onStop() {
        stopCapture()
        stopSelf()
      }
    }, null)

    val metrics = DisplayMetrics()
    val windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
    @Suppress("DEPRECATION")
    windowManager.defaultDisplay.getRealMetrics(metrics)
    val width = metrics.widthPixels.coerceAtLeast(1)
    val height = metrics.heightPixels.coerceAtLeast(1)
    val density = metrics.densityDpi

    imageReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 3)
    virtualDisplay = mediaProjection?.createVirtualDisplay(
      "DashInsightCapture",
      width,
      height,
      density,
      DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
      imageReader?.surface,
      null,
      null,
    )
    running = true
  }

  fun captureLatestFrame(): String? {
    val reader = imageReader ?: return latestFramePath
    val image = reader.acquireLatestImage() ?: return latestFramePath
    return try {
      val file = File(cacheDir, "dashinsight-live-frame.jpg")
      saveImage(image, file)
      latestFramePath = file.absolutePath
      latestFramePath
    } finally {
      image.close()
    }
  }

  private fun saveImage(image: Image, file: File) {
    val plane = image.planes[0]
    val buffer = plane.buffer
    val pixelStride = plane.pixelStride
    val rowStride = plane.rowStride
    val rowPadding = rowStride - pixelStride * image.width
    val bitmap = Bitmap.createBitmap(
      image.width + rowPadding / pixelStride,
      image.height,
      Bitmap.Config.ARGB_8888,
    )
    bitmap.copyPixelsFromBuffer(buffer)
    val cropped = Bitmap.createBitmap(bitmap, 0, 0, image.width, image.height)
    FileOutputStream(file).use { out ->
      cropped.compress(Bitmap.CompressFormat.JPEG, 80, out)
    }
    bitmap.recycle()
    cropped.recycle()
  }

  private fun stopCapture() {
    running = false
    virtualDisplay?.release()
    virtualDisplay = null
    imageReader?.close()
    imageReader = null
    mediaProjection?.stop()
    mediaProjection = null
    stopForeground(STOP_FOREGROUND_REMOVE)
  }

  private fun createChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = getSystemService(NotificationManager::class.java)
    val channel = NotificationChannel(
      CHANNEL_ID,
      "DashInsight screen capture",
      NotificationManager.IMPORTANCE_DEFAULT,
    )
    channel.description = "Shown while DashInsight is reading the screen you chose to share."
    manager.createNotificationChannel(channel)
  }

  private fun buildNotification(): Notification {
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle("DashInsight is reading your screen")
      .setContentText("Capture stays visible. Stop sharing from DashInsight when you are done.")
      .setSmallIcon(android.R.drawable.ic_menu_camera)
      .setOngoing(true)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .build()
  }

  companion object {
    const val ACTION_START = "expo.modules.dashinsightcapture.START"
    const val ACTION_STOP = "expo.modules.dashinsightcapture.STOP"
    private const val CHANNEL_ID = "dashinsight-capture"
    private const val NOTIFICATION_ID = 2419

    @Volatile var running: Boolean = false
    @Volatile var latestFramePath: String? = null
    @Volatile var pendingResultCode: Int = 0
    @Volatile var pendingData: Intent? = null
    @Volatile var instance: ScreenCaptureService? = null
  }

  override fun onCreate() {
    super.onCreate()
    instance = this
  }
}
