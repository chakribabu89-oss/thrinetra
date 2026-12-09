package com.thrinetra.safety

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject

/**
 * Full THRINETRA client entry point.
 *
 * The responsive web client is served by the same Render origin as the API and
 * Socket.IO, so a WebView keeps every home/inner screen available without
 * duplicating the product in a second UI stack. Native protection and SOS stay
 * available through the floating SOS button and the dedicated SafetyActivity.
 */
class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var nativeSos: Button
    private lateinit var connectionPanel: LinearLayout
    private lateinit var connectionOverlay: View
    private lateinit var connectionTitle: TextView
    private lateinit var connectionDetail: TextView
    private lateinit var retryButton: Button
    private var homePermissionPromptShowing = false
    private var failedMainFrame = false
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null
    private var pendingMediaRequest: PermissionRequest? = null
    private var webMicrophoneStatus = "NOT_REQUESTED"

    private val websiteUrl = "https://thrinetra.onrender.com/login?source=app"
    private val locationRequest = 210
    private val microphoneRequest = 211
    private val notificationRequest = 212
    private val homePermissionRequest = 213
    private val backgroundLocationRequest = 214

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#04101F"))
        }
        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#04101F"))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            visibility = View.VISIBLE
        }
        root.addView(webView)
        root.addView(createConnectionPanel())

        nativeSos = Button(this).apply {
            text = "SOS"
            contentDescription = "Open native SOS and protection settings"
            setTextColor(Color.WHITE)
            textSize = 15f
            isAllCaps = true
            setBackgroundColor(Color.parseColor("#D92D4B"))
            elevation = 10f
            visibility = View.GONE
            setOnClickListener {
                startActivity(Intent(this@MainActivity, SafetyActivity::class.java))
            }
        }
        val buttonSize = (58 * resources.displayMetrics.density).toInt()
        val buttonMargin = (16 * resources.displayMetrics.density).toInt()
        root.addView(
            nativeSos,
            FrameLayout.LayoutParams(buttonSize, buttonSize, Gravity.BOTTOM or Gravity.END).apply {
                setMargins(buttonMargin, buttonMargin, buttonMargin, (88 * resources.displayMetrics.density).toInt())
            }
        )

        setContentView(root)
        configureWebView()

        if (savedInstanceState == null) {
            webView.loadUrl(websiteUrl)
        } else if (webView.restoreState(savedInstanceState) != null) {
            showWebContent()
        } else {
            webView.loadUrl(websiteUrl)
        }
    }

    private fun createConnectionPanel(): View {
        val padding = (28 * resources.displayMetrics.density).toInt()
        connectionPanel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(padding, padding, padding, padding)
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        val scroll = ScrollView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            isFillViewport = true
        }
        scroll.addView(connectionPanel)
        connectionOverlay = scroll
        scroll.visibility = View.GONE
        connectionTitle = TextView(this).apply {
            text = "THRINETRA"
            textSize = 24f
            setTextColor(Color.parseColor("#F1D77D"))
            gravity = Gravity.CENTER
        }
        connectionDetail = TextView(this).apply {
            textSize = 15f
            setTextColor(Color.parseColor("#C7D4E5"))
            gravity = Gravity.CENTER
            setPadding(0, (14 * resources.displayMetrics.density).toInt(), 0, 0)
        }
        retryButton = Button(this).apply {
            text = "RETRY"
            isAllCaps = true
            setTextColor(Color.parseColor("#04101F"))
            setBackgroundColor(Color.parseColor("#F1D77D"))
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = 24 }
            setOnClickListener {
                failedMainFrame = false
                connectionOverlay.visibility = View.GONE
                webView.visibility = View.VISIBLE
                webView.loadUrl(websiteUrl)
            }
        }
        connectionPanel.addView(connectionTitle)
        connectionPanel.addView(connectionDetail)
        connectionPanel.addView(retryButton)
        return scroll
    }

    private fun showConnectionError() {
        retryButton.visibility = View.VISIBLE
        connectionTitle.text = "Couldn't connect"
        connectionDetail.text = "THRINETRA needs an internet connection to load your account. The server may also be starting up.\n\nCheck your connection, then tap RETRY."
        connectionPanel.visibility = View.VISIBLE
        connectionOverlay.visibility = View.VISIBLE
        webView.visibility = View.INVISIBLE
    }

    private fun showWebContent() {
        connectionPanel.visibility = View.GONE
        connectionOverlay.visibility = View.GONE
        webView.visibility = View.VISIBLE
    }

    private fun configureWebView() {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = false
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            cacheMode = WebSettings.LOAD_DEFAULT
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                super.onPageStarted(view, url, favicon)
                failedMainFrame = false
                showWebContent()
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: android.webkit.WebResourceError
            ) {
                super.onReceivedError(view, request, error)
                if (request.isForMainFrame) {
                    failedMainFrame = true
                    showConnectionError()
                }
            }

            override fun onReceivedHttpError(
                view: WebView,
                request: WebResourceRequest,
                errorResponse: android.webkit.WebResourceResponse
            ) {
                super.onReceivedHttpError(view, request, errorResponse)
                if (request.isForMainFrame && errorResponse.statusCode >= 400) {
                    failedMainFrame = true
                    showConnectionError()
                }
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return handleUrl(request.url)
            }

            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                return handleUrl(Uri.parse(url))
            }

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                if (failedMainFrame) {
                    showConnectionError()
                    return
                }
                showWebContent()
                val incomingCallId = intent.getStringExtra(IncomingCallActivity.EXTRA_CALL_ID)
                if (!incomingCallId.isNullOrBlank()) {
                    view.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('thrinetra:native-call', { detail: { callId: ${JSONObject.quote(incomingCallId)} } }));",
                        null
                    )
                }
                view.evaluateJavascript(
                    """
                    (function () {
                      var id = 'thrinetra-native-hide-statusbar';
                      if (!document.getElementById(id)) {
                        var style = document.createElement('style');
                        style.id = id;
                        style.textContent = '.status-bar,.auth-statusbar{display:none!important;height:0!important;padding:0!important;margin:0!important;}';
                        document.head.appendChild(style);
                      }
                    })();
                    """.trimIndent(),
                    null
                )
                if (url.contains("/login?source=app")) {
                    view.evaluateJavascript(
                        """
                        (function () {
                          try {
                            if (localStorage.getItem('thrinetra:member-session')) {
                              window.location.replace('/app/home');
                            }
                          } catch (_) {}
                        })();
                        """.trimIndent(),
                        null
                    )
                }
            }
        }

        webView.addJavascriptInterface(NativeVoiceBridge(), "ThrinetraNative")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                val originHost = request.origin.host?.lowercase()
                val resources = request.resources.joinToString(",")
                webMicrophoneStatus = "REQUESTED origin=$originHost resources=$resources"
                if (originHost !in setOf("thrinetra.onrender.com", "localhost", "127.0.0.1")) {
                    webMicrophoneStatus = "DENIED_ORIGIN origin=$originHost"
                    request.deny()
                    return
                }
                val audioRequested = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                if (!audioRequested) {
                    webMicrophoneStatus = "DENIED_NO_AUDIO resources=$resources"
                    request.deny()
                    return
                }
                val audioOnly = arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    webMicrophoneStatus = "GRANTED_AUDIO origin=$originHost"
                    request.grant(audioOnly)
                    return
                }
                webMicrophoneStatus = "ANDROID_PERMISSION_REQUIRED origin=$originHost"
                pendingMediaRequest = request
                requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), microphoneRequest)
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest) {
                if (pendingMediaRequest === request) {
                    pendingMediaRequest = null
                    webMicrophoneStatus = "CANCELED_BY_PAGE"
                }
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String,
                callback: GeolocationPermissions.Callback
            ) {
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false)
                    return
                }
                pendingGeoOrigin = origin
                pendingGeoCallback = callback
                requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION), locationRequest)
            }
        }
    }

    inner class NativeVoiceBridge {
        @JavascriptInterface
        fun getProtectionActive(): Boolean = SafetyPreferences(this@MainActivity).isProtectionActive()

        @JavascriptInterface
        fun getEngineState(): String = SafetyListenerService.getEngineState()

        @JavascriptInterface
        fun getWebMicrophoneStatus(): String = webMicrophoneStatus

        @JavascriptInterface
        fun ensureCallNotificationPermission(): Boolean {
            if (Build.VERSION.SDK_INT < 33) return true
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return true
            runOnUiThread { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), notificationRequest) }
            return false
        }

        @JavascriptInterface
        fun showIncomingCall(callId: String?, callerName: String?, payloadJson: String?): Boolean {
            if (callId.isNullOrBlank()) return false
            runOnUiThread { IncomingCallAlarm.start(this@MainActivity, callId, callerName ?: "Nearby member", payloadJson) }
            return true
        }

        @JavascriptInterface
        fun clearIncomingCall(callId: String?): Boolean {
            runOnUiThread {
                if (callId.isNullOrBlank()) IncomingCallAlarm.stopRinging(this@MainActivity)
                else IncomingCallAlarm.cancel(this@MainActivity, callId)
            }
            return true
        }

        @JavascriptInterface
        fun peekPendingIncomingCall(): String? = IncomingCallAlarm.peekPendingCall(this@MainActivity)

        @JavascriptInterface
        fun consumePendingIncomingCall(): String? = IncomingCallAlarm.consumePendingCall(this@MainActivity)

        @JavascriptInterface
        fun pauseVoiceForCall(): Boolean {
            if (!SafetyListenerService.isRunning()) return true
            return try {
                startService(
                    Intent(this@MainActivity, SafetyListenerService::class.java)
                        .setAction(SafetyListenerService.ACTION_PAUSE_FOR_CALL)
                )
                true
            } catch (_: RuntimeException) {
                false
            }
        }

        @JavascriptInterface
        fun resumeVoiceAfterCall(): Boolean {
            if (!SafetyPreferences(this@MainActivity).isProtectionActive()) return true
            return try {
                startService(
                    Intent(this@MainActivity, SafetyListenerService::class.java)
                        .setAction(SafetyListenerService.ACTION_RESUME_AFTER_CALL)
                )
                true
            } catch (_: RuntimeException) {
                false
            }
        }

        @JavascriptInterface
        fun getEmergencyCommand(): String = SafetyPreferences(this@MainActivity).getCommand()

        @JavascriptInterface
        fun setEmergencyCommand(command: String?): Boolean {
            val phrase = command?.trim().orEmpty()
            if (phrase.length !in 3..40) return false
            SafetyPreferences(this@MainActivity).setCommand(phrase)
            return true
        }

        @JavascriptInterface
        fun syncMemberSession(token: String?, userId: String?, username: String?) {
            val preferences = SafetyPreferences(this@MainActivity)
            val cleanToken = token?.trim().orEmpty()
            val cleanUserId = userId?.trim().orEmpty()
            val previousUserId = preferences.userId
            preferences.setToken(cleanToken)
            preferences.setUserId(cleanUserId)
            if (!username.isNullOrBlank()) preferences.setUsername(username.trim())
            if (previousUserId != cleanUserId) {
                if (previousUserId.isNotEmpty()) BackendQueue.clearForUser(this@MainActivity, previousUserId)
                preferences.setContacts("")
            }
            if (cleanToken.isNotEmpty()) {
                showNativeSos()
                BackendQueue.flush(this@MainActivity)
                safeSyncPushToken()
            } else {
                hideNativeSos()
            }
        }

        @JavascriptInterface
        fun syncTrustedContacts(contactsJson: String?) {
            try {
                val array = JSONArray(contactsJson ?: "[]")
                val numbers = linkedSetOf<String>()
                for (index in 0 until array.length()) {
                    if (numbers.size >= 4) break
                    val contact = array.getJSONObject(index)
                    val phone = contact.optString("phone").replace(Regex("[^0-9+]"), "").trim()
                    if (phone.length >= 10) numbers.add(phone)
                }
                SafetyPreferences(this@MainActivity).setContacts(numbers.joinToString(","))
            } catch (_: Exception) {
                // Keep the last valid contact list if the web payload is malformed.
            }
        }

        @JavascriptInterface
        fun clearMemberSession() {
            val preferences = SafetyPreferences(this@MainActivity)
            BackendQueue.clearCurrentUser(this@MainActivity)
            safeUnregisterPushToken()
            preferences.setToken("")
            preferences.setUserId("")
            preferences.setContacts("")
            preferences.setUsername("THRINETRA member")
            hideNativeSos()
        }

        @JavascriptInterface
        fun triggerNativeSos(source: String?): Boolean {
            runOnUiThread {
                val triggerSource = if (source == "voice" || source == "widget") source else "manual"
                sendBroadcast(
                    Intent(this@MainActivity, SosDispatchReceiver::class.java)
                        .setAction(SosDispatchReceiver.ACTION_DISPATCH)
                        .putExtra(SosDispatchReceiver.EXTRA_SOURCE, triggerSource)
                    .addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
                )
                SosAlarmActivity.pendingSource = triggerSource
                try {
                    startActivity(
                        Intent(this@MainActivity, SosAlarmActivity::class.java)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    )
                } catch (_: RuntimeException) {
                    // The high-priority notification remains available as a fallback.
                }
                NotificationHelper.showSos(this@MainActivity)
            }
            return true
        }

        @JavascriptInterface
        fun openProtection() {
            runOnUiThread {
                startActivity(Intent(this@MainActivity, SafetyActivity::class.java))
            }
        }

        @JavascriptInterface
        fun onHomeScreenReady() {
            runOnUiThread {
                val preferences = SafetyPreferences(this@MainActivity)
                if (preferences.getToken().isNotEmpty()) {
                    nativeSos.visibility = View.VISIBLE
                    maybeRequestHomePermissions()
                }
            }
        }
    }

    private fun showNativeSos() {
        runOnUiThread { nativeSos.visibility = View.VISIBLE }
    }

    private fun hideNativeSos() {
        runOnUiThread { nativeSos.visibility = View.GONE }
    }

    private fun missingHomePermissions(): List<String> {
        val permissions = mutableListOf(
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.SEND_SMS
        )
        if (Build.VERSION.SDK_INT >= 33) permissions.add(Manifest.permission.POST_NOTIFICATIONS)
        return permissions.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
    }

    private fun maybeRequestHomePermissions() {
        val preferences = SafetyPreferences(this)
        val userId = preferences.getUserId()
        if (userId.isEmpty() || preferences.hasRequestedHomePermissions(userId) || homePermissionPromptShowing) return
        val missing = missingHomePermissions()
        if (missing.isEmpty()) {
            preferences.setHomePermissionsRequested(userId)
            maybeRequestBackgroundLocation()
            return
        }
        homePermissionPromptShowing = true
        AlertDialog.Builder(this)
            .setTitle("Enable safety and call alerts?")
            .setMessage(
                "THRINETRA uses these permissions only for the features you choose:\n\n" +
                    "• Microphone for the offline safety phrase and nearby calls.\n" +
                    "• Location to attach your position to SOS.\n" +
                    "• SMS to alert your trusted contacts without internet.\n" +
                    "• Notifications for calls, administrator updates and the protection status.\n\n" +
                    "You can review or revoke them later in Safety settings."
            )
            .setNegativeButton("Not now", null)
            .setPositiveButton("Continue") { _, _ ->
                preferences.setHomePermissionsRequested(userId)
                val required = missing.filter {
                it == Manifest.permission.RECORD_AUDIO
                    || it == Manifest.permission.ACCESS_FINE_LOCATION
                    || it == Manifest.permission.ACCESS_COARSE_LOCATION
                    || it == Manifest.permission.SEND_SMS
            }.toTypedArray()
            if (required.isNotEmpty()) requestPermissions(required, homePermissionRequest)
            if (Build.VERSION.SDK_INT >= 33 && missing.contains(Manifest.permission.POST_NOTIFICATIONS)) {
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), notificationRequest)
            }
            }
            .setOnDismissListener { homePermissionPromptShowing = false }
            .show()
    }

    private fun maybeRequestBackgroundLocation() {
        if (Build.VERSION.SDK_INT < 29 || PermissionUtils.hasBackgroundLocation(this)) {
            maybeShowAlertReadiness()
            return
        }
        if (homePermissionPromptShowing) return
        homePermissionPromptShowing = true
        AlertDialog.Builder(this)
            .setTitle("Allow location all the time")
            .setMessage("Android asks for background location separately. Choose Allow all the time so SOS can include your location while the phone is locked.")
            .setNegativeButton("Later", null)
            .setPositiveButton("Continue") { _, _ ->
                requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), backgroundLocationRequest)
            }
            .setOnDismissListener { homePermissionPromptShowing = false }
            .show()
    }

    private fun handleHomePermissionResult() {
        val missing = PermissionUtils.missingRuntimePermissions(this)
        if (missing.isNotEmpty() || !PermissionUtils.hasNotificationAccess(this)) {
            AlertDialog.Builder(this)
                .setTitle("Finish permission setup")
                .setMessage("Some safety permissions are still blocked. Open THRINETRA app settings to enable microphone, location, SMS and notifications.")
                .setPositiveButton("App settings") { _, _ -> openSettings(PermissionUtils.appSettings(this)) }
                .setNegativeButton("Later", null)
                .show()
            return
        }
        maybeRequestBackgroundLocation()
    }

    private fun maybeShowAlertReadiness() {
        val items = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= 34 && !PermissionUtils.canUseFullScreenIntent(this)) {
            items.add("Allow full-screen notifications so incoming calls can appear over the lock screen.")
        }
        if (!PermissionUtils.isIgnoringBatteryOptimizations(this)) {
            items.add("Disable battery optimisation so Android does not delay SOS and call alerts.")
        }
        if (items.isEmpty()) return
        AlertDialog.Builder(this)
            .setTitle("Finish alert setup")
            .setMessage(items.joinToString("\n\n") + "\n\nYou can change these later in Safety settings.")
            .setPositiveButton("Open settings") { _, _ -> openSettings(PermissionUtils.appSettings(this)) }
            .setNegativeButton("Later", null)
            .show()
    }

    private fun openSettings(intent: Intent) {
        try { startActivity(intent) } catch (_: RuntimeException) { startActivity(Intent(android.provider.Settings.ACTION_SETTINGS)) }
    }

    private fun handleUrl(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme == "http" || scheme == "https") {
            val host = uri.host
            if (host == "thrinetra.onrender.com" || host == "localhost" || host == "127.0.0.1") {
                return false
            }
        }
        return try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
            true
        } catch (_: Exception) {
            true
        }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == locationRequest) {
            val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
            pendingGeoCallback?.invoke(pendingGeoOrigin, granted, false)
            pendingGeoCallback = null
            pendingGeoOrigin = null
        } else if (requestCode == microphoneRequest) {
            val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
            pendingMediaRequest?.let { request ->
                if (granted) {
                    request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    webMicrophoneStatus = "GRANTED_AFTER_ANDROID_PROMPT"
                } else {
                    request.deny()
                    webMicrophoneStatus = "DENIED_BY_ANDROID_USER"
                }
            }
            pendingMediaRequest = null
        } else if (requestCode == notificationRequest) {
            if (PermissionUtils.missingRuntimePermissions(this).isEmpty() && PermissionUtils.hasNotificationAccess(this)) {
                maybeRequestBackgroundLocation()
            }
        } else if (requestCode == homePermissionRequest) {
            handleHomePermissionResult()
        } else if (requestCode == backgroundLocationRequest) {
            if (!PermissionUtils.hasBackgroundLocation(this)) {
                Toast.makeText(this, "Background location can be enabled later in app settings.", Toast.LENGTH_LONG).show()
            }
            maybeShowAlertReadiness()
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val callId = intent.getStringExtra(IncomingCallActivity.EXTRA_CALL_ID)
        if (!callId.isNullOrBlank()) {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('thrinetra:native-call', { detail: { callId: ${JSONObject.quote(callId)} } }));",
                null
            )
        }
    }

    override fun onResume() {
        super.onResume()
        AppForegroundState.setForeground(true)
        safeSyncPushToken()
    }

    private fun safeSyncPushToken() {
        try {
            PushTokenStore.syncToken(this)
        } catch (_: Throwable) {
            // Push registration must never prevent the safety app from opening.
        }
    }

    private fun safeUnregisterPushToken() {
        try {
            PushTokenStore.unregisterCurrent(this)
        } catch (_: Throwable) {
            // Local sign-out still completes when Firebase is unavailable.
        }
    }

    override fun onPause() {
        AppForegroundState.setForeground(false)
        super.onPause()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        webView.stopLoading()
        webView.destroy()
        super.onDestroy()
    }
}
