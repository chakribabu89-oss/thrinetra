package com.thrinetra.safety;

import android.app.Application;

import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;

/** Initializes Firebase without requiring the Google Services Gradle plugin. */
public class ThrinetraApplication extends Application {
    @Override public void onCreate() {
        super.onCreate();
        try {
            if (FirebaseApp.getApps(this).isEmpty()) {
                FirebaseApp.initializeApp(this, new FirebaseOptions.Builder()
                        .setApplicationId(FirebaseConfig.APPLICATION_ID)
                        .setProjectId(FirebaseConfig.PROJECT_ID)
                        .setApiKey(FirebaseConfig.API_KEY)
                        .setGcmSenderId(FirebaseConfig.GCM_SENDER_ID)
                        .setStorageBucket(FirebaseConfig.STORAGE_BUCKET)
                        .build());
            }
        } catch (Throwable ignored) {
            // Native SOS and the WebView must still start if an OEM or an
            // incomplete Google Play services image cannot load Firebase.
        }
        UpdateNotification.ensureChannel(this);
        NotificationHelper.createChannels(this);
        IncomingCallAlarm.createChannel(this);
        // A process started by FCM or boot can refresh token registration without
        // waiting for the user to open MainActivity again.
        PushTokenStore.syncToken(this);
    }
}
