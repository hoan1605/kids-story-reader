package vn.benghetho.app;

import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Log;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Custom Capacitor plugin that explicitly binds to Google TTS ("com.google.android.tts")
 * on Android devices (such as Samsung, Xiaomi, Oppo) where OEM TTS (e.g. com.samsung.SMT)
 * lacks Vietnamese ("vi-VN"). Also discovers multiple Vietnamese voices (male/female variants)
 * and applies distinct voice + pitch + rate profiles for Teacher, Mom, Dad, Grandma, Grandpa.
 */
@CapacitorPlugin(name = "VietnameseTts")
public class VietnameseTtsPlugin extends Plugin {
    private static final String TAG = "VietnameseTts";
    private static final String GOOGLE_TTS_PACKAGE = "com.google.android.tts";

    private TextToSpeech tts;
    private volatile boolean isReady = false;
    private String activeEngine = "default";
    private final ConcurrentHashMap<String, PluginCall> pendingCalls = new ConcurrentHashMap<>();

    private final List<Voice> viFemaleVoices = new ArrayList<>();
    private final List<Voice> viMaleVoices = new ArrayList<>();
    private final List<Voice> allViVoices = new ArrayList<>();

    // Dedicated single-thread executor so Binder IPC to com.google.android.tts never stalls the UI/bridge thread
    private final ExecutorService ttsExecutor = Executors.newSingleThreadExecutor();

    // Cached TTS parameters to avoid redundant Binder IPC calls on every line of a poem
    private boolean languageConfigured = false;
    private String lastVoiceName = null;
    private float lastRate = -1f;
    private float lastPitch = -1f;

