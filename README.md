# Pukiwo Offline Core cho iOS 16.1

Đây là thư viện thử nghiệm cho ứng dụng iOS ARM64. Gói này chưa có giao diện Unity, hệ thống đăng nhập, lưu tiến độ, server hoàn chỉnh hay IPA cài lên điện thoại. Không cần tải IPA gốc, tài khoản, chứng chỉ hoặc save lên GitHub để chạy các bài thử.

## Chạy GitHub Actions

1. Đặt nội dung thư mục này ở gốc kho, gồm cả `.github/workflows/ios-core.yml`. Đưa workflow lên nhánh mặc định. Chỉ đưa lên kho những mã nguồn được phép chia sẻ.
2. Để chạy thủ công, trong Actions chọn **Pukiwo Offline Core** rồi **Run workflow**. Tác vụ cũng chạy khi đẩy lên nhánh mặc định với tiêu đề commit bắt đầu bằng `[ios-bootstrap]` và có thay đổi tệp workflow hoặc `build.sh`. Runner macOS có thể tiêu hao hạn mức GitHub Actions.
3. Khi thành công, tải **PKCore-iOS16.1-arm64**. Gói kết quả chứa `libPKCore.a`, `PKCore.h` và thông tin bản build trong `target.txt`. Thời hạn lưu là ba ngày.

## Phạm vi kiểm thử

- Thử logic bằng `python3 package.py` và `node verify.cjs`. Windows có thể dùng `python` hoặc `py -3` nếu đã cài Python 3.
- Ba mô-đun trong `logic` là bản chụp mã server 1.51. Các bài thử sử dụng dữ liệu giả và kiểm tra chọn độ khó, mốc quà, sao, chống nhận trùng, ánh xạ kỹ năng Xích Long, nội tại boss, hồi máu, nộ và hệ.
- Trên macOS, `bash build.sh` chạy tiếp các bài thử bằng JavaScriptCore của máy build, biên dịch thư viện cho iOS 16.1 ARM64, kiểm tra kiến trúc và liên kết chương trình thử với SDK iPhone. Chương trình thử iOS chỉ dùng để kiểm tra liên kết và phiên bản đích. Các bước này chưa chứng minh khả năng chạy trên iPhone thật. Khi chạy thủ công, chọn macos-26, macos-15, macos-15-intel hoặc macos-26-intel. Cả bốn lựa chọn đều tạo thư viện ARM64 cho iPhone.
- Khi có dự án iOS phù hợp, liên kết thư viện với JavaScriptCore.framework. Tạo một JSGlobalContextRef chuyên dụng, gọi PKInstallCore, kiểm tra ngoại lệ và dùng PukiwoCore.island, PukiwoCore.content và PukiwoCore.skills trên cùng một hàng đợi tuần tự. Giải phóng context khi kết thúc. Cần tích hợp thêm phần điều phối trận, cấu hình, tài nguyên, lưu tiến độ và giao diện.

## Kết quả kiểm tra IPA do người dùng cung cấp

| Trường | Giá trị |
|---|---|
| Gói | com.d3.pukiwo |
| Phiên bản | 1.18.0 (352) |
| Tối thiểu | iOS 16.0, ARM64, Metal |
| Unity | 6000.7.0f1 |
| Kích thước | 996.225.220 byte |
| SHA-256 | de433d9fcb4733a6578afa3f99e375353ffe7613c955145a2c5d8c5f714d1d97 |

IPA chỉ chứa bản phân phối đã biên dịch. Phiên bản Unity trùng với PC chưa đủ để xác nhận giao thức, cấu hình hoặc tài nguyên tương thích. Giữ nguyên bộ PC và sử dụng save giả cho đến khi kiểm thử độc lập được việc mở game, chơi, thoát và vào lại ở chế độ máy bay.
