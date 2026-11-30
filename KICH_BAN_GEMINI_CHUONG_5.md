# Kịch bản cho Gemini lấy hình và số liệu Chương 5

Hãy **thực hiện** kịch bản dưới đây trên máy local. Bàn giao các tệp ảnh và dữ liệu đã kiểm tra để nhóm đưa vào báo cáo LaTeX về Monte Carlo Tree Search.

## 1. Chuẩn bị

- Thư mục dự án là `C:\StudyFileHUS\NhapMonAI\DemoCode_tictoctoe`. Nếu Antigravity đang mở riêng `frontend/`, mở thư mục gốc dự án cho tác vụ này để đọc được engine và chạy phép đo ở mục 4 bên dưới.
- Tạo thư mục đầu ra `bao_cao_chuong_5/` ở gốc. Giữ nguyên mã ứng dụng, file LaTeX và `AI.zip`. Dùng công cụ điều khiển trình duyệt và chụp ảnh thật của Antigravity hoặc Playwright. Mọi script tạm phục vụ chụp/đo đặt trong thư mục đầu ra hoặc thư mục tạm.
- Kiểm tra `http://127.0.0.1:8000/api/v1/health` trả `{"status":"ok"}`. Nếu backend chưa chạy, mở terminal ở `backend/` và chạy `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`. Dùng môi trường Python của dự án.
- Kiểm tra frontend ở `http://127.0.0.1:5173/`. Nếu chưa chạy, mở terminal ở `frontend/`, đặt `$env:VITE_API_BASE_URL='http://127.0.0.1:8000/api/v1'` và chạy `npm.cmd run dev -- --host 127.0.0.1`. Chỉ cài dependency nếu môi trường đang thiếu. Giữ các server đang phục vụ người dùng.
- Mở UI ở kích thước desktop, gợi ý viewport 1600 × 1100 và device scale factor 2 nếu công cụ hỗ trợ. Xác nhận giao diện tiếng Việt, chế độ API thật và request tạo ván trả HTTP 201. Mỗi lần bấm, chờ đúng response và trạng thái UI trước khi thực hiện bước kế. Các tên trong dấu backtick ở phần dưới là giá trị thuộc tính `data-testid`.

## 2. Hình giao diện bắt buộc · `demo_gui.png`

1. Bấm **Mở thế cờ mẫu** (`btn-tactical-preset`). Kiểm tra GameState có preset `tactical`, seed 42, revision 0 và tới lượt O.
2. Bấm **Từng bước** (`btn-mcts-step`) một lần và chờ `trace.phase = selection`. Bấm lần thứ hai, chờ `trace.phase = expansion`, revision 2 và `expandedNodeId = n1`. Dừng ở đây.
3. Bấm `tree-node-n1` để mở **Chi tiết nút**. Xác nhận ô 2 (hàng 1, cột 3) trên bàn thật còn trống, trong khi hàng đầu của `node-mini-board` là O–O–O. Ở thời điểm này N của nút mới bằng 0, Q hiển thị “—”, bộ đếm vòng hoàn tất bằng 0.
4. Chụp `demo_gui.png` sao cho đọc được pha vừa chạy, bàn thật và bàn của nút. Nếu phần chi tiết nằm dưới nếp gấp, tăng chiều cao viewport hoặc chụp toàn trang rồi cắt lề trống. Mở lại PNG để kiểm chữ và đủ chín ô trên hai bàn. Không ghép hai thời điểm của ván vào một ảnh.

**Chú thích LaTeX đề xuất:** “Sau pha Mở rộng của vòng đầu (seed 42), nút con biểu diễn O thắng nếu đi ô 2. Ô tương ứng trên bàn thật vẫn trống vì AI chưa chốt nước.”

## 3. Hình đối chiếu từ giao diện · `demo_comparison.png`

1. Ngay trên ván vừa chụp, bấm **So sánh 10/500 vòng** (`btn-open-comparison`). Chờ cả `checkpoint-10` và `checkpoint-500` hiển thị.
2. Đối chiếu ô tối ưu Minimax, ô MCTS đề xuất và lượt thăm. Với seed 42, dự kiến cả hai mốc chọn ô 2, số lượt thăm nhánh này là 5 và 479. Nếu khác, lưu response thật và kiểm phiên bản backend trước khi viết chú thích.
3. Chụp riêng vùng hộp thoại, gồm cả hai bảng N/Q, tiêu đề và thời gian đo thực tế. Tăng chiều cao viewport nếu hộp thoại đang có thanh cuộn làm mất hàng cuối.

