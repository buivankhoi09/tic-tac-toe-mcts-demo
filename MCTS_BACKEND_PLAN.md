# Kế hoạch backend cho demo Monte Carlo Tree Search

Phiên bản hợp đồng API: 1.0 · Dùng cùng `MCTS_FRONTEND_GUIDE.md`.

## 1. Mục tiêu bàn giao cho Codex

Xây backend cho demo Tic-Tac-Toe 3×3 chơi với AI MCTS. Từ cùng một ván, người dùng có thể chơi bình thường hoặc mở bảng quan sát và tiến qua từng pha MCTS. Backend quyết định nước đi, duy trì luật chơi và xuất dữ liệu thực của cây tìm kiếm. Nút bật bảng quan sát là trạng thái giao diện, nên không tạo ván mới hoặc reset cây.

Giả định triển khai: Python 3.11+, FastAPI, Pydantic, Uvicorn, pytest và httpx. V1 chạy local với một worker, lưu phiên trong RAM và không yêu cầu tài khoản. AI là thuật toán tìm kiếm, chạy bằng CPU. Dùng REST JSON. Không cần LLM, API key, cơ sở dữ liệu hay WebSocket. Phần việc Codex triển khai chỉ gồm backend, chạy thử API và hướng dẫn tích hợp. Gemini phụ trách frontend.

## 2. Bố cục mã nguồn đề xuất

| Đường dẫn trong repo | Trách nhiệm |
|---|---|
| `backend/app/main.py` | Tạo FastAPI app, CORS, router và chuẩn lỗi |
| `backend/app/schemas.py` | Request/response models và enum |
| `backend/app/game.py` | Luật Tic-Tac-Toe, trạng thái bàn, thế mẫu |
| `backend/app/mcts.py` | Node, PRNG riêng theo lượt AI, bốn pha, lựa chọn cuối |
| `backend/app/minimax.py` | Tính tập nước tối ưu cho thế mẫu |
| `backend/app/service.py` | Phiên, revision, chuyển trạng thái, snapshot, điều phối |
| `backend/tests/` | Kiểm thử miền, thuật toán và API |
| `backend/requirements.txt` | Các dependency đã dùng và kiểm chứng |
| `backend/README.md` | Setup, chạy, Swagger, CORS và giới hạn phiên |

Tách luật và MCTS khỏi HTTP để kiểm thử trực tiếp. Trong repo đã có cấu trúc tương đương, giữ cấu trúc đó nếu vẫn đáp ứng hợp đồng. FastAPI phát OpenAPI tại `/openapi.json` và Swagger tại `/docs`.

## 3. Luật chơi và phiên

- Bàn cờ là mảng 9 phần tử `"X"`, `"O"` hoặc `null`. Chỉ số theo hàng, từ 0 đến 8. Ô 0 ở góc trái trên, ô 4 ở giữa, ô 8 ở góc phải dưới.
- X luôn đi trước. Người chơi là X, AI là O. Một lượt hợp lệ đặt đúng một quân vào ô trống. Kiểm tra 8 đường thắng trước khi kiểm tra hòa. Ván kết thúc khi thắng hoặc đầy bàn.
- `preset: "empty"` tạo bàn trống, đến lượt người. `preset: "tactical"` tạo bàn `["O","O",null,"X","X",null,null,"X",null]`, đến lượt O. Thế mẫu có một nước thắng ngay tại ô 2 và có thể kiểm chứng bằng Minimax.
- `status` có ba giá trị `human_turn`, `ai_turn`, `finished`. `turn` là X/O, hoặc `null` khi đã kết thúc. `result` là `null` khi đang chơi, sau đó là `"X"`, `"O"` hoặc `"draw"`.
- Khi vào lượt AI, khởi tạo cây có đúng nút gốc, từ bản sao bàn cờ. Sau mỗi thao tác tìm kiếm, bàn cờ thật vẫn giữ nguyên. Chỉ `commit` hoặc `auto` được đặt quân O. Sau khi AI đánh, giải phóng cây hiện tại và giữ `lastAiMove` để giao diện hiển thị.
- Tạo ván mới bằng POST `/games`, tạo ID mới và revision 0. Không có reset tại chỗ. UI gửi lại preset và seed nếu muốn chạy lại cùng điều kiện.
- Mỗi phiên có TTL 60 phút tính từ lúc tạo hoặc lần truy cập thành công gần nhất, đo bằng đồng hồ đơn điệu. Giới hạn 64 phiên trong RAM. Khi tạo ván, dọn các phiên đã quá hạn có `inFlight == 0` trước khi kiểm tra sức chứa. Trả 503 nếu vẫn đầy. Server khởi động lại sẽ mất phiên.

