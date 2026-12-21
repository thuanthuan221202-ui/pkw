# PKW Offline • Cầu nối cho Unity iOS

Gói mã nguồn này yêu cầu dự án Unity có thể chỉnh sửa. Chỉ hỗ trợ trận thử Xích Long và Lord với chỉ số mẫu. Gói không sửa IPA, không tham gia đăng nhập hoặc kết nối dịch vụ trực tuyến. Chưa có bộ điều khiển cảnh của Pukiwo, toàn bộ giao thức SmartFox hay dữ liệu tài khoản.

## Tích hợp tại mã nguồn

1. Dùng nhánh thử riêng. Kiểm tra trước các tệp trùng tên rồi đặt thư mục Assets trong gói vào thư mục gốc dự án. Cài iOS Build Support cho Unity. Chọn nền tảng iOS và kiểm tra PKWOffline.c được nhập cho iOS. Script Editor liên kết JavaScriptCore với UnityFramework. Không liên kết thêm libPKCore.a vì sẽ trùng ký hiệu.
2. Tạo một OfflineDuel trên luồng chính khi chọn chế độ đấu thử. Gọi Dispose khi thoát cảnh. Trình Editor trên Windows không hỗ trợ thư viện iOS.
3. Đặt bộ điều khiển cảnh ở chế độ cục bộ do dự án hỗ trợ. Dùng một nguồn sự kiện cho trận. Mỗi lần nhận kết quả thành công, lưu checkpoint vào tệp riêng trong Application.persistentDataPath, ghi tệp tạm rồi thay nguyên tử. Không truyền save_data.json của PC. Dùng Resume khi mở lại. Truyền checkpoint cũ cho Start để giữ số trận thắng khi đổi độ khó.
4. Hiển thị board.tiles theo hàng, từ ô 0 đến 63. Loại 1–6 lần lượt là tim, lửa, sét, hút, khiên và kiếm. Khoá thao tác trong khi phát các events theo thứ tự. Mỗi phần tử có trạng thái sau lượt, from, to, số chuỗi waves, sword, eye và heal. Dùng sword và eye để phát hai hoạt ảnh riêng. Lượt boss đã được tính. Sau sự kiện cuối, cập nhật board, đọc result và chỉ hiện bàn khi trận chưa kết thúc.
5. Trong bản có quyền biên dịch, xuất dự án Xcode, kiểm tra trên thiết bị thật rồi ký bằng cấu hình phân phối phù hợp. Bản build của ứng dụng Practice trong kho là ứng dụng WebKit thử riêng.

## Ví dụ gọi

```csharp
using (var local = new PKW.Offline.OfflineDuel()) {
    var state = local.Start(1); // 0 dễ, 1 thường, 2 khó
    if (!state.ok) throw new System.Exception(state.error);
    var tip = local.Hint(state.checkpoint, state.round);
    if (!tip.ok) throw new System.Exception(tip.error);
    var result = local.Swap(state.checkpoint, state.round, tip.hint[0], tip.hint[1]);
    if (result.ok) {
        // Lưu result.checkpoint và phát result.events theo thứ tự.
        var restored = local.Resume(result.checkpoint);
    }
}
```

Mỗi yêu cầu phải dùng checkpoint mới nhất. Khi nhận lỗi, giữ nguyên checkpoint trước đó. Giá trị round ngăn gửi nhầm lượt trên trạng thái mới, không chống phát lại một bản lưu cũ. Không có dữ liệu người dùng trong gói.