**Chú thích đề xuất:** “Trên cùng một cây và cùng seed, nhánh ô 2 nhận 5/10 rồi 479/500 lượt thăm. Cả hai ngân sách đều chọn được nước thắng ngay.” Đây là ảnh bổ trợ cho phần phân tích; có thể bỏ khỏi PDF nếu thiếu chỗ.

## 4. Hình thực nghiệm bắt buộc · `exp_chart.png`

- Chạy lại đoạn Python bên dưới từ môi trường backend. Dùng ba bàn đúng như mã mẫu, O tới lượt, seed 0–99. Với mỗi cặp (bàn, seed), dùng cùng cây cho các mốc 10 → 100 → 500. Ghi kết quả vừa đo vào `exp_results.csv`, mỗi hàng gồm tên thế cờ, ngân sách, số seed chọn đúng nước Minimax, tổng số seed và tỷ lệ phần trăm.
- Đối chiếu theo thứ tự 10/100/500: **thắng ngay** 100/100/100 lần chọn đúng; **cần chặn** 60/100/100; **X mở góc** 17/37/81. Mỗi số có mẫu số 100. Nếu kết quả lệch, giữ dữ liệu đo được và kiểm tra cách chạy trước khi diễn giải.
- Vẽ **biểu đồ cột nhóm** trực tiếp từ CSV bằng Matplotlib hoặc công cụ vẽ đồ thị sẵn có. Trục ngang gồm ba thế cờ; mỗi nhóm có ba cột cho 10, 100 và 500 vòng. Trục dọc ghi **“Tỷ lệ chọn nước tối ưu theo Minimax (%)”**, từ 0 đến 100. Dùng chú giải rõ, in giá trị trên từng cột, kiểm tra font tiếng Việt và xuất PNG 300 dpi, đủ lề để nhãn 100% không bị cắt.

**Chú thích LaTeX đề xuất:** “Tỷ lệ MCTS chọn được nước tối ưu theo Minimax trên 100 seed cho mỗi thế cờ. Mỗi phép thử đánh giá một quyết định của O.” Nếu nhóm giữ mục tiêu đo thời gian, cần thêm phép đo lặp riêng và ghi cấu hình máy; hai số thời gian trong ảnh so sánh chỉ thuộc lần chạy đang hiển thị.

```python
from app.game import TACTICAL, empty_cells, place
from app.mcts import Search
from app.minimax import minimax

boards = [
    TACTICAL,
    ("X", "X", None, None, "O", None, None, None, None),
    ("X", None, None, None, None, None, None, None, None),
]
budgets = (10, 100, 500)
for board in boards:
    scores = {i: minimax(place(board, i, "O"), "X") for i in empty_cells(board)}
    best = max(scores.values())
    optimal = {i for i, score in scores.items() if score == best}
    hits = {budget: 0 for budget in budgets}
    for seed in range(100):
        tree = Search(board, seed)
        for budget in budgets:
            tree.run(budget - tree.completed)
            if tree.recommendation() in optimal:
                hits[budget] += 1
    print(sorted(optimal), [hits[b] for b in budgets])
```

## 5. Bàn giao

- Kiểm tra mở được cả ba PNG, soát cỡ chữ ở chiều rộng trang A4 và xác nhận CSV có đủ 9 hàng dữ liệu. Ghi phiên bản Python, ngày chạy, kết quả đối chiếu và chú thích ảnh vào `bao_cao_chuong_5/CHU_THICH.md`.
- Trả đường dẫn tới thư mục đầu ra. Nêu rõ **hai hình khớp tên chờ sẵn trong bản LaTeX** là `demo_gui.png` và `exp_chart.png`. Nhóm có thể chép hai tệp cạnh file `.tex`, cập nhật caption và thay bảng thắng/hòa/thua bằng bảng tỷ lệ chọn nước tối ưu. Với `demo_comparison.png`, thêm một khối figure riêng nếu dùng.
- Nếu công cụ không chụp được trình duyệt, báo rõ ảnh còn thiếu và tiếp tục đo số liệu, xuất biểu đồ. Chỉ bàn giao ảnh giao diện lấy từ demo thật.
