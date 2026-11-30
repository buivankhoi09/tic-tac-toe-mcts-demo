# Hướng dẫn Gemini xây frontend demo MCTS

Phiên bản hợp đồng API: 1.0 · Đọc cùng `MCTS_BACKEND_PLAN.md`.

## 1. Mục tiêu trải nghiệm

Tạo một giao diện tiếng Việt cho demo môn Nhập môn AI. Người xem chơi Tic-Tac-Toe với AI trên bàn cờ bên phải. Khi bật **Quan sát MCTS**, bảng bên trái mở ra để người xem điều khiển từng bước tìm kiếm, nhìn cây cập nhật và xem một ván mô phỏng. Bàn cờ thật vẫn hiện và vẫn nhận thao tác ở lượt người chơi. Toàn bộ phép tính và trạng thái ván lấy từ backend của Codex.

Giả định nếu frontend chưa có dự án: React + TypeScript + Vite, chạy ở cổng 5173. Nếu nhóm đã có stack frontend, giữ stack sẵn có. Dùng `VITE_API_BASE_URL`, mặc định `http://localhost:8000/api/v1`, với Vite. Ưu tiên bố cục rõ khi chiếu trên laptop. Không nhúng API key hoặc mô hình AI.

## 2. Hai chế độ trong cùng một ván

| Thành phần | Chơi thường | Quan sát MCTS |
|---|---|---|
| Bên trái | Nút **Quan sát MCTS**, **Ván mới**, **Mở thế cờ mẫu** và **So sánh 10/500 vòng** | Bảng MCTS, nút **Đóng quan sát**, cùng các tác vụ tạo ván và so sánh |
| Bên phải | Bàn cờ 3×3, lượt hiện tại, quân vừa đánh hoặc kết quả | Cùng bàn cờ, thêm đánh dấu ô được đề xuất hay ô tương ứng với node đang xem |
| Lượt X | Ô trống nhận click hoặc bàn phím | Tương tự, bảng MCTS báo **Chờ bạn đánh** |
| Lượt O | Gửi POST `/games/{gameId}/search` với `action: "auto"` | Chờ người thuyết trình bấm **Từng bước**, **Chạy 100 vòng** hoặc **Cho AI đánh** |
| Hết ván | Hiện bên thắng/hòa và cho bắt đầu ván mới | Tương tự, dùng trạng thái kết thúc của server |

Bố cục desktop khi bật quan sát có thể chia khoảng 58% cho panel MCTS và 42% cho bàn cờ. Khi tắt, thu gọn vùng điều khiển bên trái. Trên điện thoại, xếp bàn cờ trên và bảng MCTS dưới. Hạn chế để cây đẩy bàn cờ ra khỏi màn hình. Bàn cờ cần đủ lớn để người đứng xa vẫn đọc được X/O.

Nhấn **Quan sát MCTS** chỉ đổi chế độ UI. Trong lượt X, có thể mở panel rồi đánh ngay một nước. Nếu đóng panel khi O đang chờ, chuyển về chế độ thường và gọi `auto`, sử dụng tiến độ server hiện có. Khóa nút đổi chế độ trong lúc mutation đang chờ response để tránh kích hoạt hai hành động. Khi **Mở thế cờ mẫu** thành công, bật quan sát trong cùng lần cập nhật UI nhận ván mẫu để O chờ thao tác.

## 3. Thành phần giao diện

### Bàn cờ thật

- Dùng button cho từng ô. Chỉ cho bấm ô trống khi `status === "human_turn"` và client đang rảnh. Dùng nhãn như “Hàng 1, cột 3, ô trống” để hỗ trợ bàn phím và trình đọc màn hình.
- Hiện **Bạn · X** và **AI · O**, cùng dòng trạng thái **Lượt của bạn**, **Lượt AI**, **Bạn thắng**, **AI thắng** hoặc **Hòa**. Kết quả lấy từ `result`.
- Dùng `lastAiMove` để đánh dấu nước O gần nhất khi ô đó có O. Dùng viền khác cho ô gợi ý ở lượt AI. Ô chỉ hiện quân mới khi GameState trả về có quân đó.
- Khi chọn node bên trái, tô trên bàn cờ thật **nước đầu tiên của nhánh**. Xác định bằng cách lần theo `parentId` tới node con trực tiếp của gốc, rồi lấy `move` của node đó. Gốc không đánh dấu ô. Khi không có node đang chọn, có thể tô `recommendedMove`. Hiện nhãn **Đang xem nhánh** hoặc **AI đề xuất** để phân biệt.
- Khi hoàn tất ván, có thể tô bộ ba thắng bằng cách suy ra từ board và result chỉ để hiển thị. Quyền sửa bàn cờ và trạng thái thắng/thua vẫn lấy từ server.

