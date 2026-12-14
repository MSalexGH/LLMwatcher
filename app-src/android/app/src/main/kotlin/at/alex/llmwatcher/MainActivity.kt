package at.alex.llmwatcher

import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine

class MainActivity : FlutterActivity() {
    private var appUpdates: AppUpdates? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        appUpdates?.close()
        appUpdates = AppUpdates(this, flutterEngine.dartExecutor.binaryMessenger)
    }

    override fun onDestroy() {
        appUpdates?.close()
        appUpdates = null
        super.onDestroy()
    }
}
