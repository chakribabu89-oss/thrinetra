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
        } catch (RuntimeException ignored) {
            // Native SOS and the WebView remain usable if Firebase is unavailable.
        }
    }
}
