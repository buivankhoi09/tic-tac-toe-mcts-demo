# Các mục cần sửa trong báo cáo MCTS – Nhóm 13

Dùng `main (1).tex` trong `AI.zip` làm bản đối chiếu. Số dòng dưới đây tính theo bản trước khi sửa. Trên Overleaf, kiểm tra đúng file chính trước khi xuất PDF.

## Thông tin nhóm, lời nói đầu và Chương 1

- [ ] **Dòng 149–169.** Điền ngày nộp, liên kết PDF, slide và đóng góp thực tế của từng người. Ba thành viên đang cùng ghi MSSV `23001900`; nhờ từng bạn xác nhận mã của mình.
- [ ] **Dòng 186, 199–201.** Cập nhật cụm “đang xây dựng” và “dự kiến” cho đúng tiến độ. Có thể viết: *“Nhóm đã xây dựng chương trình chơi Tic-Tac-Toe để minh họa bốn pha của MCTS.”* Trong phần tóm tắt, chỉ nêu những mục tiêu nhóm thực sự đánh giá.

## Chương 2 · Cơ sở lý thuyết

- [ ] **Dòng 269–278, 290.** Thêm bài gốc của Auer, Cesa-Bianchi và Fischer vào `references.bib`, rồi trích dẫn ngay sau công thức UCB1. Giữ giả thiết phần thưởng thuộc `[0,1]` cho công thức ở đây. [Finite-time Analysis of the Multiarmed Bandit Problem (2002)](https://doi.org/10.1023/A%3A1013689704352)

## Chương 3 · Thống nhất mô tả, giả mã và ví dụ

- [ ] **Dòng 317–322, 379–380, 408–441.** Cách sửa ít nhất là giữ quy ước lý thuyết hiện có và ghi rõ ngay từ đầu: *“Trong giả mã và ví dụ của chương này, thắng nhận 1 điểm, hòa nhận 0,5 và thua nhận 0. W là tổng điểm, N là số lượt thăm và Q = W/N khi N > 0.”* Với quy ước đó, đổi góc nhìn giữa hai người chơi bằng `1 − r` là đúng. Q chỉ được xác định sau lần thăm đầu tiên.
- [ ] **Dòng 380, 435–441, 492–517.** Ghi rõ góc nhìn dùng trong ví dụ: mỗi nút con tính điểm cho người vừa đi nước dẫn tới nó; gốc trong giả mã lấy góc nhìn người đối diện với người tới lượt ở gốc. Giữ nhất quán quy ước này khi đọc bảng lan truyền ngược. Nếu nhóm muốn nhắc đến cách cài đặt, ghi riêng một câu: *“Chương trình dùng thang +1/0/−1 và lưu giá trị của gốc theo góc nhìn O.”* Khi O đi từ gốc, gốc và con trực tiếp cùng ghi điểm cho O.
- [ ] **Dòng 383, 403.** Nêu rõ hai thời điểm lựa chọn: trong Selection, dùng UCT để chọn nhánh khảo sát tiếp; khi kết thúc tìm kiếm, chọn con trực tiếp của gốc có N lớn nhất. Để mô tả đúng quy tắc nhóm sử dụng, khi hai con bằng N thì chọn ô có chỉ số nhỏ hơn. Sửa cả phần văn và dòng trả về của giả mã cho khớp.
- [ ] **Dòng 464–490.** Thay câu “giá trị thực tế của chương trình sẽ được xác định” bằng giá trị đã dùng là **C = √2** trong công thức **UCT = Q + C√(ln N_cha / N_con)**. Giữ bảng A/B/C là ví dụ với số liệu giả định. Giá trị phù hợp của C phụ thuộc cả thang phần thưởng.

## Chương 4 · Nguồn cho phần ứng dụng

- [ ] **Dòng 533–536.** Giữ trích dẫn Silver và cộng sự cho mô tả AlphaGo năm 2016. Giữ rõ vai trò của mạng chính sách khi chọn nhánh và mạng giá trị khi đánh giá trạng thái.
- [ ] **Dòng 544–545.** Nếu giữ mục suy luận của mô hình ngôn ngữ, thêm ví dụ nghiên cứu cụ thể: LATS biểu diễn lời giải từng phần thành các nút và dùng tìm kiếm cây để lựa chọn bước tiếp theo. Thêm mục BibTeX và trích dẫn tại câu mô tả ứng dụng. [Zhou và cộng sự, ICML 2024](https://proceedings.mlr.press/v235/zhou24r)

Sau khi sửa, biên dịch lại với BibTeX và mở PDF để kiểm tra thông tin thành viên, công thức UCT, bảng cập nhật W/N, ngắt trang của giả mã và các dấu tham chiếu `??` trong phần nhóm phụ trách.