## 4. MCTS

### Mô hình dữ liệu

Node lưu `id`, `parent`, `move`, `board`, `toPlay`, `playerJustMoved`, `children`, `untriedMoves`, `visits`, `valueSum`. ID dạng n0, n1, n2 theo thứ tự tạo và chỉ có ý nghĩa trong một cây. Gốc là n0 và có `move = null`. Mỗi node dùng bản sao riêng của bàn. Nút terminal có `toPlay = null`.

`Q = valueSum / visits` khi đã thăm, ngược lại `Q = null`. Với node con, giá trị từ góc nhìn của người vừa đánh nước tạo ra node đó. Với node gốc, ghi nhận từ góc nhìn của O. Thắng +1, hòa 0, thua −1. Nhờ lưu theo người vừa đánh, khi đang xét các lựa chọn của X, các node con được xếp theo lợi ích của X.

### Bốn pha

| Pha | Thao tác và dữ liệu phát ra |
|---|---|
| `selection` | Bắt đầu từ gốc. Đi xuống khi node hiện tại chưa kết thúc và đã mở hết nước hợp lệ. Chọn con theo UCT. Lưu `path` và các điểm UCT tại thời điểm chọn, trước khi cộng điểm. |
| `expansion` | Nếu có nước chưa thử tại node cuối của đường đi, dùng PRNG lấy một nước, tạo node con và nối vào `path`. Nếu Selection tới node terminal, pha vẫn xuất hiện nhưng `expandedNodeId = null`. |
| `simulation` | Từ board của node cuối, luân phiên chọn ngẫu nhiên trong các ô trống đến khi thắng hoặc hòa. Lưu board đầu, danh sách nước mô phỏng và kết quả. Node terminal cho rollout rỗng và vẫn có kết quả. |
| `backpropagation` | Tăng visits một lần cho mỗi node trên path, cộng điểm theo góc nhìn từng node rồi tăng số vòng hoàn tất. Giữ trace vòng mới nhất để UI kiểm tra. Pha kế tiếp trở về Selection nếu chưa chạm giới hạn. |

UCT cho node con đã thăm là `Q + sqrt(2) * sqrt(ln(parentVisits) / childVisits)`. Ưu tiên con chưa thăm trước con đã thăm. API mã hóa trường hợp đó bằng `score: null, unvisited: true`, thay cho Infinity. Nếu điểm bằng nhau, lấy ô có chỉ số nhỏ hơn. Chốt nước bằng nhánh trực tiếp dưới gốc có `visits` lớn nhất, hòa thì ưu tiên chỉ số nhỏ hơn. Bỏ qua node có visits = 0 khi tính gợi ý. `Q` có thể âm và không biểu thị xác suất thắng.

### Điều khiển và tái lập

