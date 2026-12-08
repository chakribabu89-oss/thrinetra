package com.thrinetra.safety;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Durable, idempotent backend receipt queue. It never re-sends SMS. */
public final class BackendQueue {
    private static final String PREFS = "thrinetra_sos_queue";
    private static final String QUEUE_PREFIX = "pending_sos_";
    private static final String LEGACY_QUEUE = "pending_sos";

    private BackendQueue() {}

    public static synchronized void enqueue(Context context, String payload) {
        SafetyPreferences preferences = new SafetyPreferences(context);
        String userId = preferences.getUserId();
        // Without a member identity, sending this receipt could attribute one
        // person's emergency to another account after a device hand-off.
        if (userId.isEmpty()) return;
        removeLegacyQueue(context);
        JSONArray queue = read(context, queueKey(userId));
        queue.put(payload);
        save(context, queueKey(userId), queue);
    }

    public static synchronized void flush(Context context) {
        SafetyPreferences preferences = new SafetyPreferences(context);
        String token = preferences.getToken();
        String userId = preferences.getUserId();
        if (token.isEmpty() || userId.isEmpty()) return;
        removeLegacyQueue(context);
        String key = queueKey(userId);
        JSONArray queue = read(context, key);
        int sent = 0;
        while (sent < 10 && queue.length() > 0) {
            String payload = queue.optString(0, "");
            if (payload.isEmpty()) { queue.remove(0); save(context, key, queue); continue; }
            if (!post(preferences.getApiBaseUrl() + "/sos", token, payload)) break;
            queue.remove(0);
            save(context, key, queue);
            sent++;
        }
    }

    public static synchronized void clearForUser(Context context, String userId) {
        if (userId == null || userId.isEmpty()) return;
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().remove(queueKey(userId)).apply();
    }

    public static synchronized void clearCurrentUser(Context context) {
        clearForUser(context, new SafetyPreferences(context).getUserId());
        removeLegacyQueue(context);
    }

    private static String queueKey(String userId) {
        return QUEUE_PREFIX + userId;
    }

    private static void removeLegacyQueue(Context context) {
        // 0.2.3 stored an unscoped queue. Its owner cannot be established safely,
        // so discard it rather than posting it under a different member's token.
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().remove(LEGACY_QUEUE).apply();
    }

    private static boolean post(String endpoint, String token, String payload) {
        HttpURLConnection connection = null;
        try {
            URL url = new URL(endpoint);
            connection = (HttpURLConnection) url.openConnection();
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(12_000);
            connection.setReadTimeout(12_000);
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("Authorization", "Bearer " + token);
            try (OutputStream output = connection.getOutputStream()) {
                output.write(payload.getBytes(StandardCharsets.UTF_8));
            }
            int code = connection.getResponseCode();
            return code >= 200 && code < 300;
        } catch (Exception ignored) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static JSONArray read(Context context, String key) {
        SharedPreferences preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String stored = preferences.getString(key, "[]");
        try { return new JSONArray(stored); }
        catch (Exception ignored) { return new JSONArray(); }
    }

    private static void save(Context context, String key, JSONArray queue) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().putString(key, queue.toString()).apply();
    }
}
