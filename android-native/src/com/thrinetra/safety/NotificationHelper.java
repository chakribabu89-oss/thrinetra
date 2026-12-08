package com.thrinetra.safety;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

public final class NotificationHelper {
    public static final String LISTENING_CHANNEL = "safety_listener";
    public static final String SOS_CHANNEL = "emergency_sos";
    public static final int LISTENING_NOTIFICATION_ID = 1001;
    public static final int SOS_NOTIFICATION_ID = 1002;

    private NotificationHelper() {}

    public static void createChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        NotificationChannel listening = new NotificationChannel(
                LISTENING_CHANNEL, context.getString(R.string.listening_channel), NotificationManager.IMPORTANCE_LOW);
        listening.setDescription(context.getString(R.string.listening_text));
        listening.setShowBadge(false);
        listening.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(listening);

        NotificationChannel emergency = new NotificationChannel(
                SOS_CHANNEL, context.getString(R.string.sos_channel), NotificationManager.IMPORTANCE_HIGH);
        emergency.setDescription(context.getString(R.string.sos_text));
        emergency.enableVibration(true);
        emergency.setVibrationPattern(new long[]{0, 700, 400, 700, 400, 900});
        emergency.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        emergency.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(emergency);
    }

    public static Notification listeningNotification(Context context, String status, String command) {
        createChannels(context);
        Intent open = new Intent(context, SafetyActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(context, 10, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String safeCommand = command == null || command.trim().isEmpty() ? "Help Help Help" : command.trim();
        return new Notification.Builder(context, LISTENING_CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(context.getString(R.string.listening_title))
                .setContentText(status)
                .setSubText("Command: " + safeCommand)
                .setContentIntent(pending)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(Notification.CATEGORY_SERVICE)
                .setPriority(Notification.PRIORITY_LOW)
                .build();
    }

    public static void showSos(Context context) {
        createChannels(context);
        Intent open = new Intent(context, SosAlarmActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent fullScreen = PendingIntent.getActivity(context, 20, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(context, SOS_CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(context.getString(R.string.sos_title))
                .setContentText(context.getString(R.string.sos_text))
                .setContentIntent(fullScreen)
                .setFullScreenIntent(fullScreen, true)
                .setOngoing(true)
                .setCategory(Notification.CATEGORY_ALARM)
                .setPriority(Notification.PRIORITY_MAX)
                .build();
        try {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.notify(SOS_NOTIFICATION_ID, notification);
        } catch (SecurityException ignored) {
            // Android 14 restricts full-screen intents; dispatch does not depend on the activity.
        }
    }
}
