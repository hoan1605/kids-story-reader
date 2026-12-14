import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettings,
  AudioCacheRecord,
  BookRecord,
  FamilyRecordingRecord,
} from '../types/story';
import { DEFAULT_SETTINGS } from '../types/story';
import { SAMPLE_BOOKS } from '../data/sampleBooks';

class StoryDatabase extends Dexie {
  books!: EntityTable<BookRecord, 'id'>;
  audioCache!: EntityTable<AudioCacheRecord, 'id'>;
  familyRecordings!: EntityTable<FamilyRecordingRecord, 'id'>;

  constructor() {
    super('BeNgheThoDB');
    this.version(1).stores({
      books: 'id, createdAt, category, title',
      audioCache: 'id, bookId, kind, createdAt',
    });
    this.version(2).stores({
      books: 'id, createdAt, category, title',
      audioCache: 'id, bookId, kind, createdAt',
      familyRecordings: 'id, bookId, mode, role, createdAt',
    });
  }
}

export const db = new StoryDatabase();

const SETTINGS_KEY = 'be_nghe_tho_settings_v1';

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      apiKey: parsed.apiKey ?? DEFAULT_SETTINGS.apiKey,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export async function ensureSeedBooks(): Promise<BookRecord[]> {
  const count = await db.books.count();
  if (count === 0) {
    await db.books.bulkPut(SAMPLE_BOOKS);
  }
  return db.books.orderBy('createdAt').reverse().toArray();
}

export async function getAllBooks(): Promise<BookRecord[]> {
  return db.books.orderBy('createdAt').reverse().toArray();
}

export async function saveBook(book: BookRecord): Promise<void> {
  await db.books.put(book);
}

export async function deleteBook(bookId: string): Promise<void> {
  await db.transaction('rw', db.books, db.audioCache, db.familyRecordings, async () => {
    await db.books.delete(bookId);
    await db.audioCache.where('bookId').equals(bookId).delete();
    await db.familyRecordings.where('bookId').equals(bookId).delete();
  });
}

export async function getCachedAudio(
  bookId: string,
  kind: string
): Promise<AudioCacheRecord | undefined> {
  return db.audioCache.get(`${bookId}:${kind}`);
}

export async function putCachedAudio(record: AudioCacheRecord): Promise<void> {
  await db.audioCache.put(record);
}

export async function clearBookAudioCache(bookId: string): Promise<void> {
  await db.audioCache.where('bookId').equals(bookId).delete();
}

export async function getFamilyRecordings(
  bookId: string,
  mode?: 'poem' | 'story'
): Promise<FamilyRecordingRecord[]> {
  const list = await db.familyRecordings.where('bookId').equals(bookId).toArray();
  return mode ? list.filter((r) => r.mode === mode) : list;
}

export async function saveFamilyRecording(record: FamilyRecordingRecord): Promise<void> {
  await db.familyRecordings.put(record);
}

export async function deleteFamilyRecording(id: string): Promise<void> {
  await db.familyRecordings.delete(id);
}
