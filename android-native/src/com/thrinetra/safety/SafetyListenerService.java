package com.thrinetra.safety;

import android.app.Notification;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.Vibrator;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Log;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Locale;

/** Foreground voice listener using the system recognition service. No audio is stored by THRINETRA. */
public class SafetyListenerService extends Service {
    private static final String TAG = "ThrinetraListener";
    private static volatile boolean serviceRunning;
    private SpeechRecognizer recognizer;
    private final Handler restartHandler = new Handler(Looper.getMainLooper());
    private boolean running;
    private boolean destroyed;
    private PowerManager.WakeLock wakeLock;

    private final RecognitionListener listener = new RecognitionListener() {
        @Override public void onReadyForSpeech(Bundle params) {}
        @Override public void onBeginningOfSpeech() {}
        @Override public void onRmsChanged(float rmsdB) {}
        @Override public void onBufferReceived(byte[] buffer) {}
        @Override public void onEndOfSpeech() {}
        @Override public void onPartialResults(Bundle partialResults) {
            if (running && matches(partialResults)) triggerSos();
        }
        @Override public void onEvent(int eventType, Bundle params) {}
        @Override public void onResults(Bundle results) {
            if (running && matches(results)) triggerSos();
            scheduleRestart(700);
        }
        @Override public void onError(int error) {
            if (!running || destroyed) return;
            if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                running = false;
                serviceRunning = false;
                new SafetyPreferences(SafetyListenerService.this).setProtectionActive(false);
                stopSelf();
                Toast.makeText(SafetyListenerService.this, "Microphone permission was revoked. Protection stopped.", Toast.LENGTH_LONG).show();
                return;
            }
            long delay;
            switch (error) {
                case SpeechRecognizer.ERROR_AUDIO: delay = 2_000; break;
                case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                case SpeechRecognizer.ERROR_NETWORK: delay = 5_000; break;
                case SpeechRecognizer.ERROR_CLIENT: delay = 30_000; break;
                default: delay = 3_000;
            }
            scheduleRestart(delay);
        }
    };

    @Override public void onCreate() {
        super.onCreate();
        NotificationHelper.createChannels(this);
        PowerManager manager = (PowerManager) getSystemService(POWER_SERVICE);
        if (manager != null) {
            wakeLock = manager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "thrinetra:safety-listener");
            wakeLock.setReferenceCounted(false);
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (destroyed) return START_NOT_STICKY;
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            new SafetyPreferences(this).setProtectionActive(false);
            serviceRunning = false;
            stopSelf();
            Toast.makeText(this, "No Android speech recognition service is available on this device.", Toast.LENGTH_LONG).show();
            return START_NOT_STICKY;
        }
        try {
            Notification notification = NotificationHelper.listeningNotification(this);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NotificationHelper.LISTENING_NOTIFICATION_ID, notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE | ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            } else {
                startForeground(NotificationHelper.LISTENING_NOTIFICATION_ID, notification);
            }
        } catch (RuntimeException e) {
            new SafetyPreferences(this).setProtectionActive(false);
            serviceRunning = false;
            stopSelf();
            return START_NOT_STICKY;
        }
        serviceRunning = true;
        if (wakeLock != null && !wakeLock.isHeld()) wakeLock.acquire();
        if (!running) {
            running = true;
            startListening();
        }
        return START_STICKY;
    }

    public static boolean isRunning() { return serviceRunning; }

    private void startListening() {
        if (destroyed || !running || !SpeechRecognizer.isRecognitionAvailable(this)) return;
        if (recognizer != null) {
            try { recognizer.destroy(); } catch (Exception ignored) {}
        }
        try {
            recognizer = SpeechRecognizer.createSpeechRecognizer(this);
            recognizer.setRecognitionListener(listener);
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag());
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
            recognizer.startListening(intent);
        } catch (RuntimeException e) {
            Log.e(TAG, "Could not start recognition", e);
            scheduleRestart(10_000);
        }
    }

    private void scheduleRestart(long delay) {
        if (destroyed || !running) return;
        restartHandler.removeCallbacks(restartListening);
        restartHandler.postDelayed(restartListening, delay);
    }

    private final Runnable restartListening = () -> {
        if (!destroyed && running) startListening();
    };

    private boolean matches(Bundle results) {
        if (results == null) return false;
        ArrayList<String> values = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (values == null) return false;
        String command = new SafetyPreferences(this).getCommand().toLowerCase(Locale.ROOT)
                .replaceAll("[^\\p{L}\\p{N} ]", "").trim();
        if (command.isEmpty()) return false;
        for (String value : values) {
            String normalized = value.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N} ]", "").trim();
            if (normalized.contains(command)) return true;
        }
        return false;
    }

    private void triggerSos() {
        // Dispatch directly: a blocked background activity launch must not suppress the alert.
        Intent dispatch = new Intent(this, SosDispatchReceiver.class)
                .putExtra(SosDispatchReceiver.EXTRA_SOURCE, "voice");
        sendBroadcast(dispatch);
        SosAlarmActivity.pendingSource = "voice";
        try {
            startActivity(new Intent(this, SosAlarmActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP));
        } catch (RuntimeException ignored) {
            // The high-priority notification remains available as a fallback.
        }
        NotificationHelper.showSos(this);
        Vibrator vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (vibrator != null && vibrator.hasVibrator()) vibrator.vibrate(new long[]{0, 700, 400, 900}, -1);
    }

    @Override public void onDestroy() {
        destroyed = true;
        running = false;
        serviceRunning = false;
        restartHandler.removeCallbacksAndMessages(null);
        if (recognizer != null) {
            try { recognizer.destroy(); } catch (Exception ignored) {}
        }
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
