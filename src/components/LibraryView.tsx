import { BookOpen, Moon, Plus, Trash2, Play, Sparkles } from 'lucide-react';
import type { BookRecord } from '../types/story';
import { getPalette } from '../utils/theme';

interface LibraryViewProps {
  books: BookRecord[];
  onOpenBook: (book: BookRecord, playlist?: boolean) => void;
  onDeleteBook: (bookId: string) => void;
  onStartScan: () => void;
  onStartBedtimePlaylist: () => void;
}

export function LibraryView({
  books,
  onOpenBook,
  onDeleteBook,
  onStartScan,
  onStartBedtimePlaylist,
}: LibraryViewProps) {
  return (
    <div className="space-y-5 pb-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-amber-200 bg-gradient-to-br from-amber-100 via-orange-50 to-rose-50 p-5 shadow-sm">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-xs font-extrabold text-amber-700 shadow-2xs">
              <Sparkles className="h-3.5 w-3.5" />
              Thư viện Offline của Bé
            </span>
            <h2 className="mt-2 text-2xl font-black text-slate-800">
              Hôm nay bé nghe bài gì nào?
            </h2>
            <p className="mt-1 text-sm font-medium text-slate-600">
              Chụp ảnh trang sách giấy để lưu vào tủ sách và nghe lại bất cứ lúc nào.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onStartScan}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-amber-500 px-5 py-3 text-sm font-extrabold text-white shadow-md shadow-amber-200 hover:bg-amber-600 active:scale-95"
            >
              <Plus className="h-5 w-5" />
              Quét sách mới
            </button>

            {books.length > 0 && (
              <button
                type="button"
                onClick={onStartBedtimePlaylist}
                className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-indigo-500 px-4 py-3 text-sm font-extrabold text-white shadow-md shadow-indigo-200 hover:bg-indigo-600 active:scale-95"
              >
                <Moon className="h-4 w-4" />
                Playlist đi ngủ
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Book Cards Grid */}
      {books.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-amber-200 bg-white p-10 text-center">
          <div className="mx-auto mb-3 text-5xl">📚</div>
          <h3 className="text-lg font-extrabold text-slate-800">
            Thư viện của bé chưa có sách nào
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Ba mẹ hãy bấm nút "Quét sách mới" để chụp trang thơ đầu tiên nhé!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {books.map((book) => {
            const palette = getPalette(book.themeColor);
            const firstEmoji = book.lines[0]?.icon || '📖';

            return (
              <div
                key={book.id}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 ${palette.cardBorder} bg-white p-4 shadow-sm transition hover:shadow-md`}
              >
                <div className="flex items-start gap-3.5">
                  {book.coverDataUrl ? (
                    <img
                      src={book.coverDataUrl}
                      alt={book.title}
                      className="h-20 w-16 shrink-0 rounded-2xl border border-slate-200 object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-20 w-16 shrink-0 items-center justify-center rounded-2xl ${palette.softBg} text-3xl`}
                    >
                      {firstEmoji}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded-full ${palette.badgeBg} px-2.5 py-0.5 text-[11px] font-extrabold ${palette.badgeText}`}
                      >
                        {book.category === 'poem' ? 'Thơ' : 'Truyện'}
                      </span>
                      {book.isSample && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                          Bài mẫu
                        </span>
                      )}
                    </div>

                    <h3 className="mt-1 truncate text-lg font-extrabold text-slate-800">
                      {book.title}
                    </h3>
                    <p className="truncate text-xs font-semibold text-slate-500">
                      {book.author} • {book.lines.length} câu
                    </p>
                    <p className="mt-1 line-clamp-1 text-xs text-slate-400">
                      “{book.lines[0]?.text}”
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenBook(book, false)}
                    className={`flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl ${palette.accentBg} ${palette.accentHover} px-4 py-2.5 text-sm font-extrabold text-white shadow-xs active:scale-95`}
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Mở đọc cho bé
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Xóa bài "${book.title}" khỏi thư viện?`)) {
                        onDeleteBook(book.id);
                      }
                    }}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-500 active:scale-95"
                    aria-label={`Xóa ${book.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer note */}
      <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-400">
        <BookOpen className="h-3.5 w-3.5" />
        <span>Lưu trữ offline ngay trên thiết bị • Dùng được khi không có mạng</span>
      </div>
    </div>
  );
}
