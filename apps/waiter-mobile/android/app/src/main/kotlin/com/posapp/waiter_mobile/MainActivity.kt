package com.posapp.waiter_mobile

import android.content.pm.PackageManager
import android.os.Build
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            CHANNEL
        ).setMethodCallHandler { call, result ->
            when (call.method) {
                "probeDevice" -> result.success(
                    mapOf(
                        "model" to Build.MODEL,
                        "usbHost" to packageManager.hasSystemFeature(PackageManager.FEATURE_USB_HOST),
                        "nfc" to packageManager.hasSystemFeature(PackageManager.FEATURE_NFC),
                        "mock" to true
                    )
                )

                "sendTestJob" -> result.success(
                    mapOf(
                        "jobId" to "MOCK-${System.currentTimeMillis()}",
                        "status" to "simulated",
                        "mock" to true
                    )
                )

                else -> result.notImplemented()
            }
        }
    }

    private companion object {
        const val CHANNEL = "com.posapp/waiter_device"
    }
}
