# Backend Tic-Tac-Toe MCTS

API FastAPI cho bàn 3×3. Người chơi đi X, AI đi O. Mỗi lượt O có một cây MCTS và một PRNG riêng. Bàn của ván chỉ nhận nước O khi gọi `commit` hoặc `auto`.

## Chạy trên Windows

Chạy trong thư mục `backend/` với Python 3.11 trở lên. Các lệnh PowerShell sau dùng môi trường ảo riêng.

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python -m pytest -q
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Nếu đang dùng môi trường Conda hoặc venv đã kích hoạt, dùng `python` thay cho `.\.venv\Scripts\python`. Mở [Swagger UI](http://localhost:8000/docs) để thử request hoặc tải [OpenAPI](http://localhost:8000/openapi.json).

## Tích hợp frontend

Đặt `VITE_API_BASE_URL=http://localhost:8000/api/v1`. Các đường dẫn trong bảng tính từ URL này.

| Phương thức | Đường dẫn | Body / kết quả |
|---|---|---|
| GET | `/health` | Trả `{"status":"ok"}` |
| POST | `/games` | `{}` cho ván trống hoặc `{"preset":"tactical","seed":42}`. Trả 201 với GameState |
| GET | `/games/{gameId}` | Lấy snapshot và revision hiện tại |
| POST | `/games/{gameId}/moves` | `{"index":0,"expectedRevision":0}` đặt một quân X |
| POST | `/games/{gameId}/search` | `{"action":"step","expectedRevision":1}`. Đổi action thành `commit` hoặc `auto` để chốt. Với `run`, thêm `"iterations":100` |
| GET | `/presets/tactical/comparison` | Trả kết quả Minimax và hai mốc 10/500 vòng trên một cây riêng |

Lấy `expectedRevision` từ response gần nhất của đúng ván. Mỗi thao tác thành công tăng revision một lần. Khi mất phản hồi của moves/search hoặc nhận `STALE_REVISION`, GET lại ván trước khi quyết định thao tác kế tiếp. Nếu mất phản hồi tạo ván, cho người dùng chủ động thử lại. Mỗi lần tạo thành công cấp một ID mới.

Ví dụ chạy bốn pha trên thế mẫu rồi chốt bằng PowerShell khi server đang mở:

```powershell
$api = 'http://localhost:8000/api/v1'
$game = Invoke-RestMethod "$api/games" -Method Post -ContentType 'application/json' -Body '{"preset":"tactical","seed":42}'
foreach ($action in 'step','step','step','step','commit') {
    $body = @{ action = $action; expectedRevision = $game.revision } | ConvertTo-Json
    $url = "$api/games/$($game.gameId)/search"
    $game = Invoke-RestMethod $url -Method Post -ContentType 'application/json' -Body $body
    $game | Select-Object revision, status, result, lastAiMove
}
```

Sau bốn lần step, revision là 4, ô 2 vẫn trống và rollout của vòng đầu có 0 nước. Sau commit, revision là 5, O thắng ở ô 2. Để chơi thường, tạo ván với `{}`, gửi nước X rồi gửi `auto` mỗi khi response có `status = "ai_turn"`.

## Phiên và giới hạn

- Chạy một worker. Phiên nằm trong RAM, hết hạn sau 60 phút từ lần truy cập thành công gần nhất và mất khi khởi động lại server. Tối đa 64 phiên. Khi đầy, API trả 503 với `error.code = "SESSION_CAPACITY"`.
- Mỗi lượt O tối đa 1.000 vòng. Một request `run` nhận 1–500 vòng, tính cả vòng đang dở. Snapshot chứa gốc, mọi con trực tiếp và các node thuộc đường đi của trace hiện tại.
- CORS mặc định cho phép `http://localhost:5173` và `http://127.0.0.1:5173`. Nếu đổi cổng frontend, đặt biến môi trường trước khi khởi động server, ví dụ `$env:MCTS_CORS_ORIGINS = 'http://localhost:5174,http://127.0.0.1:5174'`.
- Các bộ test bao phủ luật chơi, bốn pha, tính tái lập, TTL, revision, rollback, CORS và hợp đồng API. Thời gian checkpoint là thời gian tìm kiếm tích lũy đo trên máy chạy server.