- Dùng một `random.Random(seed)` cho mỗi lượt AI, khởi tạo khi cây được tạo. Trong Expansion và Simulation, dùng `rng.choice` trên danh sách ô hợp lệ tương ứng đã sắp xếp theo chỉ số tăng dần. Seed mặc định 42, số nguyên từ 0 đến 4294967295. Replay với cùng bàn, seed và phiên bản runtime cho cùng quyết định và thống kê, trừ số đo thời gian.
- `step` thực hiện đúng một pha. Một vòng chỉ được tính sau Backpropagation. `run` hoàn tất thêm số vòng yêu cầu. Nếu đã ở giữa vòng, vòng đang dở được hoàn thành trước và tính vào số vòng yêu cầu.
- Mỗi lượt AI tối đa 1.000 vòng. `run` chấp nhận 1–500 vòng mỗi yêu cầu. Nếu số vòng yêu cầu vượt phần còn lại, trả lỗi và giữ nguyên snapshot. Không lấy mẫu lên ván thật.
- `commit` yêu cầu có ít nhất một vòng hoàn tất và không có vòng dở. Nước chốt phải trùng `recommendedMove` trước khi chốt.
- `auto` dùng cho chế độ thường. Nếu có vòng dở thì hoàn thành vòng đó, chạy tới khi có ít nhất 100 vòng hoàn tất, rồi chốt trong cùng thao tác. Nếu trước đó đã có hơn 100 vòng, dùng kết quả sẵn có.
- Giới hạn cây bộ nhớ: mỗi vòng thêm tối đa một node, nên một lượt có tối đa 1.001 node. Snapshot chỉ chứa gốc, toàn bộ con trực tiếp của gốc và các node dọc `trace.path`. Không cắt mất node thuộc path. Frontend được vẽ cây con hiện có của snapshot. Muốn xem nhánh sâu ngoài path cần tính năng khác ngoài V1.

## 5. Hợp đồng REST

Base URL phát triển: `http://localhost:8000/api/v1`. JSON dùng camelCase. Tất cả trường dưới đây có mặt trong response, trường không áp dụng nhận `null` theo mô tả. Các route POST của một ván yêu cầu `expectedRevision` là số nguyên không âm.

| Method và path | Request body | Thành công |
|---|---|---|
| GET `/health` | — | 200, `{"status":"ok"}` |
| POST `/games` | `{"preset":"empty","seed":42}`. Defaults empty và 42 | 201, GameState |
| GET `/games/{gameId}` | — | 200, GameState |
| POST `/games/{gameId}/moves` | `{"index":0,"expectedRevision":0}` | 200, GameState sau nước X |
| POST `/games/{gameId}/search` | `{"action":"step","expectedRevision":1}` | 200, GameState sau một pha |
| POST `/games/{gameId}/search` | `{"action":"run","iterations":100,"expectedRevision":2}` | 200, GameState sau 100 vòng mới |
| POST `/games/{gameId}/search` | `{"action":"commit","expectedRevision":3}` | 200, GameState sau nước O |
| POST `/games/{gameId}/search` | `{"action":"auto","expectedRevision":1}` | 200, GameState sau nước O |
| GET `/presets/tactical/comparison` | — | 200, Comparison, không gắn với phiên |

Dùng discriminated union theo `action`, chỉ `run` có `iterations`. Request validation dùng số nguyên nghiêm ngặt, từ chối chuỗi số, số thập phân, boolean và field lạ. `index` ngoài 0–8 trả 422.

### GameState

| Trường | Kiểu và ý nghĩa |
|---|---|
| `gameId` | string UUID |
| `revision` | int, mỗi POST thay đổi phiên thành công tăng đúng 1, kể cả `run` |
| `preset` | `empty\|tactical` |
| `seed` | int |
| `board` | Cell[9] |
| `status`, `turn`, `result` | Theo mục 3 |
| `lastAiMove` | int hoặc null. Ô O gần nhất đã đánh trong phiên, duy trì tới ván mới |
| `search` | SearchSnapshot hoặc null, chỉ có ở lượt AI |

Ví dụ sau khi tạo ván trống:

```json
{
  "gameId": "e081c89b-406e-48a4-8cbb-b994e8270662",
  "revision": 0,
  "preset": "empty",
  "seed": 42,
  "board": [null, null, null, null, null, null, null, null, null],
  "status": "human_turn",
  "turn": "X",
  "result": null,
  "lastAiMove": null,
  "search": null
}
```

### SearchSnapshot

