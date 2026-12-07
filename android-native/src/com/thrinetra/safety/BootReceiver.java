package com.thrinetra.safety;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Best-effort listener restart after boot; Android/OEM policy can still prevent background starts. */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            SafetyPreferences preferences = new SafetyPreferences(context);
            if (preferences.isProtectionActive()
                    && PermissionUtils.missingRuntimePermissions(context).isEmpty()
                    && PermissionUtils.hasBackgroundLocation(context)
                    && PermissionUtils.isIgnoringBatteryOptimizations(context)) {
                try {
                    context.startForegroundService(new Intent(context, SafetyListenerService.class));
                } catch (RuntimeException ignored) {
                    // The user can open the app and enable protection manually.
                }
            }
        }
    }
}
