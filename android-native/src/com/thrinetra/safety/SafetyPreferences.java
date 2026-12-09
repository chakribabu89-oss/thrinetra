package com.thrinetra.safety;

import android.content.Context;
import android.content.SharedPreferences;

/** Local-only settings in Android's private app preferences. */
public final class SafetyPreferences {
    private static final String NAME = "thrinetra_safety";
    static final String KEY_COMMAND = "emergency_command";
    private static final String KEY_CONTACTS = "trusted_contacts";
    private static final String KEY_USERNAME = "username";
    private static final String KEY_USER_ID = "member_user_id";
    private static final String KEY_TOKEN = "api_token";
    private static final String KEY_PUSH_REGISTERED = "push_token_registered";
    private static final String KEY_PUSH_STATUS = "push_token_status";
    private static final String KEY_PUSH_UPDATED_AT = "push_token_updated_at";
    private static final String DEFAULT_COMMAND = "Help Help Help";
    // API URL is generated into BuildConfig by build-apk.sh.

    private final SharedPreferences preferences;

    public SafetyPreferences(Context context) {
        preferences = context.getSharedPreferences(NAME, Context.MODE_PRIVATE);
    }

    public String getCommand() { return preferences.getString(KEY_COMMAND, DEFAULT_COMMAND); }
    public void setCommand(String value) { preferences.edit().putString(KEY_COMMAND, value).apply(); }
    public String getContacts() { return preferences.getString(KEY_CONTACTS, ""); }
    public void setContacts(String value) { preferences.edit().putString(KEY_CONTACTS, value).apply(); }
    public String getUsername() { return preferences.getString(KEY_USERNAME, "THRINETRA member"); }
    public void setUsername(String value) { preferences.edit().putString(KEY_USERNAME, value).apply(); }
    public String getUserId() { return preferences.getString(KEY_USER_ID, ""); }
    public void setUserId(String value) { preferences.edit().putString(KEY_USER_ID, value).apply(); }
    public String getToken() { return preferences.getString(KEY_TOKEN, ""); }
    public void setToken(String value) { preferences.edit().putString(KEY_TOKEN, value).apply(); }
    public boolean isPushTokenRegistered() { return preferences.getBoolean(KEY_PUSH_REGISTERED, false); }
    public String getPushTokenStatus() { return preferences.getString(KEY_PUSH_STATUS, "Not registered yet"); }
    public long getPushTokenUpdatedAt() { return preferences.getLong(KEY_PUSH_UPDATED_AT, 0L); }
    public void setPushTokenStatus(boolean registered, String status) {
        preferences.edit()
                .putBoolean(KEY_PUSH_REGISTERED, registered)
                .putString(KEY_PUSH_STATUS, status == null || status.trim().isEmpty() ? "Not registered yet" : status.trim())
                .putLong(KEY_PUSH_UPDATED_AT, System.currentTimeMillis())
                .apply();
    }
    public String getApiBaseUrl() { return BuildConfig.API_BASE_URL; }
    public boolean isProtectionActive() { return preferences.getBoolean("protection_active", false); }
    public void setProtectionActive(boolean active) { preferences.edit().putBoolean("protection_active", active).apply(); }
    SharedPreferences getSharedPreferences() { return preferences; }
}
