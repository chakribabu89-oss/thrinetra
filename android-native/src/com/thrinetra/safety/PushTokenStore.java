package com.thrinetra.safety;

import android.content.Context;

import com.google.android.gms.tasks.Task;
import com.google.firebase.messaging.FirebaseMessaging;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/** Registers this installed app with the member's FCM device-token list. */
public final class PushTokenStore {
    private PushTokenStore() {}

    public static void syncToken(Context context) {
        SafetyPreferences preferences = new SafetyPreferences(context);
        final String authToken = preferences.getToken();
        final String userId = preferences.getUserId();
        if (authToken.isEmpty() || userId.isEmpty()) return;
        try {
            Task<String> task = FirebaseMessaging.getInstance().getToken();
            task.addOnCompleteListener(result -> {
                if (result.isSuccessful() && result.getResult() != null) {
                    register(context, authToken, userId, result.getResult());
                }
            });
        } catch (RuntimeException ignored) {
            // Firebase may be unavailable on a device without Google Play services.
        }
    }

    public static void register(Context context, String authToken, String userId, String pushToken) {
        if (authToken == null || userId == null || pushToken == null
                || authToken.isEmpty() || userId.isEmpty() || pushToken.isEmpty()) return;
        try {
            JSONObject body = new JSONObject();
            body.put("token", pushToken);
            body.put("platform", "ANDROID");
            request(context, authToken, "POST", "/devices/push-token", body.toString());
        } catch (Exception ignored) {
            // The next app open or token refresh retries registration.
        }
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
        } catch (RuntimeException ignored) {
            // Firebase may be unavailable on a device without Google Play services.
        }
    }

    public static void unregister(Context context, String pushToken) {
        SafetyPreferences preferences = new SafetyPreferences(context);
        unregisterWithToken(context, preferences.getToken(), pushToken);
    }

    private static void unregisterWithToken(Context context, String authToken, String pushToken) {
        if (authToken == null || authToken.isEmpty() || pushToken == null || pushToken.isEmpty()) return;
        try {
            JSONObject body = new JSONObject();
            body.put("token", pushToken);
            body.put("platform", "ANDROID");
            request(context, authToken, "DELETE", "/devices/push-token", body.toString());
        } catch (Exception ignored) {
            // The server also expires invalid tokens when a push fails.
        }
    }

    public static void declineCall(Context context, String callId) {
        SafetyPreferences preferences = new SafetyPreferences(context);
        String authToken = preferences.getToken();
        if (authToken.isEmpty() || callId == null || callId.isEmpty()) return;
        try {
            request(context, authToken, "POST", "/calls/" + URLEncoder.encode(callId, "UTF-8") + "/decline", "{}");
        } catch (Exception ignored) {
            // The server's 45-second ring timeout still records the missed call.
        }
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
            connection.getResponseCode();
        } finally {
            connection.disconnect();
        }
    }
}