### Bảng MCTS

1. **Thanh bốn pha.** Hiện Selection (Chọn nhánh), Expansion (Mở rộng), Simulation (Mô phỏng), Backpropagation (Cập nhật ngược). Tô pha vừa chạy theo `trace.phase`, ghi bước kế theo `nextPhase`. `trace = null` nghĩa là chưa chạy pha nào. `nextPhase = null` tại giới hạn nghĩa là còn có thể chốt nếu `canCommit` đúng.
2. **Cây tương tác.** Vẽ `nodes` và nối `parentId`. Gốc hiển thị bàn hiện tại, con gốc hiển thị ô đi tương ứng. Mỗi node có số lượt thăm **N** và điểm trung bình **Q**. Tô đường `trace.path`, đánh dấu node `expandedNodeId`. Chỉ render dữ liệu snapshot. Những node sâu còn lại có thể được lược khỏi snapshot, nên không dùng số node UI để suy ra kích thước toàn cây.
3. **Bảng chi tiết node.** Khi chọn node, xem board của node trên một lưới nhỏ cùng `visits`, `q` và `toPlay`. Q của node con được tính từ góc nhìn của người vừa đi, bằng quân tại `node.board[node.move]`. Q ở gốc là theo O. Hiện `null` thành “—”. Điểm UCT của cạnh đã được chọn lấy từ `trace.selectedEdges`; nếu `unvisited` đúng thì ghi “Ưu tiên vì chưa thăm”. Không tính lại UCT bằng số visit đã cập nhật sau Backpropagation.
4. **Mô phỏng.** Phát lần lượt `trace.rollout.moves` từ bản sao `startBoard` trên một bàn cờ nhỏ có nhãn **Ván mô phỏng**. Cho tua lại hoặc phát lại. Nếu moves rỗng, hiện kết quả trực tiếp. Khi trace đổi, hủy animation cũ. Không gọi endpoint khi tua animation.
5. **Cập nhật ngược.** Khi có `updates`, hiển thị một dòng thay đổi như **N 4 → 5** hoặc **Q 0,25 → 0,40** ở node được chọn. Giá trị thực lấy từ response. Sau `run`, phần chi tiết phản ánh vòng cuối, chỉ số hoàn tất phản ánh toàn bộ số vòng cộng thêm.

| Điều khiển | Gọi API và điều kiện |
|---|---|
| **Từng bước** | `action: "step"`. Chỉ bật trong lượt AI, client rảnh và `nextPhase !== null` |
| **Chạy 100 vòng** | `action: "run", iterations: min(100, maxIterations - completedIterations)`. Nếu còn dưới 100 vòng thì nhãn đổi theo số còn lại. Khóa khi còn 0 |
| **Cho AI đánh** | `action: "commit"`. Chỉ bật khi `canCommit` đúng. Nếu đang dở vòng, nhắc hoàn tất Backpropagation hoặc chạy theo lô |
| **Phát lại mô phỏng** | Chỉ thao tác cục bộ, có thể bật khi `rollout !== null` |
| **Ván mới** | POST `/games` với `preset: "empty", seed: 42`. Giữ chế độ UI hiện tại, bỏ node đang chọn |
| **Mở thế cờ mẫu** | POST `/games` với `preset: "tactical", seed: 42`. Bật quan sát, bỏ node đang chọn |

### So sánh ngân sách tìm kiếm

Mở panel hoặc dialog với kết quả GET `/presets/tactical/comparison`. Hiện thế cờ mẫu và seed 42. So sánh **10 vòng** và **500 vòng** qua các giá trị `recommendedMove`, `elapsedMs`, `isOptimal` và bảng N/Q theo ô. Có thể dùng thanh ngang theo tỷ lệ `visits / iterations` để so sánh mức tập trung của hai ngân sách. Nhãn cột dùng hàng/cột người dùng đọc được. Chú thích “Nước tối ưu theo Minimax” dùng `optimalMoves`.

