# Tư liệu Chương 5 – Demo & Thực nghiệm MCTS Tic-Tac-Toe

## 1. Thông tin môi trường chạy và đối chiếu

- **Ngày thực hiện:** 2026-11-30
- **Phiên bản Python:** 3.11.9 (chạy bằng engine của dự án tại `backend/app/`)
- **Backend:** FastAPI + Uvicorn (`http://127.0.0.1:8000/api/v1`)
- **Frontend:** React + TypeScript + Vite (`http://127.0.0.1:5173/`, chế độ API thật)
- **Kích thước chụp trình duyệt:** Desktop viewport `1600 × 1100`, `deviceScaleFactor = 2`

### Kết quả đối chiếu thực nghiệm 100 seed (`exp_results.csv`)

Chạy trên ba thế cờ chuẩn với `O` tới lượt, `seed = 0..99`, dùng cùng một cây tìm kiếm cho các mốc `10 → 100 → 500` vòng:

| Thế cờ | Ô tối ưu theo Minimax | 10 vòng | 100 vòng | 500 vòng | Đối chiếu kỳ vọng |
|---|---|---:|---:|---:|---|
| Thắng ngay (`O` ở 0, 1; `X` ở 3, 4, 7) | 2 | 100/100 (100%) | 100/100 (100%) | 100/100 (100%) | Khớp `100/100/100` |
| Cần chặn (`X` ở 0, 1; `O` ở 4) | 2 | 60/100 (60%) | 100/100 (100%) | 100/100 (100%) | Khớp `60/100/100` |
| X mở góc (`X` ở 0) | 4 | 17/100 (17%) | 37/100 (37%) | 81/100 (81%) | Khớp `17/37/81` |

### Kết quả đối chiếu bảng so sánh trên giao diện (`demo_comparison.png`)

Dữ liệu thật từ `GET /presets/tactical/comparison` (thế cờ mẫu, `seed = 42`, ô tối ưu theo Minimax là `2`):
- **Mốc 10 vòng:** đề xuất ô `2`, lượt thăm nhánh ô `2` là `5/10` (`50%`, `Q = 1,00`), thời gian đo của lần chạy hiển thị: `0,36 ms` (`0.3628 ms`).
- **Mốc 500 vòng:** đề xuất ô `2`, lượt thăm nhánh ô `2` là `479/500` (`96%`, `Q = 1,00`), thời gian đo của lần chạy hiển thị: `6,5 ms` (`6.4729 ms`).

---

## 2. Danh sách ảnh và chú thích LaTeX đề xuất

> **Lưu ý tích hợp vào LaTeX (`main (1).tex`):** Hai tệp ảnh khớp sẵn tên chờ trong bản thảo LaTeX là `demo_gui.png` và `exp_chart.png`. Nhóm chỉ cần chép các tệp ảnh vào cùng thư mục với tệp `.tex`, cập nhật `\caption{...}` và thay bảng thắng/hòa/thua cũ bằng bảng tỷ lệ chọn nước tối ưu theo Minimax từ `exp_results.csv`. Với `demo_comparison.png`, có thể thêm một khối `figure` riêng trong phần phân tích nếu đủ chỗ.

### 2.1. `demo_gui.png` *(bắt buộc — khớp tên sẵn trong LaTeX)*

- **Kích thước ảnh:** `2900 × 1758` px (chụp ở tỷ lệ `2x` trên viewport `1600 × 1100`, đã cắt lề trống dưới)
- **Trạng thái đã xác minh:** Preset `tactical`, `seed = 42`, sau 2 lần bấm **Từng bước** (`trace.phase = "expansion"`, `revision = 2`, `expandedNodeId = "n1"`), chọn nút `n1` (`N = 0`, `Q = —`, `completedIterations = 0`). Hàng đầu bàn cờ của nút `node-mini-board` là `O–O–O`, trong khi ô `2` (hàng 1, cột 3) trên bàn cờ thật vẫn trống.
- **Chú thích LaTeX đề xuất:**
  > Sau pha Mở rộng của vòng đầu (seed 42), nút con biểu diễn O thắng nếu đi ô 2. Ô tương ứng trên bàn thật vẫn trống vì AI chưa chốt nước.

### 2.2. `demo_comparison.png` *(ảnh bổ trợ từ hộp thoại so sánh)*

- **Kích thước ảnh:** `1888 × 1089` px (chụp vùng hộp thoại, đầy đủ hai bảng `checkpoint-10` và `checkpoint-500` không có thanh cuộn)
- **Chú thích LaTeX đề xuất:**
  > Trên cùng một cây và cùng seed, nhánh ô 2 nhận 5/10 rồi 479/500 lượt thăm. Cả hai ngân sách đều chọn được nước thắng ngay.

### 2.3. `exp_chart.png` *(bắt buộc — khớp tên sẵn trong LaTeX)*

- **Độ phân giải:** `300 dpi` (`2478 × 1518` px), biểu đồ cột nhóm vẽ trực tiếp từ `exp_results.csv` bằng Matplotlib, trục tung `0–100%` (*“Tỷ lệ chọn nước tối ưu theo Minimax (%)”*).
- **Chú thích LaTeX đề xuất:**
  > Tỷ lệ MCTS chọn được nước tối ưu theo Minimax trên 100 seed cho mỗi thế cờ. Mỗi phép thử đánh giá một quyết định của O.
