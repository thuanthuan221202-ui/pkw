# Pukiwo Offline Core cho iOS 16.1

**Long Huyết** là trận đấu thử độc lập giữa Xích Long và Lord. Bàn 8×8, tính điểm theo viên, chọn nước đi và kỹ năng dùng các phần logic từ server PC. Chỉ số, cấu hình thẻ, lượt đấu và giao diện là mẫu riêng. Bản này chưa tích hợp client Unity, save PC, toàn bộ server hoặc IPA cài lên điện thoại. Không đưa IPA gốc, tài khoản, chứng chỉ hay save cá nhân lên GitHub.

## Dành cho dự án Unity có mã nguồn

Xem [hướng dẫn tích hợp](unity/README.md). Chạy `python3 package.py` để tạo `build/Unity-iOS-Bridge.zip`. Bản thử chỉ cung cấp các hàm bắt đầu, tiếp tục, gợi ý và đổi ô. Bộ điều khiển của dự án gốc phải gọi các hàm này và hiển thị kết quả. GitHub Actions kiểm tra lời gọi C# qua JavaScriptCore trên macOS bằng .NET 8, biên dịch C cho iOS và thử ứng dụng WebKit riêng trên trình giả lập. Các bài thử đó không chạy Unity IL2CPP.

Các lượt đẩy có nhãn `[unity-bridge]` chỉ kiểm tra cầu nối và thư viện. Gói kết quả của các lượt này không có ứng dụng WebKit và báo cáo máy ảo. Chạy thủ công để thử thêm ứng dụng WebKit.

## Chơi thử

Chạy `python3 package.py` ở gốc kho rồi mở `build/LongHuyet.html` trong trình duyệt. Kéo hoặc chạm hai ô liền nhau. Tiến độ lưu tại trình duyệt nếu cho phép lưu dữ liệu cục bộ. Mở đúng tệp, đường dẫn và trình duyệt cũ để tiếp tục. Bản iOS lưu sau mỗi lượt vào Application Support bằng cách ghi nguyên tử, tách biệt với ứng dụng chính. Dữ liệu mẫu chỉ gồm trận đang chơi và số lần thắng theo độ khó.

Mở `Practice.xcodeproj` sau khi tạo HTML để chạy trong iPhone Simulator. Để triển khai trên thiết bị thật cần chọn nhóm ký và mã định danh phù hợp trong Xcode. Ứng dụng dùng WebKit với trang HTML đóng gói sẵn. Thư viện tĩnh chứa logic tương ứng để tích hợp riêng qua JavaScriptCore.

## Chạy GitHub Actions

1. Đặt nội dung thư mục này ở gốc kho, gồm cả `.github/workflows/ios-core.yml`. Đưa workflow lên nhánh mặc định. Chỉ đưa lên kho những mã nguồn được phép chia sẻ.
2. Để chạy thủ công, trong Actions chọn **Pukiwo Offline Core** rồi **Run workflow**. Tác vụ cũng chạy khi đẩy lên nhánh mặc định với tiêu đề commit bắt đầu bằng `[ios-bootstrap]` và có thay đổi tệp workflow hoặc `build.sh`. Runner macOS có thể tiêu hao hạn mức GitHub Actions.
3. Khi thành công, tải **PKCore-iOS16.1-arm64**. Gói kết quả chứa `LongHuyet.html`, `Practice-simulator.zip` cho trình giả lập, `libPKCore.a`, `PKCore.h`, thông tin bản build trong `target.txt` và kết quả chạy thử trong `simulator-check.json`. Thời hạn lưu là ba ngày.
4. Bài thử trên GitHub tạo máy ảo iPhone 13 Pro, chọn một nước đi qua giao diện, đợi ghi tệp, đóng hẳn rồi mở lại để chơi lượt thứ hai. Phiên bản hệ điều hành của máy ảo được ghi trong báo cáo và có thể cao hơn mức tối thiểu 16.1.

## Phạm vi kiểm thử

- Thử logic bằng `python3 package.py` và `node verify.cjs`. Windows có thể dùng `python` hoặc `py -3` nếu đã cài Python 3.
- Các bài thử dùng dữ liệu giả, kiểm tra chọn độ khó, mốc quà, sao, chống nhận trùng, ánh xạ kỹ năng Xích Long, nội tại boss, hồi máu, nộ, hệ, nước đi, khôi phục trận, Long Huyết và đòn kết thúc.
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
