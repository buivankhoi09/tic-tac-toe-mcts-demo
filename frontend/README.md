# Frontend Demo Tic-Tac-Toe & Monte Carlo Tree Search (MCTS)

Giao diện tiếng Việt cho demo môn Nhập môn AI, xây dựng bằng React + TypeScript + Vite theo đặc tả trong `MCTS_FRONTEND_GUIDE.md` và `MCTS_BACKEND_PLAN.md`.

## Yêu cầu môi trường

- Node.js >= 20
- npm >= 10
- Backend FastAPI của dự án chạy tại `http://localhost:8000` (hoặc URL cấu hình qua `VITE_API_BASE_URL`).

## Cài đặt

```bash
cd frontend
npm install
```

## Cấu hình URL backend

Tạo file `.env.local` trong thư mục `frontend/` nếu muốn đổi URL backend mặc định:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

Nếu không đặt biến môi trường này, frontend mặc định gọi `http://localhost:8000/api/v1`.

## Chạy môi trường phát triển (dev)

```bash
npm run dev
```

Ứng dụng chạy tại `http://localhost:5173`.

## Chế độ Dev Fixture (khi backend chưa sẵn sàng)

Ở chế độ mặc định, ứng dụng luôn gọi API thật tới `VITE_API_BASE_URL` và hiển thị lỗi kết nối nếu backend chưa chạy.

Trong môi trường phát triển (`npm run dev`), có thể bật dữ liệu fixture theo schema 1.0 bằng một trong các cách sau để kiểm thử giao diện:

1. Bấm nút **`[Dev] Bật Fixture`** ở thanh tiêu đề trên cùng.
2. Mở trình duyệt với query `?fixture=1` (ví dụ `http://localhost:5173/?fixture=1`).
3. Đặt `VITE_USE_FIXTURES=true` trong `.env.local`.

> Lưu ý: Khi nghiệm thu chính thức, hãy tắt chế độ fixture để kiểm tra trực tiếp với backend thật.

## Build và kiểm thử

```bash
npm run test
npm run build
```