Nếu hai mốc chọn cùng nước, hiển thị thật và chỉ ra khác biệt về lượt thăm nếu có. Q là điểm trung bình trong [−1, 1]. Chức năng so sánh chạy độc lập với ván đang mở. Mở hoặc đóng dialog không tạo game mới, không chốt nước, không tái dùng kết quả so sánh làm trace của ván đang chơi.

## 4. Tích hợp API và quản lý trạng thái

| Việc cần làm | Endpoint dưới `/api/v1` | Dữ liệu gửi |
|---|---|---|
| Tạo ván lúc khởi động, chơi lại, mở thế mẫu | POST `/games` | `{preset, seed}` |
| Đồng bộ lại một ván | GET `/games/{gameId}` | — |
| Người chơi đánh | POST `/games/{gameId}/moves` | `{index, expectedRevision}` |
| AI chạy, bước, chốt hoặc tự động | POST `/games/{gameId}/search` | `{action, expectedRevision}` hoặc `{action: "run", iterations, expectedRevision}` |
| So sánh | GET `/presets/tactical/comparison` | — |
| Kiểm backend khi phát triển | GET `/health` | — |

Quy ước bắt buộc:

- API dùng camelCase. Ô bàn cờ chỉ số 0–8 theo hàng. Hiển thị hàng, cột từ 1 bằng `Math.floor(index / 3) + 1` và `index % 3 + 1`. Luôn dùng index gốc khi gửi request.
- Dùng một API client và một nguồn `GameState` hiện tại. Mỗi mutation gửi `expectedRevision = gameState.revision`. Server trả nguyên GameState mới. Thay snapshot cũ bằng response. Các pha MCTS dùng `search.trace`, không dự đoán bằng bộ đếm ở frontend.
- UI state giữ `observe`, node được chọn, tiến độ playback, pending action, lỗi và dialog so sánh. Node ID chỉ hợp lệ trong một cây. Reset lựa chọn khi gameId đổi, thoát lượt AI, hoặc node biến mất khỏi snapshot. Dùng snapshot hiện tại để tính trạng thái nút.
- Cho tối đa một mutation trong lúc tương tác. Chặn click đúp ngay khi bắt đầu gọi API. Khi nhận GameState `ai_turn` trong chơi thường, tự gửi đúng một `auto` cho cặp `gameId + revision`. Trong React, bảo vệ khỏi effect chạy lặp dưới StrictMode. Thao tác tự đánh cũng dùng cơ chế khóa request. Nếu chuyển sang chế độ thường mà game đang ở `ai_turn`, áp dụng quy tắc này với revision hiện tại.
- Kết quả GET hoặc callback animation đến muộn phải được bỏ qua nếu không còn thuộc ván/snapshot đã yêu cầu. Hủy polling hoặc timer cũ khi đổi ván. Demo dùng request theo sự kiện, nên không cần polling.
- Nếu frontend phát triển trước backend, có thể tạo fixture GameState/Trace/Comparison theo schema 1.0 để kiểm render. Để fixture ở chế độ dev riêng và dùng API thật khi nghiệm thu. Không tự chạy MCTS để bù cho backend hoặc giả kết quả khi API lỗi.
- Tránh để nút kẹt ở trạng thái tải khi API lỗi. Cấu hình URL theo môi trường và chạy qua dev server để CORS có origin hợp lệ.

### Lỗi và khôi phục

| Trường hợp | UI đề xuất |
|---|---|
| `STALE_REVISION` hoặc mất phản hồi của `moves` hay `search` | GET lại theo `gameId` và thay snapshot. Không tự phát lại thao tác cũ. Tạm dừng auto sau khi đồng bộ từ lỗi, cho người dùng bấm **Tiếp tục lượt AI** nếu đang chơi thường và vẫn tới lượt O |
| Mất phản hồi `POST /games` | Giữ ván đang hiển thị nếu có. Báo “Chưa nhận được phản hồi khi tạo ván” và cho bấm **Thử lại** với cùng preset và seed. Lần thử lại có thể tạo thêm một phiên. Phiên trước tự hết hạn nếu server đã tạo nhưng UI chưa nhận được ID |
| `GAME_NOT_FOUND` | Báo phiên đã hết hạn hoặc server vừa khởi động lại. Nút **Tạo ván mới** |
| `WRONG_TURN`, `CELL_OCCUPIED` | Báo ngắn, lấy lại snapshot nếu UI có thể đã cũ |
| `SEARCH_NOT_READY` | Hướng người dùng hoàn thành một vòng trước khi chốt |
| `ITERATION_LIMIT` | Đồng bộ số lượt và bật chốt nếu `canCommit` đúng |
| `INVALID_REQUEST` | Ghi thông tin gỡ lỗi khi phát triển, hiển thị lời báo rằng thao tác chưa hợp lệ |
| `SESSION_CAPACITY` | Báo backend đang đầy phiên và cho thử lại bằng thao tác chủ động |
| Lỗi tải bảng so sánh | Báo lỗi trong panel so sánh, có nút thử lại. Bàn cờ vẫn thao tác bình thường |