| Trường | Kiểu và ngữ nghĩa |
|---|---|
| `completedIterations` | int, số vòng đã Backpropagation |
| `maxIterations` | int, 1000 |
| `nextPhase` | `selection\|expansion\|simulation\|backpropagation`, null khi đạt max |
| `canCommit` | boolean, đã hoàn tất ≥1 vòng và không có vòng dở |
| `rootId` | string |
| `nodes` | NodeView[], mỗi ID chỉ xuất hiện một lần, luôn có root |
| `recommendedMove` | int hoặc null, theo visits của các vòng đã hoàn tất |
| `trace` | Trace hoặc null trước Selection đầu tiên |

`NodeView`: `{id: string, parentId: string|null, move: int|null, board: Cell[9], toPlay: "X"|"O"|null, visits: int, q: number|null}`. Dựng cạnh theo `parentId`. `q` nằm trong [−1, 1].

`Trace`: `{iteration, phase, path, selectedEdges, expandedNodeId, rollout, updates}`.

| Trường | Kiểu và ngữ nghĩa |
|---|---|
| `iteration` | int đếm từ 1. Chỉ số vòng hiện tại hoặc vòng mới hoàn tất |
| `phase` | Pha vừa thực hiện, lấy cùng enum với nextPhase |
| `path` | string[], root tới node sâu nhất đã chọn hoặc mở |
| `selectedEdges` | Danh sách `{parentId, childId, score, unvisited}` cho các cạnh đã chọn trong Selection |
| `expandedNodeId` | string hoặc null |
| `rollout` | null trước Simulation, sau đó `{startBoard: Cell[9], moves: [{player,index}], result: "X"|"O"|"draw"}` |
| `updates` | Danh sách `{nodeId, visitsBefore, visitsAfter, qBefore, qAfter}`, rỗng trước Backpropagation |

Trace tích lũy theo vòng. Khi bắt đầu vòng kế, thay trace cũ. `run` chỉ trả trace của vòng cuối nó hoàn tất, trong khi tổng visits phản ánh mọi vòng đã chạy.

Ví dụ `search` ngay khi vào lượt AI của thế mẫu:

```json
{
  "completedIterations": 0,
  "maxIterations": 1000,
  "nextPhase": "selection",
  "canCommit": false,
  "rootId": "n0",
  "nodes": [
    {
      "id": "n0",
      "parentId": null,
      "move": null,
      "board": ["O", "O", null, "X", "X", null, null, "X", null],
      "toPlay": "O",
      "visits": 0,
      "q": null
    }
  ],
  "recommendedMove": null,
  "trace": null
}
```

### Comparison

GET `/presets/tactical/comparison` trả cùng một board, seed 42, mốc 10 và 500 vòng của **một cây mới**. Chụp mốc 10 rồi chạy tiếp 490 vòng. Hai mốc là hai ngân sách trên cùng một chuỗi tìm kiếm. Đo `elapsedMs` bằng đồng hồ đơn điệu từ lúc bắt đầu tìm kiếm tới từng mốc, loại trừ tạo JSON và Minimax. Minimax tối đa hóa điểm của O và tối thiểu hóa ở lượt X. Tất cả nước ngang bằng theo giá trị cuối ván được coi tối ưu, không dùng tiêu chí thắng nhanh.

`Comparison = {board: Cell[9], toPlay: "O", seed: int, optimalMoves: int[], checkpoints: Checkpoint[]}`.

`Checkpoint = {iterations: 10|500, elapsedMs: number, recommendedMove: int, isOptimal: boolean, moves: [{index: int, visits: int, q: number|null}]}`. `moves` chứa mọi ô hợp lệ theo chỉ số tăng dần, kể cả ô chưa thăm (0, null). `isOptimal` được tính bằng membership trong `optimalMoves`. V1 không cam kết 500 vòng luôn tốt hơn 10 vòng. UI hiển thị đúng hai kết quả, kể cả hai mốc chọn cùng ô.

### Lỗi, retry và đồng bộ

