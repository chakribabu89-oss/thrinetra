package com.thrinetra.safety;

import android.app.Notification;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import android.widget.Toast;

import org.json.JSONObject;
import org.vosk.LibVosk;
import org.vosk.LogLevel;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.RecognitionListener;
import org.vosk.android.SpeechService;

import java.io.IOException;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Continuous on-device emergency-phrase listener.
 *
 * Audio is streamed directly from AudioRecord to the bundled Vosk model. It is
 * never written to disk or uploaded, and there is no system recognizer session
 * to restart between phrases. Android/OEM policy can still stop any service.
 */
public class SafetyListenerService extends Service {
    private static final String TAG = "ThrinetraVoice";
    public static final String ACTION_RELOAD_COMMAND = "com.thrinetra.safety.RELOAD_VOICE_COMMAND";
    public static final String ACTION_PAUSE_FOR_CALL = "com.thrinetra.safety.PAUSE_FOR_CALL";
    public static final String ACTION_RESUME_AFTER_CALL = "com.thrinetra.safety.RESUME_AFTER_CALL";
    public static final String STATE_STOPPED = "STOPPED";
    public static final String STATE_STARTING = "STARTING";
    public static final String STATE_LISTENING = "LISTENING";
    public static final String STATE_RETRYING = "RETRYING";
    public static final String STATE_PAUSED = "PAUSED";
    public static final String STATE_ERROR = "ERROR";

    private static final int SAMPLE_RATE = 16000;
    private static final long TRIGGER_COOLDOWN_MS = 30_000L;
    private static final long POST_TRIGGER_PAUSE_MS = 3_000L;

    private static volatile boolean serviceRunning;
    private static volatile boolean pausedForCall;
    private static volatile String engineState = STATE_STOPPED;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService modelExecutor = Executors.newSingleThreadExecutor();
    private SafetyPreferences preferences;
    private SharedPreferences.OnSharedPreferenceChangeListener preferenceListener;

    private Model model;
    private Recognizer recognizer;
    private SpeechService speechService;
    private PowerManager.WakeLock wakeLock;
    private boolean running;
    private boolean destroyed;
    private String loadedCommand = "";
    private long lastVoiceTriggerElapsed;
    private int recoveryAttempt;

    private final RecognitionListener recognitionListener = new RecognitionListener() {
        @Override public void onPartialResult(String hypothesis) { handleHypothesis(hypothesis); }
        @Override public void onResult(String hypothesis) { handleHypothesis(hypothesis); }
        @Override public void onFinalResult(String hypothesis) { /* Continuous stream normally has no final result. */ }
        @Override public void onTimeout() { /* No timeout is configured. */ }
        @Override public void onError(Exception error) {
            if (destroyed || !running) return;
            Log.w(TAG, "Offline recognizer reported an error", error);
            scheduleRecovery(error);
        }
    };

