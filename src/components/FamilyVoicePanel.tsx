import { useState, useRef, useEffect } from 'react';
import { Mic, Square, Trash2, Heart, Volume2, X } from 'lucide-react';
import {
  FAMILY_PROFILES,
  type FamilyRecordingRecord,
  type FamilyRole,
} from '../types/story';
import { deleteFamilyRecording, saveFamilyRecording } from '../services/db';

interface FamilyVoicePanelProps {
  bookId: string;
  mode: 'poem' | 'story';
  initialRole?: FamilyRole;
  recordings: FamilyRecordingRecord[];
  onRecordingsChanged: (savedRole?: FamilyRole) => Promise<void>;
  onSelectRoleToPlay: (role: FamilyRole) => void;
  onPauseMainAudio: () => void;
  onClose: () => void;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function FamilyVoicePanel({
  bookId,
  mode,
  initialRole = 'mom',
  recordings,
  onRecordingsChanged,
  onSelectRoleToPlay,
  onPauseMainAudio,
  onClose,
}: FamilyVoicePanelProps) {
  const [selectedRole, setSelectedRole] = useState<FamilyRole>(initialRole);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setSelectedRole(initialRole);
  }, [initialRole]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  const cleanupRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanupRecording();
    };
  }, []);

  const currentRecording = recordings.find((r) => r.role === selectedRole);
  const currentProfile =
    FAMILY_PROFILES.find((p) => p.role === selectedRole) ?? FAMILY_PROFILES[0];

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setSavedNotice(null);
    onPauseMainAudio();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('Thiết bị hoặc trình duyệt này chưa hỗ trợ ghi âm micro.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('Trình duyệt này chưa hỗ trợ MediaRecorder để lưu bản thu.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const duration = Math.max(1, (Date.now() - startTimeRef.current) / 1000);
        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalType });
        cleanupRecording();
        setIsRecording(false);

        if (blob.size < 200) {
          setErrorMsg('Bản thu quá ngắn, bạn hãy thử đọc lại chậm rãi nhé.');
          return;
        }

        const record: FamilyRecordingRecord = {
          id: `${bookId}:${mode}:${selectedRole}`,
          bookId,
          mode,
          role: selectedRole,
          blob,
          mimeType: finalType,
          duration,
          createdAt: Date.now(),
        };

        await saveFamilyRecording(record);
        await onRecordingsChanged(selectedRole);
        setSavedNotice(
          `Đã lưu giọng thật ${currentProfile.label} (${formatSeconds(duration)}) ❤️`
        );
      };

      mediaRecorderRef.current = recorder;
      startTimeRef.current = Date.now();
      setElapsedSec(0);
      setIsRecording(true);
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 250);
    } catch (err) {
      cleanupRecording();
      setIsRecording(false);
      const msg = err instanceof Error ? err.message : '';
      if (/denied|permission|NotAllowed/i.test(msg)) {
        setErrorMsg('Chưa có quyền Micro. Hãy bấm "Cho phép" khi máy hỏi quyền ghi âm nhé.');
      } else {
        setErrorMsg(`Không mở được Micro (${msg || 'lỗi thiết bị'}).`);
      }
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleDelete = async () => {
    if (!currentRecording) return;
    await deleteFamilyRecording(currentRecording.id);
    await onRecordingsChanged();
    setSavedNotice(
      `Đã xóa bản thu thật ${currentProfile.label} – tự động dùng lại giọng mẫu của app.`
    );
  };

  return (
    <div className="rounded-3xl border-2 border-rose-200 bg-gradient-to-br from-rose-50/90 via-white to-amber-50/70 p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
            <Mic className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-slate-800">
              Thu giọng thật người thân ({mode === 'poem' ? 'Bài thơ' : 'Câu chuyện'})
            </h3>
            <p className="text-[11px] font-medium text-slate-500">
              App đã có sẵn giọng mẫu Mẹ, Bố, Bà, Ông. Khi rảnh bạn thu giọng thật để thay thế nhé!
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (isRecording) handleStopRecording();
            onClose();
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-500 shadow-2xs active:scale-95"
          aria-label="Đóng khung thu âm"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Family Role Selector */}
      <div className="grid grid-cols-4 gap-1.5">
        {FAMILY_PROFILES.map((profile) => {
          const hasRec = recordings.some((r) => r.role === profile.role);
          const active = selectedRole === profile.role;
          return (
            <button
              key={profile.role}
              type="button"
              disabled={isRecording}
              onClick={() => {
                setSelectedRole(profile.role);
                setErrorMsg(null);
                setSavedNotice(null);
              }}
              className={`relative flex flex-col items-center justify-center rounded-2xl border-2 py-2.5 text-center transition active:scale-95 disabled:opacity-60 ${
                active
                  ? 'border-rose-400 bg-white shadow-xs'
                  : 'border-transparent bg-white/60 hover:bg-white'
              }`}
            >
              {hasRec && (
                <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-white">
                  <Heart className="h-2.5 w-2.5 fill-current" />
                </span>
              )}
              <span className="text-xl">{profile.emoji}</span>
              <span className="mt-0.5 text-xs font-extrabold text-slate-700">
                {profile.shortLabel}
              </span>
              <span className="text-[10px] font-semibold text-slate-400">
                {hasRec ? 'Giọng thật' : 'Giọng mẫu'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Record / Stop Controls */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!isRecording ? (
          <button
            type="button"
            onClick={handleStartRecording}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-500 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-rose-600 active:scale-95"
          >
            <Mic className="h-4 w-4" />
            {currentRecording
              ? `Thu lại giọng thật ${currentProfile.label}`
              : `Thu giọng thật ${currentProfile.label}`}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStopRecording}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm active:scale-95"
          >
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
            <Square className="h-4 w-4 fill-current" />
            Dừng & Lưu ({formatSeconds(elapsedSec)})
          </button>
        )}

        {currentRecording && !isRecording && (
          <>
            <button
              type="button"
              onClick={() => onSelectRoleToPlay(selectedRole)}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-3.5 text-xs font-extrabold text-emerald-700 active:scale-95"
            >
              <Volume2 className="h-4 w-4" />
              Nghe ({formatSeconds(currentRecording.duration)})
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-rose-200 bg-white px-3 text-rose-500 hover:bg-rose-50 active:scale-95"
              aria-label="Xóa bản thu"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      {savedNotice && (
        <p className="mt-2 text-xs font-bold text-emerald-700">{savedNotice}</p>
      )}
      {errorMsg && (
        <p className="mt-2 text-xs font-bold text-rose-600">{errorMsg}</p>
      )}
    </div>
  );
}