Lỗi có dạng `{"error":{"code":"STALE_REVISION","message":"Game revision has changed."}}`. **Code** là định danh ổn định cho UI. Message chỉ để chẩn đoán. Với lỗi 422, dùng handler chung để giữ cấu trúc JSON.

| HTTP | Code | Điều kiện |
|---|---|---|
| 404 | `GAME_NOT_FOUND` | ID không tồn tại hoặc phiên hết hạn |
| 409 | `STALE_REVISION` | expectedRevision lệch revision hiện tại |
| 409 | `WRONG_TURN` | Gửi move/search khi trạng thái không cho phép |
| 409 | `CELL_OCCUPIED` | X chọn ô đã đánh |
| 409 | `SEARCH_NOT_READY` | commit khi chưa xong vòng đầu hoặc vòng đang dở |
| 409 | `ITERATION_LIMIT` | step khi đã đạt max, hoặc run vượt max |
| 422 | `INVALID_REQUEST` | Body hoặc enum không hợp lệ |
| 503 | `SESSION_CAPACITY` | Hết chỗ tạo phiên mới |

Với GET snapshot và POST của một ván, tra ID và kiểm tra TTL dưới khóa registry. Trả `GAME_NOT_FOUND` nếu ID không tồn tại hoặc đã hết hạn tại thời điểm tra. Với phiên còn hạn, tăng `inFlight` ngay dưới khóa registry, rồi nhả khóa registry trước khi chờ khóa phiên. `inFlight` tính cả request đã được nhận vào phiên và đang chờ khóa. Request đã được nhận vào phiên có thể hoàn tất khi TTL đi qua trong lúc chờ. Trong `finally`, lấy khóa registry để giảm `inFlight`. Nếu thao tác thành công, gia hạn TTL trong cùng vùng khóa trước khi giảm bộ đếm. Tác vụ dọn TTL chỉ xóa phiên hết hạn có `inFlight == 0`.

Dưới khóa phiên, so revision, kiểm tra trạng thái và tham số ngữ nghĩa trước khi chạy pha. Revision được kiểm trước lỗi ngữ nghĩa. Làm việc trên bản sao trạng thái và PRNG của phiên, rồi công bố nguyên tử dưới khóa khi thành công. Trạng thái trả về là snapshot đã tách khỏi đối tượng mutable. Dùng route sync hoặc thực thi CPU ngoài event loop.

- Với `moves` và `search`, nếu mutation đầu đã thành công thì gửi lại cùng `expectedRevision` sẽ nhận `STALE_REVISION`. Khi mất phản hồi hoặc nhận `STALE_REVISION`, client GET lại theo `gameId` rồi mới quyết định thao tác tiếp.
- Nếu mất phản hồi `POST /games`, client có thể chưa biết `gameId` của phiên vừa tạo. Giữ ván đang hiển thị nếu có và cho người dùng chủ động thử tạo lại với cùng preset và seed. Mỗi lần tạo thành công cấp một ID mới. Phiên đã tạo mà client chưa nhận được ID sẽ tự hết TTL.

Cho phép origin frontend qua `MCTS_CORS_ORIGINS` (mặc định `http://localhost:5173,http://127.0.0.1:5173`). CORS cho GET, POST, OPTIONS và Content-Type. Bật đúng origin frontend khi frontend đổi cổng. Không dùng wildcard/credentials cho demo local.

## 6. Thứ tự triển khai

1. **Luật và schema.** Tạo module game, preset, response models, health và create/get game. Bàn ô mẫu và status phải khớp hợp đồng.
2. **MCTS thuần.** Viết node, lên lịch bốn pha, rollout, cập nhật Q, quy tắc chọn ở gốc và projection. Kiểm thử góc nhìn X/O trước khi nối API.
3. **Điều phối lượt.** Nối moves, search, khóa, revision, TTL và xử lý lỗi. Tự chạy luồng X → O tự động, sau đó chạy luồng quan sát qua từng pha.
4. **So sánh.** Thêm Minimax, checkpoint 10/500, test tính ổn định với seed và kiểm tra phiên đang chơi giữ nguyên.
5. **Bàn giao.** Chạy toàn bộ kiểm thử, kiểm hợp đồng với file frontend, ghi cách khởi động và cách gọi API trong README. Nếu đổi hợp đồng thì sửa cả hai tài liệu trước khi giao cho Gemini.

