# Báo cáo LaTeX đã bổ sung Chương 5

Mở `main.tex` làm tài liệu chính. Tệp này nạp `chapter5.tex`. Khi đưa lên Overleaf, tải toàn bộ thư mục cùng ảnh, `references.bib` và CSV, rồi đặt **Main document** thành `main.tex`.

Bản nền là `main (1).tex` trong `AI_report_updated`. Chương 5 trình bày chương trình đã chạy, ba ảnh đã kiểm, quy trình thử 100 seed, bảng kết quả và phân tích chất lượng nước đi theo Minimax. Ảnh giao diện dùng trang ngang. Ảnh so sánh và biểu đồ dùng chiều rộng vùng văn bản. Phần đánh giá và kết luận ở Chương 6–7 được cập nhật theo bảng thực nghiệm.

Chương 5 dùng thang thưởng +1/0/−1 và giải thích mối liên hệ với thang lý thuyết ở Chương 3. Các mục cần nhóm rà trong phần đầu và Chương 1–4 được ghi ở `README_SUA_BAO_CAO.md` của dự án, bao gồm thông tin thành viên và quy tắc phá hòa trong phần lý thuyết.

`exp_results.csv` lưu số lần chọn nước tối ưu trên 100 seed tại mỗi ngân sách. Thời gian trong ảnh so sánh thuộc lần chạy được chụp. Phân tích thực nghiệm của chương sử dụng chỉ tiêu chất lượng nước đi.
