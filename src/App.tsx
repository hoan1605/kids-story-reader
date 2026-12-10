import { useState, useEffect, useCallback } from 'react';
import { BookHeart, Camera, Settings, Sparkles } from 'lucide-react';
import type { AppSettings, BookRecord } from './types/story';
import {
  deleteBook,
  ensureSeedBooks,
  loadSettings,
  saveBook,
  saveSettings,
} from './services/db';
import { LibraryView } from './components/LibraryView';
import { ScannerView } from './components/ScannerView';
import { ReaderView } from './components/ReaderView';
import { SettingsModal } from './components/SettingsModal';

type Tab = 'library' | 'scan' | 'reader';

export default function App() {
  const [tab, setTab] = useState<Tab>('library');
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [playlistMode, setPlaylistMode] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    void ensureSeedBooks().then(setBooks);
  }, []);

  const selectedBook = books.find((b) => b.id === selectedBookId) ?? null;

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleUpdateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleBookCreated = async (newBook: BookRecord) => {
    await saveBook(newBook);
    setBooks((prev) => [newBook, ...prev.filter((b) => b.id !== newBook.id)]);
    setSelectedBookId(newBook.id);
    setPlaylistMode(false);
    setTab('reader');
  };

  const handleDeleteBook = async (bookId: string) => {
    await deleteBook(bookId);
    setBooks((prev) => prev.filter((b) => b.id !== bookId));
    if (selectedBookId === bookId) {
      setSelectedBookId(null);
      setTab('library');
    }
  };

  const handleOpenBook = (book: BookRecord, playlist = false) => {
    setSelectedBookId(book.id);
    setPlaylistMode(playlist);
    setTab('reader');
  };

  const handleStartBedtimePlaylist = () => {
    if (books.length === 0) return;
    setSelectedBookId(books[0].id);
    setPlaylistMode(true);
    setTab('reader');
  };

  const handlePlaylistNext = useCallback(() => {
    if (!playlistMode || books.length === 0 || !selectedBookId) return;
    const currentIdx = books.findIndex((b) => b.id === selectedBookId);
    if (currentIdx >= 0 && currentIdx + 1 < books.length) {
      setSelectedBookId(books[currentIdx + 1].id);
    } else {
      setPlaylistMode(false);
    }
  }, [playlistMode, books, selectedBookId]);

  return (
    <div className="min-h-screen bg-amber-50/70 text-slate-800">
      {/* Top App Header */}
      <header className="sticky top-0 z-30 border-b border-amber-200/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => {
              setPlaylistMode(false);
              setTab('library');
            }}
            className="flex items-center gap-2.5 text-left active:scale-98"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-400 text-xl shadow-sm">
              📖
            </span>
            <div>
              <h1 className="text-base leading-tight font-black text-slate-800 sm:text-lg">
                Bé Nghe Thơ
              </h1>
              <p className="text-[11px] font-bold text-amber-700">
                Đọc thơ & Kể chuyện từ ảnh chụp
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border-2 px-3 py-2 text-xs font-extrabold transition active:scale-95 ${
              settings.apiKey.trim()
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-300 bg-amber-50 text-amber-800'
            }`}
          >
            <Settings className="h-4 w-4" />
            <span className="hidden sm:inline">
              {settings.apiKey.trim() ? 'Gemini AI ✓' : 'Nhập API Key'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-4 pt-4 pb-24">
        {tab === 'library' && (
          <LibraryView
            books={books}
            onOpenBook={handleOpenBook}
            onDeleteBook={handleDeleteBook}
            onStartScan={() => setTab('scan')}
            onStartBedtimePlaylist={handleStartBedtimePlaylist}
          />
        )}

        {tab === 'scan' && (
          <ScannerView
            settings={settings}
            onOpenSettings={() => setSettingsOpen(true)}
            onBookCreated={handleBookCreated}
          />
        )}

        {tab === 'reader' && selectedBook && (
          <ReaderView
            book={selectedBook}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onBack={() => {
              setPlaylistMode(false);
              setTab('library');
            }}
            playlistMode={playlistMode}
            onTrackEnded={playlistMode ? handlePlaylistNext : undefined}
          />
        )}
      </main>

      {/* Mobile-First Bottom Navigation Bar */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-amber-200/80 bg-white/95 pt-2 backdrop-blur-md">
        <div className="mx-auto grid max-w-2xl grid-cols-3 gap-2 px-4">
          <button
            type="button"
            onClick={() => {
              setPlaylistMode(false);
              setTab('library');
            }}
            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-extrabold transition active:scale-95 ${
              tab === 'library'
                ? 'bg-amber-100 text-amber-800'
                : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <BookHeart className="h-5 w-5" />
            Thư viện
          </button>

          <button
            type="button"
            onClick={() => {
              setPlaylistMode(false);
              setTab('scan');
            }}
            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-extrabold transition active:scale-95 ${
              tab === 'scan'
                ? 'bg-amber-500 text-white shadow-md shadow-amber-200'
                : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
            }`}
          >
            <Camera className="h-5 w-5" />
            Quét sách
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-extrabold text-slate-500 transition hover:bg-slate-50 active:scale-95"
          >
            <Sparkles className="h-5 w-5" />
            Cài đặt AI
          </button>
        </div>
      </nav>

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />
    </div>
  );
}
