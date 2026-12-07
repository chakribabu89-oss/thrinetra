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
    private static final String QUEUE = "pending_sos";

    private BackendQueue() {}

    public static synchronized void enqueue(Context context, String payload) {
        JSONArray queue = read(context);
        queue.put(payload);
        save(context, queue);
    }

    public static synchronized void flush(Context context) {
        SafetyPreferences preferences = new SafetyPreferences(context);
        String token = preferences.getToken();
        if (token.isEmpty()) return;
        JSONArray queue = read(context);
        int sent = 0;
        while (sent < 10 && queue.length() > 0) {
            String payload = queue.optString(0, "");
            if (payload.isEmpty()) { queue.remove(0); save(context, queue); continue; }
            if (!post(preferences.getApiBaseUrl() + "/sos", token, payload)) break;
            queue.remove(0);
            save(context, queue);
            sent++;
        }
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

    private static JSONArray read(Context context) {
        SharedPreferences preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String stored = preferences.getString(QUEUE, "[]");
        try { return new JSONArray(stored); }
        catch (Exception ignored) { return new JSONArray(); }
    }

    private static void save(Context context, JSONArray queue) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(QUEUE, queue.toString()).apply();
    }
}