    @Override
    public void load() {
        super.load();
        ttsExecutor.execute(this::initTtsEngine);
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

    private synchronized void discoverVietnameseVoices() {
        viFemaleVoices.clear();
        viMaleVoices.clear();
        allViVoices.clear();

        if (tts == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) {
            return;
        }

        Set<Voice> voices;
        try {
            voices = tts.getVoices();
        } catch (Exception e) {
            Log.w(TAG, "Failed to query tts.getVoices(): " + e.getMessage());
            return;
        }
        if (voices == null) return;

        List<Voice> localVi = new ArrayList<>();
        List<Voice> networkVi = new ArrayList<>();

        for (Voice v : voices) {
            Locale loc = v.getLocale();
            if (loc != null && "vi".equalsIgnoreCase(loc.getLanguage())) {
                if (!v.isNetworkConnectionRequired()) {
                    localVi.add(v);
                } else {
                    networkVi.add(v);
                }
            }
        }

        Comparator<Voice> byName = (a, b) -> a.getName().compareToIgnoreCase(b.getName());
        Collections.sort(localVi, byName);
        Collections.sort(networkVi, byName);

        // Prefer local voices so offline playback never stalls; use network voices only if no local exists
        List<Voice> pool = !localVi.isEmpty() ? localVi : networkVi;
        allViVoices.addAll(pool);

        for (Voice v : pool) {
            String name = v.getName().toLowerCase(Locale.ROOT);
            Set<String> features = v.getFeatures();
            String featStr = features != null ? features.toString().toLowerCase(Locale.ROOT) : "";
            Log.i(TAG, "Discovered vi-VN voice: " + v.getName()
                + " (network=" + v.isNetworkConnectionRequired() + ", features=" + featStr + ")");

            boolean isKnownMale =
                name.contains("-vid-") ||
                name.contains("-vif-") ||
                name.contains("namminh") ||
                (name.contains("male") && !name.contains("female")) ||
                (featStr.contains("gender=male") || (featStr.contains("male") && !featStr.contains("female")));

            boolean isKnownFemale =
                name.contains("-gft-") ||
                name.contains("-vic-") ||
                name.contains("-vie-") ||
                name.contains("hoaimy") ||
                name.contains("female") ||
                featStr.contains("female");

            if (isKnownMale) {
                viMaleVoices.add(v);
            } else if (isKnownFemale) {
                viFemaleVoices.add(v);
            }
        }

        // If voices didn't carry explicit gender tags, distribute available voices across female/male buckets
        if (viFemaleVoices.isEmpty() && !allViVoices.isEmpty()) {
            viFemaleVoices.add(allViVoices.get(0));
            if (allViVoices.size() >= 3) {
                viFemaleVoices.add(allViVoices.get(1));
            }
        }
        if (viMaleVoices.isEmpty() && allViVoices.size() >= 2) {
            viMaleVoices.add(allViVoices.get(allViVoices.size() - 1));
        }

        Log.i(TAG, "Voice summary -> total=" + allViVoices.size()
            + ", female=" + viFemaleVoices.size()
            + ", male=" + viMaleVoices.size());
    }

    private Voice selectVoiceForPersona(String persona, String gender) {
        if (allViVoices.isEmpty()) {
            discoverVietnameseVoices();
        }
        if ("male".equalsIgnoreCase(gender)) {
            if (!viMaleVoices.isEmpty()) {
                if ("grandpa".equalsIgnoreCase(persona) && viMaleVoices.size() > 1) {
                    return viMaleVoices.get(1);
                }
                return viMaleVoices.get(0);
            }
            return null;
        } else {
            if (!viFemaleVoices.isEmpty()) {
                if ("mom".equalsIgnoreCase(persona) && viFemaleVoices.size() > 1) {
                    return viFemaleVoices.get(1);
                }
                if ("grandma".equalsIgnoreCase(persona) && viFemaleVoices.size() > 2) {
                    return viFemaleVoices.get(2);
                } else if ("grandma".equalsIgnoreCase(persona) && viFemaleVoices.size() > 1) {
                    return viFemaleVoices.get(1);
                }
                return viFemaleVoices.get(0);
            }
            return !allViVoices.isEmpty() ? allViVoices.get(0) : null;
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
            languageConfigured = false;
        } else {
            languageConfigured = true;
            Log.i(TAG, "Vietnamese (vi-VN) language set successfully on " + activeEngine);
        }
        lastVoiceName = null;
        lastRate = -1f;
        lastPitch = -1f;

        discoverVietnameseVoices();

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
    public void getVoices(PluginCall call) {
        ttsExecutor.execute(() -> {
            if (isReady && allViVoices.isEmpty()) {
                discoverVietnameseVoices();
            }
            JSArray arr = new JSArray();
            for (Voice v : allViVoices) {
                JSObject obj = new JSObject();
                obj.put("name", v.getName());
                obj.put("network", v.isNetworkConnectionRequired());
                arr.put(obj);
            }
            JSObject ret = new JSObject();
            ret.put("engine", activeEngine);
            ret.put("voices", arr);
            ret.put("maleCount", viMaleVoices.size());
            ret.put("femaleCount", viFemaleVoices.size());
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void speak(PluginCall call) {
        final String text = call.getString("text", "");
        final float rate = call.getFloat("rate", 1.0f);
        final float pitch = call.getFloat("pitch", 1.05f);
        final float fallbackPitch = call.getFloat("fallbackPitch", pitch);
        final String persona = call.getString("persona", "teacher");
        final String gender = call.getString("gender", "female");

        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }

        if (!isReady || tts == null) {
            call.reject("TTS engine is still initializing");
            return;
        }

        ttsExecutor.execute(() -> {
            if (!isReady || tts == null) {
                call.reject("TTS engine is not ready");
                return;
            }

            if (!languageConfigured) {
                Locale viLocale = new Locale("vi", "VN");
                int langRes = tts.setLanguage(viLocale);
                languageConfigured =
                    langRes != TextToSpeech.LANG_MISSING_DATA &&
                    langRes != TextToSpeech.LANG_NOT_SUPPORTED;
            }

            float effectivePitch = pitch;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                Voice chosen = selectVoiceForPersona(persona, gender);
                if (chosen != null) {
                    if (!chosen.getName().equals(lastVoiceName)) {
                        try {
                            tts.setVoice(chosen);
                            lastVoiceName = chosen.getName();
                            Log.d(TAG, "Switched voice to " + lastVoiceName + " for persona=" + persona);
                        } catch (Exception e) {
                            Log.w(TAG, "setVoice failed: " + e.getMessage());
                            effectivePitch = fallbackPitch;
                        }
                    }
                } else {
                    if (!viFemaleVoices.isEmpty()) {
                        Voice defaultFemale = viFemaleVoices.get(0);
                        if (!defaultFemale.getName().equals(lastVoiceName)) {
                            try {
                                tts.setVoice(defaultFemale);
                                lastVoiceName = defaultFemale.getName();
                            } catch (Exception ignored) {}
                        }
                    }
                    effectivePitch = fallbackPitch;
                }
            }

            if (Math.abs(rate - lastRate) > 0.001f) {
                tts.setSpeechRate(rate);
                lastRate = rate;
            }
            if (Math.abs(effectivePitch - lastPitch) > 0.001f) {
                tts.setPitch(effectivePitch);
                lastPitch = effectivePitch;
            }

            String utteranceId = UUID.randomUUID().toString();
            pendingCalls.put(utteranceId, call);

            Bundle params = new Bundle();
            params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);

            int speakStatus = tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
            if (speakStatus != TextToSpeech.SUCCESS) {
                pendingCalls.remove(utteranceId);
                call.reject("Failed to queue TTS speech (status=" + speakStatus + ")");
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        ttsExecutor.execute(() -> {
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
        });
    }

    @Override
    protected void handleOnDestroy() {
        ttsExecutor.shutdownNow();
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        pendingCalls.clear();
        super.handleOnDestroy();
    }
}
