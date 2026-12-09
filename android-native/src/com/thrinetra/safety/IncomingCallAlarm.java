package com.thrinetra.safety;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

/** Owns the ringing state and CallStyle notification for one incoming call. */
public final class IncomingCallAlarm {
    public static final String CHANNEL_ID = "nearby_calls_v1";
    public static final int NOTIFICATION_ID = 1101;
    public static final String ACTION_ANSWER = "com.thrinetra.safety.CALL_ANSWER";
    public static final String ACTION_DECLINE = "com.thrinetra.safety.CALL_DECLINE";
    public static final String EXTRA_CALL_ID = "call_id";
    public static final String EXTRA_CALLER_NAME = "caller_name";
    private static final String PREFS = "thrinetra_incoming_calls";
    private static final String PENDING_CALL = "pending_call_json";

    private static IncomingCallAlarm instance;
    private MediaPlayer player;
    private Vibrator vibrator;
    private String currentCallId;
    private final Handler handler = new Handler(Looper.getMainLooper());

    private IncomingCallAlarm() {}

    public static synchronized IncomingCallAlarm get() {
        if (instance == null) instance = new IncomingCallAlarm();
        return instance;
    }

    public static synchronized void start(Context context, String callId, String callerName, String payloadJson) {
        if (callId == null || callId.isEmpty()) return;
        savePendingCall(context, payloadJson);
        Intent service = new Intent(context, IncomingCallService.class)
                .setAction(IncomingCallService.ACTION_START)
                .putExtra(EXTRA_CALL_ID, callId)
                .putExtra(EXTRA_CALLER_NAME, callerName == null || callerName.trim().isEmpty() ? "Nearby member" : callerName.trim())
                .putExtra(IncomingCallService.EXTRA_PAYLOAD, payloadJson);
        try {
            context.startForegroundService(service);
        } catch (RuntimeException error) {
            // Some OEMs refuse a background foreground-service start. Keep the
            // best-effort ringtone/notification path instead of dropping it.
            startRinging(context, callId, callerName, payloadJson);
        }
    }

    static synchronized void startRinging(Context context, String callId, String callerName, String payloadJson) {
        IncomingCallAlarm alarm = get();
        if (callId == null || callId.isEmpty()) return;
        savePendingCall(context, payloadJson);
        if (callId.equals(alarm.currentCallId)) return;
        alarm.stopRingingInternal();
        alarm.currentCallId = callId;
        alarm.showNotification(context, callId, callerName);
        alarm.startVibration(context);
        alarm.startRingtone(context);
    }

    public static synchronized void cancel(Context context, String callId) {
        IncomingCallAlarm alarm = get();
        if (callId != null && !callId.equals(alarm.currentCallId)) {
            if (callId.equals(getPendingCallId(context))) {
                clearPendingCall(context, callId);
                cancelNotification(context);
            }
            return;
        }
        context.stopService(new Intent(context, IncomingCallService.class));
        alarm.stopRingingInternal();
        alarm.currentCallId = null;
        clearPendingCall(context, callId);
        cancelNotification(context);
    }

    public static synchronized void dismiss(Context context, String callId, boolean clearPending) {
        IncomingCallAlarm alarm = get();
        if (callId != null && !callId.equals(alarm.currentCallId)) {
            if (clearPending) clearPendingCall(context, callId);
            return;
        }
        context.stopService(new Intent(context, IncomingCallService.class));
        alarm.stopRingingInternal();
        alarm.currentCallId = null;
        if (clearPending) clearPendingCall(context, callId);
        cancelNotification(context);
    }

    public static synchronized void stopRinging(Context context) {
        context.stopService(new Intent(context, IncomingCallService.class));
        get().stopRingingInternal();
        get().currentCallId = null;
        clearPendingCall(context, null);
        cancelNotification(context);
    }

    public static String peekPendingCall(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(PENDING_CALL, null);
    }

    public static String consumePendingCall(Context context) {
        SharedPreferences preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String value = preferences.getString(PENDING_CALL, null);
        preferences.edit().remove(PENDING_CALL).apply();
        return value;
    }

    public static String getPendingCallId(Context context) {
        String raw = peekPendingCall(context);
        if (raw == null) return null;
        try {
            org.json.JSONObject json = new org.json.JSONObject(raw);
            return json.optString("callId", null);
        } catch (Exception ignored) {
            return null;
        }
    }

