package com.thrinetra.safety;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Reschedules a conservative queued-alert retry. Doze/OEM policy can still delay it. */
public class SosScheduleReceiver extends BroadcastReceiver {
    public static final String ACTION_SCHEDULE = "com.thrinetra.safety.SCHEDULE_RETRY";

    @Override public void onReceive(Context context, Intent intent) {
        if (intent != null && SosRetryReceiver.ACTION_RETRY.equals(intent.getAction())) {
            new SosRetryReceiver().onReceive(context, intent);
        }
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager == null) return;
        Intent retry = new Intent(context, SosRetryReceiver.class).setAction(SosRetryReceiver.ACTION_RETRY);
        PendingIntent pending = PendingIntent.getBroadcast(context, 41, retry,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try {
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 15 * 60 * 1000L, pending);
        } catch (SecurityException ignored) {}
    }
}
