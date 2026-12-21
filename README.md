# Q's Notebook
Sổ tay lưu trích dẫn nghiên cứu / 研究引用ノート / Research quotation notebook.

## Chạy ngay / 起動方法
1. Đặt `index.html`, `style.css`, `app.js` cạnh nhau trong cùng một thư mục. / 3ファイルを同じフォルダに置きます。
2. Mở index.html trên trình duyệt. Để có origin ổn định, chạy trong thư mục: `python3 -m http.server 8000` rồi mở http://localhost:8000. / ブラウザで開きます。安定した保存先を確保するため、ローカルサーバーを推奨します。
3. Chọn Tiếng Việt, 日本語 hoặc English ở góc trên; lựa chọn được ghi nhớ. / 右上で言語を切り替えられます。

Lưu ý: dữ liệu cục bộ thuộc từng origin (giao thức, tên máy, cổng), trình duyệt và thiết bị. Không tự chuyển sang origin khác. Nếu đang dùng phiên bản cũ, xuất JSON từ bản cũ trước và nhập vào bản mới. Nếu mở cùng origin, ứng dụng tự nhập dữ liệu cũ từ khóa localStorage so-tay-quotes-v1 (không xóa dữ liệu gốc).

旧バージョンのJSONはインポートできます。同じオリジンでは旧データを自動移行します。ブラウザやオリジンを変える場合はJSONでバックアップ・復元してください。

## Sử dụng / 使い方
- Tạo tài liệu trước hoặc ngay trong hộp thoại thêm trích dẫn. Nhập DOI và bấm tự động lấy thông tin (cần mạng). DOI không thuộc Crossref hoặc thiếu metadata thì nhập tay.
- PDF: mở file, chọn văn bản và bấm lưu trích dẫn. Chọn nguồn, hoặc tạo nguồn từ metadata PDF. Số trang lấy từ vị trí trong PDF, có thể khác số trang in; sửa lại trước khi lưu. PDF dạng ảnh quét cần OCR bên ngoài. Kiểm tra ngắt dòng, gạch nối và bố cục nhiều cột sau khi trích xuất.
- Dùng lọc theo nguồn/chủ đề/vai trò/ngôn ngữ/trạng thái; ghim, chỉnh sửa, đánh dấu đã dùng, liên kết tới trích dẫn khác, ghi vị trí dùng trong luận văn.
- Review chọn tối đa ba trích dẫn ngẫu nhiên đã lưu, kèm ghi chú.
- JSON gộp theo ID, ưu tiên bản có updated_at mới hơn. Chế độ khôi phục thay thế yêu cầu xác nhận; nếu đồng bộ đang bật, việc xóa cũng đồng bộ. Xuất JSON toàn bộ thường xuyên.
- CSV gồm các trường trích dẫn và metadata nguồn; dữ liệu bắt đầu bằng ký hiệu công thức được thêm dấu nháy để giảm rủi ro spreadsheet injection. Markdown gồm nội dung, bản dịch, ghi chú và các tag. BibTeX dùng @misc vì dữ liệu nguồn không có trường loại tài liệu; mỗi nguồn xuất một mục duy nhất, import vào Zotero rồi kiểm tra/chỉnh loại, tác giả, ấn phẩm. Nhập JSON là đường khôi phục đầy đủ; không hỗ trợ nhập CSV/MD/BibTeX.

## Ngoại tuyến / オフライン
Sổ tay, tìm kiếm, lọc, review, nhập/xuất và chỉnh sửa đều chạy offline từ bộ ba file. PDF.js và Supabase JS được tải theo yêu cầu từ CDN; đọc PDF lần đầu cần mạng (không bảo đảm cache CDN hoạt động offline). DOI và đồng bộ cần Internet. Không có server lưu PDF, không lưu byte PDF vào localStorage; tên/metadata chỉ được lưu khi người dùng lưu thành tài liệu. Các đoạn trích được lưu theo yêu cầu của người dùng. Canvas/text layer được giải phóng khi đóng PDF hoặc rời trang.

## Supabase (tùy chọn; cần Internet)
1. Tạo project Supabase mới. Nếu project cũ có bảng quotes dạng payload, KHÔNG chạy SQL này lên bảng cũ: hãy dùng project mới hoặc tự sao lưu và di chuyển schema trước.
2. Mở SQL Editor và chạy toàn bộ `supabase.sql`. Hai bảng sources/quotes được khóa bằng Row Level Security theo auth.uid(); tài liệu và trích dẫn liên kết bằng khóa ngoại (owner_id, source_id).
3. Trong Authentication > Users, tạo một tài khoản email/password cho chính mình (xác nhận email nếu cần). Có thể tắt đăng ký công khai nếu chỉ dùng cá nhân.
4. Sao chép Project URL và public anon/publishable key từ Connect/API Keys. KHÔNG dùng service_role hoặc secret key trong ứng dụng client.
5. Trong Q's Notebook → Đồng bộ, nhập URL, key, email, password và bấm Kết nối & đăng nhập. Có thể đặt URL và key mặc định ở phần cấu hình cuối app.js, nhưng không ghi mật khẩu vào code.
6. Trên điện thoại, mở bản web được phục vụ qua HTTPS hoặc bản file cục bộ nếu trình duyệt hỗ trợ; cấu hình cùng project và đăng nhập **cùng tài khoản**. Nhấn Đồng bộ ngay hoặc đợi đồng bộ tự động (sau lưu, khi online, quay lại tab hoặc mỗi 60 giây). Nếu deploy GitHub Pages hoặc hosting tĩnh khác, upload ba file ứng dụng; không cần upload SQL hay README.
7. Đồng bộ sử dụng bản ghi mới nhất theo updated_at và xóa mềm, không tự hợp nhất nội dung từng trường khi hai thiết bị sửa đồng thời. Hãy giữ đồng hồ thiết bị chính xác; tránh sửa cùng dữ liệu offline trên hai thiết bị. Tài khoản mới có cảnh báo trước khi gộp dữ liệu cục bộ. Đăng xuất/ngắt kết nối không xóa dữ liệu cục bộ. Không dùng trên thiết bị chung nếu dữ liệu nhạy cảm; localStorage không được mã hóa riêng.
8. Nếu lỗi đồng bộ, kiểm tra schema, RLS, tài khoản đã xác nhận email, URL và key. Dữ liệu vẫn giữ cục bộ; sao lưu JSON. Không dùng key đặc quyền để "sửa" lỗi quyền truy cập.

日本語：新規Supabaseプロジェクトを作り、SQL Editorでsupabase.sqlを実行し、Authenticationで自分のユーザーを作成します。アプリの同期設定にProject URL・anon/publishableキー・メール・パスワードを入力し、各端末で同じユーザーとしてログインしてください。service_role/secretキーは使用しないでください。同期はテキストのみ、競合は更新日時が新しいレコードを優先します。PDFのバイトデータは同期しません。

## API / libraries
- Crossref API: https://api.crossref.org/works/{doi} — bibliographic metadata
- PDF.js 4.10.38, CDN module/worker; additional CMaps/fonts via jsDelivr.
- Supabase JavaScript 2.49.4, only loaded if synchronization is activated.
- No API keys included; no bundled user data, sample quotes or PDF files.