    public static void clearPendingCall(Context context, String callId) {
        if (callId == null) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(PENDING_CALL).apply();
            return;
        }
        if (callId.equals(getPendingCallId(context))) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(PENDING_CALL).apply();
        }
    }

    private static void savePendingCall(Context context, String payloadJson) {
        if (payloadJson == null) return;
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PENDING_CALL, payloadJson).apply();
    }

    private void showNotification(Context context, String callId, String callerName) {
        createChannel(context);
        try {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.notify(NOTIFICATION_ID, buildNotification(context, callId, callerName));
        } catch (SecurityException ignored) {
            // The full-screen activity can still be opened by the FCM service where permitted.
        }
    }

    static Notification buildNotification(Context context, String callId, String callerName) {
        createChannel(context);
        String safeName = callerName == null || callerName.trim().isEmpty() ? "Nearby member" : callerName.trim();
        Intent open = new Intent(context, IncomingCallActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra(EXTRA_CALL_ID, callId)
                .putExtra(EXTRA_CALLER_NAME, safeName);
        PendingIntent fullScreen = PendingIntent.getActivity(context, callId.hashCode(), open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent answer = PendingIntent.getActivity(context, callId.hashCode() + 1,
                new Intent(context, IncomingCallActivity.class)
                        .setAction(ACTION_ANSWER)
                        .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                        .putExtra(EXTRA_CALL_ID, callId)
                        .putExtra(EXTRA_CALLER_NAME, safeName),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent decline = PendingIntent.getBroadcast(context, callId.hashCode() + 2,
                new Intent(context, CallActionReceiver.class)
                        .setAction(ACTION_DECLINE)
                        .putExtra(EXTRA_CALL_ID, callId),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder builder = new Notification.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(safeName)
                .setContentText("Nearby verified colleague · incoming call")
                .setContentIntent(fullScreen)
                .setFullScreenIntent(fullScreen, true)
                .setCategory(Notification.CATEGORY_CALL)
                .setPriority(Notification.PRIORITY_MAX)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setAutoCancel(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            android.app.Person person = new android.app.Person.Builder()
                    .setName(safeName)
                    .setImportant(true)
                    .setIcon(android.graphics.drawable.Icon.createWithBitmap(createAvatar(context, safeName)))
                    .build();
            builder.setStyle(Notification.CallStyle.forIncomingCall(person, decline, answer));
        } else {
            builder.addAction(new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(context, android.R.drawable.ic_menu_call), "Answer", answer).build());
            builder.addAction(new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(context, android.R.drawable.ic_menu_close_clear_cancel), "Reject", decline).build());
        }
        return builder.build();
    }

    private static void createChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Nearby calls", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Incoming nearby shift calls. THRINETRA controls the ringtone and vibration while a call is ringing.");
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.setShowBadge(true);
        manager.createNotificationChannel(channel);
    }

    private void startVibration(Context context) {
        Vibrator candidate = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        if (candidate == null || !candidate.hasVibrator()) return;
        android.media.AudioManager audio = (android.media.AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (audio != null && audio.getRingerMode() == android.media.AudioManager.RINGER_MODE_SILENT) return;
        vibrator = candidate;
        long[] pattern = {0, 700, 450, 700, 450, 1100};
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
        } else {
            vibrator.vibrate(pattern, 0);
        }
    }

    private void startRingtone(Context context) {
        android.media.AudioManager audio = (android.media.AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (audio != null && audio.getRingerMode() == android.media.AudioManager.RINGER_MODE_SILENT) return;
        Uri ringtone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (ringtone == null) return;
        try {
            player = MediaPlayer.create(context, ringtone);
            if (player == null) return;
            player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            player.setWakeMode(context, PowerManager.PARTIAL_WAKE_LOCK);
            player.setLooping(true);
            player.setOnErrorListener((mediaPlayer, what, extra) -> {
                releasePlayer(mediaPlayer);
                return true;
            });
            player.start();
        } catch (RuntimeException ignored) {
            releasePlayer(player);
            player = null;
        }
    }

    void stopRingingInternal() {
        currentCallId = null;
        releasePlayer(player);
        player = null;
        if (vibrator != null) {
            try { vibrator.cancel(); } catch (RuntimeException ignored) {}
            vibrator = null;
        }
        handler.removeCallbacksAndMessages(null);
    }

    private static void releasePlayer(MediaPlayer mediaPlayer) {
        if (mediaPlayer == null) return;
        try { mediaPlayer.stop(); } catch (RuntimeException ignored) {}
        try { mediaPlayer.release(); } catch (RuntimeException ignored) {}
    }

    private static void cancelNotification(Context context) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.cancel(NOTIFICATION_ID);
    }

    private static Bitmap createAvatar(Context context, String name) {
        int size = Math.round(128 * context.getResources().getDisplayMetrics().density);
        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        int color = Color.rgb(31, 78, 121);
        canvas.drawColor(color);
        String[] parts = name.trim().split("\\s+");
        String initials = "";
        for (String part : parts) {
            if (!part.isEmpty()) initials += part.charAt(0);
            if (initials.length() == 2) break;
        }
        initials = initials.toUpperCase();
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(Color.WHITE);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        paint.setTextSize(size * 0.42f);
        float baseline = size * 0.68f;
        canvas.drawText(initials, size / 2f, baseline, paint);
        return bitmap;
    }
}
