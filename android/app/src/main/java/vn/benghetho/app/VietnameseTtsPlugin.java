package vn.benghetho.app;

import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Custom Capacitor plugin that explicitly prefers Google TTS ("com.google.android.tts")
 * on Android devices (such as Samsung, Xiaomi, Oppo) where the OEM default TTS engine
 * (e.g., com.samsung.SMT) does not include Vietnamese ("vi-VN") language support.
 * This requires zero manual settings changes by the end user.
 */
@CapacitorPlugin(name = "VietnameseTts")
public class VietnameseTtsPlugin extends Plugin {
    private static final String TAG = "VietnameseTts";
    private static final String GOOGLE_TTS_PACKAGE = "com.google.android.tts";

    private TextToSpeech tts;
    private volatile boolean isReady = false;
    private String activeEngine = "default";
    private final ConcurrentHashMap<String, PluginCall> pendingCalls = new ConcurrentHashMap<>();

    @Override
    public void load() {
        super.load();
        initTtsEngine();
    }

    private boolean isPackageInstalled(String packageName) {
        try {
            getContext().getPackageManager().getPackageInfo(packageName, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    private void initTtsEngine() {
        boolean hasGoogleTts = isPackageInstalled(GOOGLE_TTS_PACKAGE);
        TextToSpeech.OnInitListener listener = status -> {
            if (status == TextToSpeech.SUCCESS && tts != null) {
                isReady = true;
                configureTts();
                Log.i(TAG, "TTS initialized successfully with engine: " + activeEngine);
            } else {
                Log.w(TAG, "TTS init failed with engine: " + activeEngine + ", status=" + status);
                if (GOOGLE_TTS_PACKAGE.equals(activeEngine)) {
                    // Fallback to system default engine if Google TTS failed to initialize
                    activeEngine = "default";
                    tts = new TextToSpeech(getContext(), fallbackStatus -> {
                        if (fallbackStatus == TextToSpeech.SUCCESS && tts != null) {
                            isReady = true;
                            configureTts();
                            Log.i(TAG, "Fallback default TTS initialized.");
                        }
                    });
                }
            }
        };

        if (hasGoogleTts) {
            activeEngine = GOOGLE_TTS_PACKAGE;
            Log.i(TAG, "Binding explicitly to Google TTS (" + GOOGLE_TTS_PACKAGE + ")");
            tts = new TextToSpeech(getContext(), listener, GOOGLE_TTS_PACKAGE);
        } else {
            activeEngine = "default";
            Log.i(TAG, "Google TTS not found, binding to default system TTS");
            tts = new TextToSpeech(getContext(), listener);
        }
    }

    private void configureTts() {
        if (tts == null) return;

        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build();
        tts.setAudioAttributes(attrs);

        Locale viLocale = new Locale("vi", "VN");
        int res = tts.setLanguage(viLocale);
        if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
            Log.w(TAG, "vi-VN not supported on engine " + activeEngine + " (code=" + res + ")");
        } else {
            Log.i(TAG, "Vietnamese (vi-VN) language set successfully on " + activeEngine);
        }

        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String utteranceId) {
                Log.d(TAG, "Speaking started: " + utteranceId);
            }

            @Override
            public void onDone(String utteranceId) {
                PluginCall call = pendingCalls.remove(utteranceId);
                if (call != null) {
                    JSObject ret = new JSObject();
                    ret.put("engine", activeEngine);
                    call.resolve(ret);
                }
            }

            @Override
            public void onError(String utteranceId) {
                PluginCall call = pendingCalls.remove(utteranceId);
                if (call != null) {
                    call.reject("TTS playback error");
                }
            }

            @Override
            public void onError(String utteranceId, int errorCode) {
                PluginCall call = pendingCalls.remove(utteranceId);
                if (call != null) {
                    call.reject("TTS playback error code: " + errorCode);
                }
            }

            @Override
            public void onStop(String utteranceId, boolean interrupted) {
                PluginCall call = pendingCalls.remove(utteranceId);
                if (call != null) {
                    JSObject ret = new JSObject();
                    ret.put("interrupted", interrupted);
                    call.resolve(ret);
                }
            }
        });
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        float rate = call.getFloat("rate", 1.0f);
        float pitch = call.getFloat("pitch", 1.05f);

        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }

        if (!isReady || tts == null) {
            call.reject("TTS engine is still initializing");
            return;
        }

        Locale viLocale = new Locale("vi", "VN");
        int langResult = tts.setLanguage(viLocale);
        if (langResult == TextToSpeech.LANG_MISSING_DATA || langResult == TextToSpeech.LANG_NOT_SUPPORTED) {
            Log.w(TAG, "vi-VN unavailable on " + activeEngine + ", continuing with default locale");
        }

        tts.setSpeechRate(rate);
        tts.setPitch(pitch);

        String utteranceId = UUID.randomUUID().toString();
        pendingCalls.put(utteranceId, call);

        Bundle params = new Bundle();
        params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);

        int speakStatus = tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
        if (speakStatus != TextToSpeech.SUCCESS) {
            pendingCalls.remove(utteranceId);
            call.reject("Failed to queue TTS speech (status=" + speakStatus + ")");
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) {
            tts.stop();
        }
        for (PluginCall pending : pendingCalls.values()) {
            JSObject ret = new JSObject();
            ret.put("interrupted", true);
            pending.resolve(ret);
        }
        pendingCalls.clear();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        pendingCalls.clear();
        super.handleOnDestroy();
    }
}