    @Override public void onCreate() {
        super.onCreate();
        NotificationHelper.createChannels(this);
        preferences = new SafetyPreferences(this);
        LibVosk.setLogLevel(LogLevel.WARNINGS);
        preferenceListener = (sharedPreferences, key) -> {
            if (SafetyPreferences.KEY_COMMAND.equals(key) && running && model != null) {
                restartRecognition();
            }
        };
        preferences.getSharedPreferences().registerOnSharedPreferenceChangeListener(preferenceListener);
        PowerManager manager = (PowerManager) getSystemService(POWER_SERVICE);
        if (manager != null) {
            wakeLock = manager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "thrinetra:offline-voice");
            wakeLock.setReferenceCounted(false);
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (destroyed) return START_NOT_STICKY;
        if (intent != null && ACTION_PAUSE_FOR_CALL.equals(intent.getAction())) {
            pausedForCall = true;
            handler.removeCallbacks(recoveryRunnable);
            stopRecognition();
            if (running) {
                engineState = STATE_PAUSED;
                updateNotification("Paused for nearby audio call…", preferences.getCommand());
            }
            return START_STICKY;
        }
        if (intent != null && ACTION_RESUME_AFTER_CALL.equals(intent.getAction())) {
            pausedForCall = false;
            if (running) {
                if (model != null) startRecognition();
                else loadModel();
                return START_STICKY;
            }
        }
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            stopWithError("Microphone permission is required for voice protection.");
            return START_NOT_STICKY;
        }
        try {
            Notification notification = NotificationHelper.listeningNotification(
                    this, "Preparing the offline voice engine…", preferences.getCommand());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NotificationHelper.LISTENING_NOTIFICATION_ID, notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE | ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            } else {
                startForeground(NotificationHelper.LISTENING_NOTIFICATION_ID, notification);
            }
        } catch (RuntimeException error) {
            Log.e(TAG, "Android refused the foreground microphone service", error);
            stopWithError("Android could not start the protected microphone service.");
            return START_NOT_STICKY;
        }

        running = true;
        serviceRunning = true;
        engineState = STATE_STARTING;
        if (wakeLock != null && !wakeLock.isHeld()) wakeLock.acquire();

        if (intent != null && ACTION_RELOAD_COMMAND.equals(intent.getAction()) && model != null) {
            restartRecognition();
        } else if (model == null && speechService == null) {
            loadModel();
        } else if (speechService == null) {
            startRecognition();
        }
        return START_STICKY;
    }

    public static boolean isRunning() { return serviceRunning; }
    public static boolean isPausedForCall() { return pausedForCall; }
    public static String getEngineState() { return engineState; }

    private void loadModel() {
        updateNotification("Preparing the offline voice engine…", preferences.getCommand());
        modelExecutor.execute(() -> {
            try {
                String modelPath = OfflineModelStore.ensureModel(getApplicationContext());
                Model loadedModel = new Model(modelPath);
                handler.post(() -> {
                    if (destroyed || !running) {
                        loadedModel.close();
                        return;
                    }
                    model = loadedModel;
                    startRecognition();
                });
            } catch (Exception | LinkageError error) {
                Log.e(TAG, "Could not initialize the offline voice model", error);
                handler.post(() -> stopWithError("The offline voice engine could not start on this device."));
            }
        });
    }

    private void startRecognition() {
        if (destroyed || !running || pausedForCall || model == null) return;
        stopRecognition();
        String command = normalize(preferences.getCommand());
        if (command.isEmpty()) command = "help help help";

        try {
            String grammar = "[\"" + command.replace("\\", "\\\\").replace("\"", "\\\"")
                    + "\", \"[unk]\"]";
            recognizer = new Recognizer(model, (float) SAMPLE_RATE, grammar);
            speechService = new SpeechService(recognizer, (float) SAMPLE_RATE);
            loadedCommand = command;
            recoveryAttempt = 0;
            if (!speechService.startListening(recognitionListener)) {
                throw new IOException("The offline recognizer could not start.");
            }
            engineState = STATE_LISTENING;
            updateNotification("Offline engine ready · listening continuously", command);
        } catch (Exception | LinkageError error) {
            Log.e(TAG, "Could not start offline recognition", error);
            stopRecognition();
            scheduleRecovery(error);
        }
    }

    private void restartRecognition() {
        if (destroyed || !running) return;
        handler.removeCallbacks(recoveryRunnable);
        engineState = STATE_STARTING;
        updateNotification("Applying your emergency command…", preferences.getCommand());
        startRecognition();
    }

    private void scheduleRecovery(Throwable error) {
        if (destroyed || !running || pausedForCall) return;
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            stopWithError("Microphone permission was revoked. Voice protection stopped.");
            return;
        }
        stopRecognition();
        long delay = Math.min(30_000L, 2_000L * (1L << Math.min(recoveryAttempt, 4)));
        recoveryAttempt++;
        engineState = STATE_RETRYING;
        updateNotification("Microphone busy · retrying in " + (delay / 1000) + "s", preferences.getCommand());
        handler.removeCallbacks(recoveryRunnable);
        handler.postDelayed(recoveryRunnable, delay);
    }

    private final Runnable recoveryRunnable = () -> {
        if (!destroyed && running && !pausedForCall) startRecognition();
    };

    private void handleHypothesis(String hypothesis) {
        if (destroyed || !running || hypothesis == null || speechService == null) return;
        long now = SystemClock.elapsedRealtime();
        if (lastVoiceTriggerElapsed != 0 && now - lastVoiceTriggerElapsed < TRIGGER_COOLDOWN_MS) return;
        String heard = extractText(hypothesis);
        if (!matchesCommand(heard, loadedCommand)) return;

        lastVoiceTriggerElapsed = now;
        speechService.setPause(true);
        handler.postDelayed(() -> {
            if (!destroyed && running && speechService != null) {
                speechService.reset();
                speechService.setPause(false);
            }
        }, POST_TRIGGER_PAUSE_MS);
        triggerSos();
    }

    private static String extractText(String hypothesis) {
        if (hypothesis == null) return "";
        try {
            JSONObject result = new JSONObject(hypothesis);
            String text = result.optString("partial", "");
            if (text.isEmpty()) text = result.optString("text", "");
            return normalize(text);
        } catch (Exception error) {
            return "";
        }
    }

    private static boolean matchesCommand(String heard, String command) {
        if (heard.isEmpty() || command.isEmpty()) return false;
        if (heard.equals(command)) return true;
        return (" " + heard + " ").contains(" " + command + " ");
    }

    private static String normalize(String value) {
        if (value == null) return "";
        return value.toLowerCase(Locale.ROOT)
                .replaceAll("[^\\p{L}\\p{N} ]", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    private void triggerSos() {
        Intent dispatch = new Intent(this, SosDispatchReceiver.class)
                .setAction(SosDispatchReceiver.ACTION_DISPATCH)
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
        android.os.Vibrator vibrator = (android.os.Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (vibrator != null && vibrator.hasVibrator()) {
            vibrator.vibrate(new long[]{0, 700, 400, 900}, -1);
        }
    }

    private void updateNotification(String status, String command) {
        if (destroyed) return;
        try {
            android.app.NotificationManager manager =
                    (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.notify(NotificationHelper.LISTENING_NOTIFICATION_ID,
                        NotificationHelper.listeningNotification(this, status, command));
            }
        } catch (RuntimeException ignored) {}
    }

    private void stopWithError(String message) {
        running = false;
        serviceRunning = false;
        engineState = STATE_ERROR;
        preferences.setProtectionActive(false);
        handler.removeCallbacksAndMessages(null);
        stopRecognition();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private void stopRecognition() {
        if (speechService != null) {
            try { speechService.cancel(); } catch (RuntimeException ignored) {}
            try { speechService.shutdown(); } catch (RuntimeException ignored) {}
            speechService = null;
        }
        if (recognizer != null) {
            try { recognizer.close(); } catch (RuntimeException ignored) {}
            recognizer = null;
        }
    }

    @Override public void onDestroy() {
        destroyed = true;
        running = false;
        serviceRunning = false;
        pausedForCall = false;
        engineState = STATE_STOPPED;
        handler.removeCallbacksAndMessages(null);
        modelExecutor.shutdownNow();
        preferences.getSharedPreferences().unregisterOnSharedPreferenceChangeListener(preferenceListener);
        stopRecognition();
        if (model != null) {
            try { model.close(); } catch (RuntimeException ignored) {}
            model = null;
        }
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