Lỗi theo envelope `error.code` và `error.message`. Dùng mã để ánh xạ thông báo tiếng Việt, đồng thời có thông báo dự phòng cho lỗi mạng hoặc response không có JSON.

## 5. Thứ tự giao việc cho Gemini

1. Dựng bố cục hai chế độ và các type từ đặc tả. Tích hợp create, get, moves và auto để chơi hết một ván.
2. Tích hợp quan sát. Hiện phase, nodes, path và gợi ý, rồi làm khả năng chọn node để liên kết với bàn cờ.
3. Tạo bàn mô phỏng, playback, thống kê Backpropagation và bảng so sánh.
4. Kiểm lỗi, bàn phím, kích thước mobile/laptop và luồng trình chiếu bằng backend thật.

## 6. Nghiệm thu và trình chiếu

- Tạo ván trống, đánh X, thấy O tự đi đúng một lần. Kết thúc ván và bắt đầu ván mới được.
- Mở quan sát khi đến lượt X, xác nhận gameId, revision, board vẫn giữ nguyên. Đánh X, xác nhận AI chờ bấm.
- Mở thế mẫu với seed 42. Bấm **Từng bước** bốn lần để thấy đủ bốn pha. Vòng đầu mở ô 2 và O thắng ngay trên bàn của node, nên Simulation báo O thắng với danh sách nước mô phỏng rỗng. Đến lần bấm thứ tư mới thấy `completedIterations = 1`. Bàn cờ thật giữ nguyên trong cả bốn pha.
- Sang vòng 2, bấm **Từng bước** đến sau Simulation và phát lại các nước mô phỏng. Sau đó bước tiếp đến khi `completedIterations = 4`. Bấm **Từng bước** thêm một lần để xem Selection của vòng 5. Lúc này gốc đã mở đủ bốn nước hợp lệ và `trace.selectedEdges` có cạnh từ gốc được chọn bằng UCT.
- Chọn node con và xem đúng ô bên phải. Từ sau Selection của vòng 5, bấm **Chạy 100 vòng** và kiểm `completedIterations = 104` vì vòng đang dở được tính vào 100 vòng yêu cầu. Bấm **Cho AI đánh** và xác nhận chỉ ô được gợi ý nhận thêm O.
- Mở bảng so sánh. Hiện đúng hai checkpoint, nước tối ưu theo Minimax và thời gian. Nếu hai mốc chọn cùng ô, dùng lượt thăm hoặc tỷ lệ lượt thăm theo ô để minh họa khác biệt. Đóng bảng và kiểm ván đang chơi giữ nguyên.
- Thử click đúp, mất backend hoặc revision cũ. Thử riêng việc mất phản hồi khi tạo ván và khi đang đánh hoặc chạy MCTS. Kiểm tra ván đang hiển thị được giữ khi chưa nhận phản hồi tạo ván, và luồng GET đồng bộ dùng đúng `gameId` khi lỗi xảy ra trong ván.
- Khi thuyết trình, có thể để thầy cô đi X một nước, bật bảng quan sát trước lượt đó, rồi dừng theo từng pha. Dùng thế cờ mẫu và bảng so sánh nếu cần chạy lại theo kịch bản cố định.

## 7. Prompt bàn giao cho Gemini

> Hãy triển khai frontend tiếng Việt cho demo Tic-Tac-Toe và MCTS theo file này. Dùng MCTS_BACKEND_PLAN.md làm nguồn cho schema API và logic trạng thái. Trình bày bàn cờ bên phải, nút bật/tắt bảng quan sát bên trái, giữ cùng một ván khi đổi chế độ. Dữ liệu cây, pha, rollout và nước đi phải lấy từ API. Làm kịch bản chơi thường, quan sát từng pha, thế cờ mẫu, bảng so sánh 10/500 vòng và xử lý đồng bộ lại khi lỗi. Chỉ viết frontend. Bàn giao lệnh chạy, biến base URL và kết quả thử các luồng nghiệm thu.
