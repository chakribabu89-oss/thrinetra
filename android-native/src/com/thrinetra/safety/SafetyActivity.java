package com.thrinetra.safety;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

public class SafetyActivity extends Activity {
    private static final int PERMISSION_REQUEST = 100;
    private static final int BACKGROUND_LOCATION_REQUEST = 101;
    private SafetyPreferences preferences;
    private EditText commandInput;
    private EditText contactsInput;
    private TextView contactSyncStatus;
    private EditText usernameInput;
    private EditText tokenInput;
    private Switch protectionSwitch;
    private TextView statusTitle;
    private TextView statusSubtitle;
    private TextView pushStatus;
    private boolean updatingSwitch;
    private boolean permissionSetupInProgress;
    private boolean waitingForSettings;
    private boolean fullScreenPromptShown;
    private boolean batteryPromptShown;
    private long enableRequestedAt;
    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final Runnable refreshRunnable = new Runnable() {
        @Override public void run() {
            refreshUi();
            uiHandler.postDelayed(this, 1_000);
        }
    };

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        preferences = new SafetyPreferences(this);
        setContentView(R.layout.activity_main);
        bindViews();
        NotificationHelper.createChannels(this);
        protectionSwitch.setChecked(preferences.isProtectionActive());
        refreshUi();
    }

    private void bindViews() {
        commandInput = findViewById(R.id.command_input);
        contactsInput = findViewById(R.id.contacts_input);
        contactSyncStatus = findViewById(R.id.contact_sync_status);
        usernameInput = findViewById(R.id.username_input);
        tokenInput = findViewById(R.id.token_input);
        protectionSwitch = findViewById(R.id.protection_switch);
        statusTitle = findViewById(R.id.status_title);
        statusSubtitle = findViewById(R.id.status_subtitle);
        pushStatus = findViewById(R.id.push_status);

        commandInput.setText(preferences.getCommand());
        contactsInput.setText(preferences.getContacts());
        usernameInput.setText(preferences.getUsername());
        tokenInput.setHint(preferences.getToken().isEmpty() ? "API access token" : "Token saved — paste to replace");

        protectionSwitch.setOnCheckedChangeListener((buttonView, checked) -> {
            if (updatingSwitch) return;
            if (!saveSettings()) {
                updatingSwitch = true;
                protectionSwitch.setChecked(preferences.isProtectionActive());
                updatingSwitch = false;
                return;
            }
            if (checked) beginProtectionSetup();
            else disableProtection();
        });
        findViewById(R.id.sos_button).setOnClickListener(v -> launchAlarm("manual"));
        findViewById(R.id.test_notification_button).setOnClickListener(v -> {
            if (!PermissionUtils.hasNotificationAccess(this)) {
                Toast.makeText(this, "Allow Notifications with the Protection toggle first.", Toast.LENGTH_LONG).show();
                return;
            }
            UpdateNotification.show(this, "THRINETRA alert test", "Notifications are working on this phone.");
            Toast.makeText(this, "Test notification posted.", Toast.LENGTH_SHORT).show();
        });
        findViewById(R.id.battery_button).setOnClickListener(v -> openBatterySettings());
        findViewById(R.id.app_settings_button).setOnClickListener(v -> openAppSettings());
        findViewById(R.id.widget_button).setOnClickListener(v -> requestPinWidget());
        findViewById(R.id.save_token_button).setOnClickListener(v -> {
            String token = tokenInput.getText().toString().trim();
            if (token.contains(" ") || token.length() < 20) {
                Toast.makeText(this, "Paste a valid access token without spaces.", Toast.LENGTH_LONG).show();
                return;
            }
            preferences.setToken(token);
            tokenInput.setText("");
            tokenInput.setHint("Token saved — paste to replace");
            Toast.makeText(this, "Token saved on this device. Remove it when it expires.", Toast.LENGTH_LONG).show();
        });
        findViewById(R.id.clear_token_button).setOnClickListener(v -> {
            preferences.setToken("");
            tokenInput.setText("");
            tokenInput.setHint("API access token");
            Toast.makeText(this, "Saved token removed.", Toast.LENGTH_SHORT).show();
        });

        findViewById(R.id.call_112).setOnClickListener(v -> dial("112"));
        findViewById(R.id.call_cisf).setOnClickListener(v -> dial("155655"));
        findViewById(R.id.call_dmrc).setOnClickListener(v -> dial("155370"));
        findViewById(R.id.call_women).setOnClickListener(v -> dial("1091"));
        findViewById(R.id.call_metro_police).setOnClickListener(v -> dial("1511"));
    }

    private boolean saveSettings() {
        String command = commandInput.getText().toString().trim();
        if (command.length() < 3) command = "Help Help Help";
        String username = usernameInput.getText().toString().trim();
        if (username.isEmpty()) username = "THRINETRA member";
        String contacts = contactsInput.getText().toString().trim();
        List<String> uniqueContacts = SosManager.uniqueContacts(contacts);
        if (uniqueContacts.size() > 4) {
            Toast.makeText(this, "Add no more than four trusted contacts.", Toast.LENGTH_LONG).show();
            return false;
        }
        preferences.setCommand(command);
        preferences.setContacts(android.text.TextUtils.join(",", uniqueContacts));
        preferences.setUsername(username);
        return true;
    }

    private void beginProtectionSetup() {
        if (!saveSettings()) {
            resetProtectionToggle();
            return;
        }
        permissionSetupInProgress = true;
        waitingForSettings = false;
        fullScreenPromptShown = false;
        batteryPromptShown = false;
        if (!PermissionUtils.hasRequiredRuntimePermissions(this)) {
            showConsentAndRequestPermissions();
        } else {
            maybeRequestBackgroundLocation();
        }
    }

    private void showConsentAndRequestPermissions() {
        new AlertDialog.Builder(this)
                .setTitle("Enable THRINETRA protection?")
                .setMessage("The Protection toggle will request every permission needed for SOS, calls and administrator alerts:\n\n"
                        + "Microphone: offline voice protection and nearby calls.\n\n"
                        + "Location: SOS position, including background location for locked-phone use.\n\n"
                        + "SMS: alerts your trusted contacts without internet.\n\n"
                        + "Notifications: incoming calls, administrator updates and the ongoing protection status.\n\n"
                        + "Continuous recognition uses battery. You can stop listening at any time. Android, force-stop, reboot and manufacturer restrictions can still interrupt protection.")
                .setNegativeButton("Not now", (dialog, which) -> resetProtectionToggle())
                .setPositiveButton("I CONSENT", (dialog, which) -> requestRuntimePermissions())
                .setOnCancelListener(dialog -> resetProtectionToggle())
                .show();
    }

    private void requestRuntimePermissions() {
        List<String> missing = PermissionUtils.missingRuntimePermissionHandles(this);
        if (missing.isEmpty()) {
            maybeRequestBackgroundLocation();
        } else {
            requestPermissions(missing.toArray(new String[0]), PERMISSION_REQUEST);
        }
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == PERMISSION_REQUEST) {
            if (PermissionUtils.hasRequiredRuntimePermissions(this)) {
                maybeRequestBackgroundLocation();
            } else {
                showDeniedDialog(PermissionUtils.missingRuntimePermissions(this));
            }
        } else if (requestCode == BACKGROUND_LOCATION_REQUEST) {
            if (PermissionUtils.hasBackgroundLocation(this)) {
                maybeFinishPermissionSetup();
            } else {
                new AlertDialog.Builder(this)
                        .setTitle("Allow location all the time")
                        .setMessage("Android requires background location separately. Choose Allow all the time in app settings so SOS can include your position while the phone is locked.")
                        .setPositiveButton("App settings", (dialog, which) -> {
                            waitingForSettings = true;
                            openAppSettings();
                        })
                        .setNegativeButton("Cancel", (dialog, which) -> resetProtectionToggle())
                        .setOnCancelListener(dialog -> resetProtectionToggle())
                        .show();
            }
        }
        refreshUi();
    }

    private void showDeniedDialog(List<String> denied) {
        if (denied.isEmpty()) denied.add("Notifications");
        new AlertDialog.Builder(this)
                .setTitle("Finish permission setup")
                .setMessage(TextUtils.join("\n\n", denied)
                        + "\n\nOpen app settings and enable every required permission, then return and switch Protection on again.")
                .setPositiveButton("App settings", (dialog, which) -> {
                    waitingForSettings = true;
                    openAppSettings();
                })
                .setNegativeButton("Close", (dialog, which) -> resetProtectionToggle())
                .setOnCancelListener(dialog -> resetProtectionToggle())
                .show();
    }

    private void requestBackgroundLocation() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || PermissionUtils.hasBackgroundLocation(this)) {
            maybeFinishPermissionSetup();
            return;
        }
        requestPermissions(new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION}, BACKGROUND_LOCATION_REQUEST);
    }

    private void maybeRequestBackgroundLocation() {
        if (PermissionUtils.hasRequiredRuntimePermissions(this)) requestBackgroundLocation();
        else showDeniedDialog(PermissionUtils.missingRuntimePermissions(this));
    }

    private void maybeFinishPermissionSetup() {
        if (!PermissionUtils.hasRequiredRuntimePermissions(this)) {
            showDeniedDialog(PermissionUtils.missingRuntimePermissions(this));
            return;
        }
        if (!PermissionUtils.hasBackgroundLocation(this)) {
            requestBackgroundLocation();
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE
                && !PermissionUtils.canUseFullScreenIntent(this) && !fullScreenPromptShown) {
            fullScreenPromptShown = true;
            new AlertDialog.Builder(this)
                    .setTitle("Allow full-screen call alerts")
                    .setMessage("Allow full-screen notifications so incoming calls can appear over the lock screen. Normal notifications still work if this special access is denied.")
                    .setPositiveButton("Open settings", (dialog, which) -> {
                        waitingForSettings = true;
                        try { startActivity(PermissionUtils.fullScreenIntentSettings(this)); }
                        catch (RuntimeException ignored) { openAppSettings(); }
                    })
                    .setNegativeButton("Continue anyway", (dialog, which) -> enableProtection())
                    .setOnCancelListener(dialog -> resetProtectionToggle())
                    .show();
            return;
        }
        if (!PermissionUtils.isIgnoringBatteryOptimizations(this) && !batteryPromptShown) {
            batteryPromptShown = true;
            new AlertDialog.Builder(this)
                    .setTitle("Keep protection running")
                    .setMessage("Disable battery optimisation so Android does not delay call alerts or stop the listener. Some phones also require Auto-start in their settings.")
                    .setPositiveButton("Battery settings", (dialog, which) -> {
                        waitingForSettings = true;
                        openBatterySettings();
                    })
                    .setNegativeButton("Continue", (dialog, which) -> enableProtection())
                    .setOnCancelListener(dialog -> resetProtectionToggle())
                    .show();
            return;
        }
        enableProtection();
    }

    private void resetProtectionToggle() {
        permissionSetupInProgress = false;
        waitingForSettings = false;
        updatingSwitch = true;
        protectionSwitch.setChecked(false);
        updatingSwitch = false;
        refreshUi();
    }

    private void enableProtection() {
        permissionSetupInProgress = false;
        waitingForSettings = false;
        if (!PermissionUtils.hasRequiredRuntimePermissions(this) || !PermissionUtils.hasBackgroundLocation(this)) {
            showDeniedDialog(PermissionUtils.missingRuntimePermissions(this));
            resetProtectionToggle();
            return;
        }
        try {
            NotificationHelper.createChannels(this);
            UpdateNotification.ensureChannel(this);
            PushTokenStore.syncToken(this);
            enableRequestedAt = SystemClock.elapsedRealtime();
            startForegroundService(new Intent(this, SafetyListenerService.class));
            preferences.setProtectionActive(true);
            protectionSwitch.setChecked(true);
            scheduleRetry();
            ThrinetraWidgetProvider.refresh(this);
            Toast.makeText(this, "Protection on · call and admin alerts enabled", Toast.LENGTH_SHORT).show();
        } catch (RuntimeException e) {
            preferences.setProtectionActive(false);
            protectionSwitch.setChecked(false);
            Toast.makeText(this, "Android could not start the listener. Open app settings and retry.", Toast.LENGTH_LONG).show();
        }
        refreshUi();
    }

    private void disableProtection() {
        enableRequestedAt = 0;
        preferences.setProtectionActive(false);
        stopService(new Intent(this, SafetyListenerService.class));
        ThrinetraWidgetProvider.refresh(this);
        refreshUi();
    }

    private void scheduleRetry() {
        AlarmManager manager = (AlarmManager) getSystemService(ALARM_SERVICE);
        if (manager == null) return;
        Intent intent = new Intent(this, SosScheduleReceiver.class).setAction(SosScheduleReceiver.ACTION_SCHEDULE);
        PendingIntent pending = PendingIntent.getBroadcast(this, 41, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 15 * 60 * 1000L, pending);
    }

    private void refreshUi() {
        boolean active = preferences.isProtectionActive()
                && (SafetyListenerService.isRunning() || SystemClock.elapsedRealtime() - enableRequestedAt < 3_000);
        if (preferences.isProtectionActive() && !active) {
            preferences.setProtectionActive(false);
            updatingSwitch = true;
            protectionSwitch.setChecked(false);
            updatingSwitch = false;
        }
        boolean microphone = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        boolean fineLocation = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean backgroundLocation = PermissionUtils.hasBackgroundLocation(this);
        boolean sms = checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED;
        boolean notifications = PermissionUtils.hasNotificationAccess(this);
        int contactCount = SosManager.uniqueContacts(preferences.getContacts()).size();
        contactSyncStatus.setText(contactCount > 0
                ? contactCount + " trusted contact(s) ready for SOS SMS."
                : "No trusted contacts configured. Add one before relying on SOS.");
        contactSyncStatus.setTextColor(android.graphics.Color.parseColor(contactCount > 0 ? "#79D9A5" : "#FF9AA3"));

        statusTitle.setText(active ? "Protection active" : "Protection paused");
        if (!active) {
            statusSubtitle.setText("Switch Protection on to grant all required permissions");
        } else {
            String state = SafetyListenerService.getEngineState();
            String engine;
            if (SafetyListenerService.STATE_LISTENING.equals(state)) engine = "Offline listener ready";
            else if (SafetyListenerService.STATE_RETRYING.equals(state)) engine = "Microphone busy · retrying";
            else if (SafetyListenerService.STATE_ERROR.equals(state)) engine = "Voice engine stopped";
            else engine = "Preparing offline listener…";
            statusSubtitle.setText(engine + " · Command: " + preferences.getCommand());
        }
        setPermissionStatus(R.id.permission_mic, "Microphone", microphone);
        setPermissionStatus(R.id.permission_location, "Precise location", fineLocation);
        setPermissionStatus(R.id.permission_background, "Location all the time", backgroundLocation);
        setPermissionStatus(R.id.permission_sms, "SMS alerts", sms);
        setPermissionStatus(R.id.permission_notifications, "Notifications", notifications);
        setPermissionStatus(R.id.permission_full_screen, "Full-screen call alerts", PermissionUtils.canUseFullScreenIntent(this));
        boolean pushRegistered = preferences.isPushTokenRegistered();
        String pushDetail = notifications
                ? (pushRegistered ? "Registered with server" : preferences.getPushTokenStatus())
                : "Blocked until Notifications are allowed";
        pushStatus.setText("Push token — " + (pushRegistered ? "REGISTERED" : "NOT REGISTERED") + "\n" + pushDetail);
        pushStatus.setTextColor(android.graphics.Color.parseColor(notifications && pushRegistered ? "#79D9A5" : "#FF9AA3"));
    }

    private void setPermissionStatus(int viewId, String label, boolean granted) {
        TextView view = findViewById(viewId);
        view.setText(label + " — " + (granted ? "GRANTED" : "REQUIRED / MISSING"));
        view.setTextColor(android.graphics.Color.parseColor(granted ? "#79D9A5" : "#FF9AA3"));
    }

    private void launchAlarm(String source) {
        if (!saveSettings()) return;
        SosAlarmActivity.pendingSource = source;
        startActivity(new Intent(this, SosAlarmActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP));
        NotificationHelper.showSos(this);
    }

    private void dial(String number) {
        try { startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + number))); }
        catch (Exception e) { Toast.makeText(this, "Dial " + number + " manually.", Toast.LENGTH_LONG).show(); }
    }

    private void openBatterySettings() {
        try { startActivity(PermissionUtils.batteryOptimizationSettings(this)); }
        catch (Exception e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); }
    }

    private void openAppSettings() {
        try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); }
        catch (Exception e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); }
    }

    private void requestPinWidget() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AppWidgetManager manager = (AppWidgetManager) getSystemService(APPWIDGET_SERVICE);
            if (manager != null && manager.isRequestPinAppWidgetSupported()) {
                ComponentName component = new ComponentName(this, ThrinetraWidgetProvider.class);
                PendingIntent success = PendingIntent.getActivity(this, 50, new Intent(this, SafetyActivity.class),
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                manager.requestPinAppWidget(component, null, success);
                return;
            }
        }
        Toast.makeText(this, "Long-press the home screen, choose Widgets, then THRINETRA.", Toast.LENGTH_LONG).show();
    }

    @Override protected void onPause() {
        uiHandler.removeCallbacks(refreshRunnable);
        if (saveSettings()) ThrinetraWidgetProvider.refresh(this);
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (waitingForSettings && permissionSetupInProgress) {
            waitingForSettings = false;
            if (!PermissionUtils.hasRequiredRuntimePermissions(this) || !PermissionUtils.hasBackgroundLocation(this)) {
                resetProtectionToggle();
                Toast.makeText(this, "Some required permissions are still missing. Switch Protection on to retry.", Toast.LENGTH_LONG).show();
            } else {
                maybeFinishPermissionSetup();
            }
        }
        contactsInput.setText(preferences.getContacts());
        refreshUi();
        uiHandler.removeCallbacks(refreshRunnable);
        uiHandler.post(refreshRunnable);
        ThrinetraWidgetProvider.refresh(this);
    }
}
