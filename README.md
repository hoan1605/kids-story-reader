# 📖 Bé Nghe Thơ & Kể Chuyện Từ Ảnh Chụp (Web + PWA + Mobile App)

Ứng dụng giúp ba mẹ chụp ảnh trang sách thơ hoặc truyện thiếu nhi, tự động nhận diện chữ bằng **Gemini API (Free Tier)**, tạo giọng đọc AI tiếng Việt truyền cảm (`.wav`), tô sáng từng dòng theo nhịp đọc, mở góc **Bé Thực Hành** và lưu offline trên máy.

## Tính năng chính
* **Quét ảnh thông minh (`gemini-2.5-flash`):** Chụp từ camera điện thoại hoặc chọn từ thư viện, xoay ảnh, chỉnh sửa nhanh văn bản sau khi AI trích xuất. Hỗ trợ thêm nút **Dán JSON từ Gem** (nếu dùng kèm Gemini Pro web).
* **Giọng đọc AI tiếng Việt (`gemini-2.5-flash-preview-tts`):** Chuyển đổi PCM 16-bit sang `.wav`, cache vĩnh viễn vào **IndexedDB** (tiết kiệm tối đa Free Tier), hỗ trợ tải file `.wav` về máy.
* **Dự phòng Offline (Fallback):** Tự động chuyển sang Web Speech API của thiết bị khi mất mạng hoặc hết lượt Free Tier.
* **2 Chế độ nội dung:** *Đọc nguyên văn* (chạm từng câu để nghe riêng, tự động highlight) & *Kể thành chuyện* cho bé 3–5 tuổi.
* **Tùy chỉnh cho bé:** Tốc độ đọc `0.85x / 1.0x / 1.15x`, nhạc nền hộp nhạc ru ngủ (Web Audio API), góc **Bé Thực Hành** có pháo hoa & chuông khen ngợi.
* **Thư viện Offline & Playlist đi ngủ:** Lưu dạng Book Cards trong IndexedDB và phát liên tiếp.

---

## 1. Chạy bản Web (Development)
```bash
npm install
npm run dev
```
Mở trình duyệt tại `http://localhost:5173`.
Bấm **Nhập API Key** ở góc trên bên phải và dán **Gemini API Key (Free Tier)** lấy miễn phí tại https://aistudio.google.com/apikey (hoặc trải nghiệm ngay 2 bài thơ mẫu có sẵn).

---

## 2. Cài trên Điện thoại dạng PWA (Nhanh nhất cho cả iOS & Android)
Sau khi deploy bản build (`npm run build`, thư mục `dist/`) lên Vercel / Netlify / Cloudflare Pages:
* **iPhone (Safari):** Mở link → bấm nút **Chia sẻ (Share)** → **Thêm vào màn hình chính (Add to Home Screen)**.
* **Android (Chrome):** Mở link → bấm **Cài đặt ứng dụng (Install app)**.

---

## 3. Đóng gói thành App Mobile Native (Android APK / iOS) bằng Capacitor
Dự án đã cấu hình sẵn `capacitor.config.ts`. Để tạo project Android / iOS native:

```bash
# Cài nền tảng Android (hoặc @capacitor/ios trên macOS)
npm install @capacitor/android
npx cap add android

# Build web và đồng bộ sang Android Studio
npm run mobile:android
```
Trong Android Studio, bạn có thể chạy trực tiếp lên điện thoại thật hoặc xuất file `.apk` / `.aab`.
