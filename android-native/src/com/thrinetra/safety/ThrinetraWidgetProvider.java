package com.thrinetra.safety;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/** THRINETRA home-screen banner: status + one-tap SOS + open controls. */
public class ThrinetraWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_WIDGET_SOS = "com.thrinetra.safety.WIDGET_SOS";

    @Override public void onReceive(Context context, Intent intent) {
        if (ACTION_WIDGET_SOS.equals(intent != null ? intent.getAction() : null)) {
            Intent alarm = new Intent(context, SosAlarmActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            SosAlarmActivity.pendingSource = "widget";
            context.startActivity(alarm);
            NotificationHelper.showSos(context);
            return;
        }
        super.onReceive(context, intent);
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.thrinetra_widget);
        boolean active = context.getSharedPreferences("thrinetra_safety", Context.MODE_PRIVATE)
                .getBoolean("protection_active", false);
        views.setTextViewText(R.id.widget_status, context.getString(active ? R.string.widget_status : R.string.widget_inactive));

        Intent open = new Intent(context, SafetyActivity.class);
        PendingIntent openPending = PendingIntent.getActivity(context, 31, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_open, openPending);

        Intent sos = new Intent(context, ThrinetraWidgetProvider.class).setAction(ACTION_WIDGET_SOS);
        PendingIntent sosPending = PendingIntent.getBroadcast(context, 32, sos,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_sos, sosPending);
        manager.updateAppWidget(ids, views);
    }

    public static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, ThrinetraWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        if (ids != null && ids.length > 0) {
            new ThrinetraWidgetProvider().onUpdate(context, manager, ids);
        }
    }
}
