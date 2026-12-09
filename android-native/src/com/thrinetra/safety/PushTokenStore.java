package com.thrinetra.safety;

import android.content.Context;
import android.util.Log;

import com.google.android.gms.tasks.Task;
import com.google.firebase.messaging.FirebaseMessaging;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Registers this installed app with the member's FCM device-token list. */
public final class PushTokenStore {
    private static final String TAG = "ThrinetraPush";
    private static final ExecutorService NETWORK = Executors.newSingleThreadExecutor();

    private PushTokenStore() {}

    public static void syncToken(Context context) {
        SafetyPreferences preferences = new SafetyPreferences(context);
        final String authToken = preferences.getToken();
        final String userId = preferences.getUserId();
        if (authToken.isEmpty() || userId.isEmpty()) {
            preferences.setPushTokenStatus(false, "Sign in to register call and admin alerts");
            return;
        }
        try {
            Task<String> task = FirebaseMessaging.getInstance().getToken();
            task.addOnCompleteListener(result -> {
                if (result.isSuccessful() && result.getResult() != null) {
                    register(context, authToken, userId, result.getResult());
                } else {
                    preferences.setPushTokenStatus(false, "Firebase did not return a device token");
                }
            });
        } catch (Throwable ignored) {
            // Firebase may be unavailable on a device without Google Play services.
        }
    }

    /** Network work must never run on Firebase's main-thread callback. */
    public static void register(Context context, String authToken, String userId, String pushToken) {
        if (authToken == null || userId == null || pushToken == null
                || authToken.isEmpty() || userId.isEmpty() || pushToken.isEmpty()) return;
        final Context appContext = context.getApplicationContext();
        NETWORK.execute(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("token", pushToken);
                body.put("platform", "ANDROID");
                request(appContext, authToken, "POST", "/devices/push-token", body.toString());
                new SafetyPreferences(appContext).setPushTokenStatus(true, "Registered for call and admin alerts");
            } catch (Exception error) {
                String message = error instanceof java.io.IOException && error.getMessage() != null
                        ? error.getMessage() : "Could not reach the push server";
                new SafetyPreferences(appContext).setPushTokenStatus(false, message + " · retries on app open");
                Log.w(TAG, "Could not register push token; it will retry on next app open", error);
            }
        });
    }

    public static void unregisterCurrent(Context context) {
        final String authToken = new SafetyPreferences(context).getToken();
        if (authToken.isEmpty()) return;
        try {
            Task<String> task = FirebaseMessaging.getInstance().getToken();
            task.addOnCompleteListener(result -> {
                if (result.isSuccessful() && result.getResult() != null) {
                    unregisterWithToken(context, authToken, result.getResult());
                }
            });
        } catch (Throwable ignored) {
            // Firebase may be unavailable on a device without Google Play services.
        }
    }

    public static void unregister(Context context, String pushToken) {
        SafetyPreferences preferences = new SafetyPreferences(context);
        unregisterWithToken(context, preferences.getToken(), pushToken);
    }

    private static void unregisterWithToken(Context context, String authToken, String pushToken) {
        if (authToken == null || authToken.isEmpty() || pushToken == null || pushToken.isEmpty()) return;
        final Context appContext = context.getApplicationContext();
        NETWORK.execute(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("token", pushToken);
                body.put("platform", "ANDROID");
                request(appContext, authToken, "DELETE", "/devices/push-token", body.toString());
                new SafetyPreferences(appContext).setPushTokenStatus(false, "Signed out · push alerts stopped");
            } catch (Exception error) {
                new SafetyPreferences(appContext).setPushTokenStatus(false, "Could not confirm sign-out with the push server");
                Log.w(TAG, "Could not unregister push token", error);
            }
        });
    }

    public static void declineCall(Context context, String callId) {
        SafetyPreferences preferences = new SafetyPreferences(context);
        String authToken = preferences.getToken();
        if (authToken.isEmpty() || callId == null || callId.isEmpty()) return;
        final Context appContext = context.getApplicationContext();
        NETWORK.execute(() -> {
            try {
                request(appContext, authToken, "POST", "/calls/" + URLEncoder.encode(callId, "UTF-8") + "/decline", "{}");
            } catch (Exception ignored) {
                // The server's 45-second ring timeout still records the missed call.
            }
        });
    }

    private static void request(Context context, String authToken, String method, String path, String body) throws Exception {
        SafetyPreferences preferences = new SafetyPreferences(context);
        URL url = new URL(preferences.getApiBaseUrl() + path);
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        try {
            connection.setRequestMethod(method);
            connection.setConnectTimeout(12_000);
            connection.setReadTimeout(12_000);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("Authorization", "Bearer " + authToken);
            if ("POST".equals(method) || "DELETE".equals(method)) {
                connection.setDoOutput(true);
                try (OutputStream output = connection.getOutputStream()) {
                    output.write(body.getBytes(StandardCharsets.UTF_8));
                }
            }
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                throw new java.io.IOException("Push-token request failed with HTTP " + status);
            }
        } finally {
            connection.disconnect();
        }
    }
}
