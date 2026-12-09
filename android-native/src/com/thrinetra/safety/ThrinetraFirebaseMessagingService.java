package com.thrinetra.safety;

import android.content.Context;
import android.content.Intent;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import org.json.JSONObject;

/** Receives high-priority FCM data messages for nearby calls. */
public class ThrinetraFirebaseMessagingService extends FirebaseMessagingService {
    @Override public void onNewToken(String token) {
        super.onNewToken(token);
        PushTokenStore.register(this, new SafetyPreferences(this).getToken(), new SafetyPreferences(this).getUserId(), token);
    }

    @Override public void onMessageReceived(RemoteMessage message) {
        super.onMessageReceived(message);
        java.util.Map<String, String> data = message.getData();
        if (data == null) return;
        String type = data.get("type");
        if ("admin_broadcast".equals(type)) {
            String title = message.getNotification() != null ? message.getNotification().getTitle() : data.get("title");
            String body = message.getNotification() != null ? message.getNotification().getBody() : data.get("body");
            UpdateNotification.show(this, title, body);
            return;
        }
        if ("nearby_call_cancelled".equals(type)) {
            IncomingCallAlarm.cancel(this, data.get("callId"));
            return;
        }
        if (!"nearby_call".equals(type)) return;
        String callId = data.get("callId");
        if (callId == null || callId.isEmpty()) return;
        String callerId = data.get("callerId");
        String callerName = data.get("callerName");
        if (callerName == null || callerName.trim().isEmpty()) callerName = "Nearby member";
        try {
            JSONObject caller = new JSONObject().put("id", callerId == null ? "" : callerId).put("username", callerName);
            JSONObject payload = new JSONObject()
                    .put("callId", callId)
                    .put("caller", caller);
            // The offer is intentionally absent: FCM data messages have a 4 KB
            // limit and a WebRTC SDP can exceed it. The authenticated client
            // fetches the offer after opening/answering this call screen.
            IncomingCallAlarm.start(this, callId, callerName, payload.toString());
        } catch (Exception ignored) {
            IncomingCallAlarm.start(this, callId, callerName, null);
        }
        if (!AppForegroundState.isForeground()) {
            try {
                startActivity(new Intent(this, IncomingCallActivity.class)
                        .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                        .putExtra(IncomingCallActivity.EXTRA_CALL_ID, callId)
                        .putExtra(IncomingCallAlarm.EXTRA_CALLER_NAME, callerName));
            } catch (RuntimeException ignored) {
                // Android may require the notification's full-screen intent instead.
            }
        }
    }
}