## 7. Kiểm thử và nghiệm thu

| Nhóm | Kịch bản phải kiểm |
|---|---|
| Luật chơi | 8 đường thắng, hòa, lượt bắt đầu, đánh ô đã có quân, từ chối đánh sau kết thúc |
| Pha MCTS | Một step chỉ chạy một pha. Q và visits của node đã tồn tại chỉ được cập nhật ở Backpropagation. Mỗi node trên path tăng visits đúng 1, Q có thể tăng, giảm hoặc giữ nguyên. Expansion ở node terminal vẫn tiến pha. Rollout hợp lệ và không sửa board của node hay của ván |
| Điểm và UCT | Thắng/thua/hòa từ góc nhìn X và O. Một node nhận điểm +1 rồi −1 có visits từ 1 lên 2 và Q từ 1 về 0. Lựa chọn tại node tới lượt X ưu tiên lợi ích X. UCT xử lý chưa thăm và chọn hòa điểm ổn định |
| Số vòng | step ×4 và run 1 có cùng kết quả với cùng seed. Run sau 2 pha hoàn tất vòng dở và tính đúng số vòng. Kiểm mốc 999/1000, từ chối vượt giới hạn mà không đổi revision |
| Chốt nước | commit khi chưa đủ pha bị từ chối. commit ghi đúng ô gợi ý. auto hoàn tất phần còn dở, dùng tối thiểu 100 vòng và đánh đúng một quân |
| So sánh | Checkpoint 10 và 500, tổng visits của các nhánh gốc bằng ngân sách với thế mẫu, Minimax có ô 2, hai lần gọi cùng seed cho cùng thống kê khi bỏ elapsedMs |
| Đồng bộ | Hai POST cùng revision chỉ một thành công. GET khôi phục khi mất phản hồi của `moves` hoặc `search`. Thử tạo lại sau khi mất phản hồi `POST /games` cấp ID mới. Hai ván độc lập. Request mới tra phiên quá hạn nhận 404 |
| TTL và khóa | Dùng đồng hồ giả và giữ khóa phiên để mô phỏng một request đã tăng `inFlight` đang chờ. Khi TTL hết, tác vụ dọn giữ phiên và request đang chờ vẫn hoàn tất khi lấy được khóa. Thao tác thành công gia hạn TTL, thao tác lỗi giảm `inFlight` và giữ hạn cũ |
| JSON và CORS | GameState đúng schema, snapshot có đủ path và con của gốc, không xuất NaN/Infinity, preflight frontend local chạy được, lỗi dùng cùng envelope |

Lệnh chạy dự kiến từ thư mục `backend/`:

```bash
python -m pip install -r requirements.txt
python -m pytest -q
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Trên Windows dùng môi trường ảo hoặc Conda của nhóm. Thử API trực tiếp tại `http://localhost:8000/docs`. Ưu tiên một luồng trình chiếu tái lập được từ thế mẫu và ghi số đo thực tế lúc nghiệm thu. Giá trị thời gian không dùng làm test cứng khi chưa chuẩn hóa máy chạy.

## 8. Prompt bàn giao cho Codex

> Triển khai backend theo toàn bộ file này. Đọc MCTS_FRONTEND_GUIDE.md để kiểm đồng bộ trường API và trạng thái UI. Dùng FastAPI và Python theo mặc định nếu repo chưa có backend. Giữ mọi quyết định MCTS và luật chơi ở server. Bắt đầu từ luật chơi và schema, tiếp đến engine, API, Minimax và test. Chạy test và smoke test API. Bàn giao đường dẫn code, lệnh chạy, danh sách route và kết quả kiểm thử. Không tạo mã frontend.
