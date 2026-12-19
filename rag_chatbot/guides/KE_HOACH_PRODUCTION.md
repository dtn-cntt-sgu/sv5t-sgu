# Chatbot Sinh viên 5 tốt trên Vercel và Supabase

Kế hoạch ngày 18/12/2026. Phạm vi đầu tiên là FAQ chung cho sinh viên đã đăng nhập. Mỗi câu hỏi được xử lý độc lập. Trình duyệt lưu 3 cặp hỏi–đáp gần nhất theo tài khoản. Máy chủ không lưu lịch sử hội thoại. Chưa tra cứu hồ sơ cá nhân. Mở rộng sang tối đa 5 công văn, mỗi file tối đa 10 trang sau khi kiểm chứng bản FAQ.

## 1. Kiến trúc đề xuất

Giữ E5 + BM25 + RRF làm mốc so sánh. Gemini thay Ollama ở bước diễn đạt câu trả lời. Thử E5 trên Vercel Preview trước khi chốt hạ tầng. Máy cá nhân chỉ cần bật khi chạy đánh giá hoặc cập nhật chỉ mục thủ công.

```mermaid
flowchart TD
    A[FAQ chung trong Supabase] --> B[Python local đọc nguồn và chuẩn hóa]
    B --> C[E5 tạo vector 384 chiều]
    C --> D[(Supabase pgvector)]
    U[Sinh viên mở nii trên cổng SV5T] --> V[Next.js API trên Vercel]
    V --> Q[Kiểm tra tài khoản, dữ liệu đầu vào và hạn mức]
    Q --> E[E5 nhúng truy vấn trên Vercel]
    Q --> L[BM25 trên FAQ hiện hành]
    A --> L
    E --> D
    D --> R[RRF hợp nhất hai bảng xếp hạng]
    L --> R
    R --> T{Kiểm tra nguồn và phạm vi}
    T -->|Trùng FAQ| F[Trả nguyên văn]
    T -->|Cần diễn đạt và được phép| G[Gemini API]
    T -->|Thiếu dữ liệu| H[Hỏi lại hoặc gợi ý FAQ]
    G --> J[Kiểm tra nguồn, số liệu và định dạng]
    J -->|Đạt| K[Trả lời kèm nguồn]
    J -->|Lỗi hoặc không chắc| H
```

### Luồng cập nhật tài liệu

- Với 49 FAQ, lấy trực tiếp từ `public.qa_faqs` khi chạy lệnh cập nhật. Giữ Markdown làm bộ dữ liệu chuẩn để đo hồi quy. Chỉ mục production không phụ thuộc vào file Markdown đã commit.
- Mỗi FAQ là một đoạn. Khóa liên kết là UUID. Lưu `faq_id`, `source_version`, `content_hash`, `model_id`, `preprocessing_version` và `embedding vector(384)`. Hash bao gồm chủ đề bổ sung. Khi đổi model hoặc cách chuẩn hóa, xây bộ vector mới rồi chuyển phiên bản sau khi kiểm tra.
- Tìm kiếm chỉ dùng vector còn khớp phiên bản FAQ hiện tại. Đọc lại nguồn theo quyền người dùng trước khi trả kết quả. FAQ mới hoặc đã sửa có thể tìm bằng BM25 ngay cả khi chưa nhúng lại. Xóa FAQ phải loại vector tương ứng. Đo số nguồn chưa đồng bộ. Khi thao tác thủ công trở nên bất tiện, thêm tác vụ cập nhật sau khi quản trị viên lưu FAQ.
- Với PDF, lưu thêm tên công văn, năm học, ngày hiệu lực, mục và số trang. Tách theo điều khoản, kiểm tra bảng và OCR. Đánh giá riêng câu nhiều nguồn và khác năm học.

### Luồng hỏi đáp

1. Tạo `POST /api/v1/qa/chat` bên cạnh [API Hỏi đáp](../../app/api/v1/qa/route.ts). Dùng [requireUser](../../lib/auth/require-user.ts) theo quyền đọc FAQ hiện có. Nhận `question` và `requestId`, lấy ID người dùng từ phiên. Giới hạn độ dài và từ chối dữ liệu không hợp lệ trước khi tính lượt.
2. Kiểm tra hạn mức nguyên tử trong Supabase. Truy vấn BM25 theo từ và cụm từ trên các FAQ mà người dùng được đọc. Nhúng truy vấn bằng cùng model E5, tokenizer, tiền tố và cách chuẩn hóa như Python. Truy vấn cosine chính xác bằng RPC [pgvector](https://supabase.com/docs/guides/ai/vector-columns) với RLS. Hợp nhất tối đa 10 kết quả mỗi nhánh bằng RRF như [bản local](../retrieval.py), giữ 3 nguồn tốt nhất.
3. Nếu trùng duy nhất một câu hỏi gốc, trả nguyên văn. Nếu mơ hồ, thiếu dữ liệu hoặc yêu cầu thông tin cá nhân, hỏi lại hoặc hướng tới mục Hỏi đáp riêng. Chỉ gửi Gemini câu đã loại dữ liệu cá nhân và tối đa 3 nguồn liên quan được phép chia sẻ. Không gửi toàn bộ kết quả `qa_page`, bảng `qa_questions`, hồ sơ, JWT hay thông tin tài khoản.
4. Yêu cầu [JSON có cấu trúc](https://ai.google.dev/gemini-api/docs/structured-output) gồm `status`, `answer`, `sourceIds`. Kiểm tra bằng Zod, từ chối ID ngoài tập truy xuất và số liệu không có căn cứ. JSON hợp lệ vẫn có thể sai nội dung. Server tự gắn câu hỏi gốc, phiên bản và đường dẫn theo ID. Nếu model lỗi hoặc trả lời thiếu căn cứ, chỉ hiện danh sách FAQ để chọn.
5. Hiện [khung chat nii](../../components/qa/rag-chatbot.tsx) ở góc cổng sinh viên. Dùng `GET /api/v1/qa/chat` để đọc số lượt còn lại khi mở. Phân biệt câu trả lời AI, nguyên văn FAQ và gợi ý. Hiện nguồn, số lượt còn lại và nút chuyển sang Hỏi đáp riêng. Dùng `Cache-Control: private, no-store`.

## 2. Gemini, hạn mức và dữ liệu

- Trên [Vercel Production](https://vercel.com/docs/environment-variables), đặt `NEXT_PUBLIC_RAG_ENABLED=true` và `RAG_E5_ENABLED=true`. Lưu hai khóa `GEMINI_API_KEY` và `GEMINI_API_KEY_2` dưới dạng Sensitive, chỉ dùng ở máy chủ. Sau khi thay đổi cấu hình, build và triển khai lại. Không đưa `rag_chatbot/.env` lên Git.
- `RAG_GEMINI_DAILY_LIMIT=1000` giới hạn tổng số lần gọi Gemini mỗi ngày theo giờ Việt Nam, dùng chung trong cùng cơ sở dữ liệu. RPC `rag_reserve_generation` cấp số thứ tự cho mỗi lần gọi, kể cả khi thử lại. Khi cả hai khóa khả dụng, số lẻ dùng khóa 1, số chẵn dùng khóa 2. Thứ tự dùng chung cho mọi máy chủ, bắt đầu lại từ 1 lúc 0 giờ. Các câu trả lời trực tiếp từ FAQ không làm tăng bộ đếm. Một câu hỏi chỉ dùng một lượt sinh viên. Đặt trần về 0 để chỉ dùng tra cứu FAQ.
- [Quota của Google](https://ai.google.dev/gemini-api/docs/rate-limits) phụ thuộc dự án và model. Chỉ dùng hai dự án có quyền phục vụ ứng dụng và tuân thủ [giới hạn API](https://developers.google.com/terms). Khi nhận HTTP 429 từ Gemini, máy chủ thử dự án còn lại tối đa một lần nếu còn ngân sách. Mỗi tiến trình tạm ngưng gọi dự án báo 429 theo số giây trong `Retry-After`, mặc định 60 giây. Nếu cả hai đều hết quota hoặc gặp lỗi, nii vẫn gợi ý FAQ.
- Kiểm tra [điều khoản Gemini](https://ai.google.dev/gemini-api/terms) trước khi bật cho người thật. Google hạn chế ứng dụng hướng tới hoặc có khả năng được người dưới 18 tuổi truy cập. Không mặc định sinh viên đều đủ 18 tuổi. Nếu phạm vi sử dụng chưa phù hợp, giữ chế độ tra cứu FAQ không gọi Gemini. Với dịch vụ miễn phí, không gửi dữ liệu cá nhân, nhạy cảm hoặc bí mật. Cần kiểm tra quyền chia sẻ FAQ giới hạn đăng nhập với nhà cung cấp.
- Tối đa 500 × 3 = 1.500 câu/ngày, 45.000 câu/30 ngày. Ngân sách tối đa dự kiến cho một lần sinh mỗi câu bằng số lần gọi nhân với chi phí token đầu vào và đầu ra trung bình, kể cả token suy luận nếu tính phí. Dùng [bảng giá](https://ai.google.dev/gemini-api/docs/pricing) và số token đo trên Preview. Đặt giới hạn chi phí theo ngày và độ dài đầu ra. Theo dõi cả tải đỉnh theo phút.
- Hạn mức ứng dụng đặt theo ngày `Asia/Ho_Chi_Minh`. Dùng một RPC giao dịch với khóa duy nhất theo người, ngày và request ID để chống tính trùng. Chặn quá 3 lượt kể cả nhiều tab. Mở nguồn không trừ thêm. Đề xuất tính một lượt khi có câu trả lời hoặc gợi ý hữu ích, hoàn lượt khi lỗi hạ tầng không trả được kết quả. Yêu cầu trùng không gọi lại Gemini. Lượt thứ tư trả 429 cùng giờ đặt lại.

## 3. Thứ tự thực hiện và điều kiện mở cho sinh viên

| Bước                          | Công việc                                                                                                                                                                                                                               | Kiểm tra trước khi sang bước tiếp                                                                                                                                                                                                     |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Khôi phục local            | Sửa đường dẫn snapshot trong [faq_data.py](../faq_data.py), import trong notebook và đích mock trong test sau khi chuyển thư mục. Kiểm tra quyền truy cập repo vì snapshot và output notebook đang được Git theo dõi. | Từ gốc repo chạy `python -m unittest rag_chatbot.pipeline_test.test_retrieval` và `python -m rag_chatbot.benchmark --models e5`. Chạy lại 20 câu khó.                                                                           |
| 1. Thử riêng hai thành phần | Thử E5 ONNX trong Vercel Node Function. So sánh với Python. Thử Gemini thay Qwen bằng dữ liệu mô phỏng được phép chia sẻ.                                                                                                   | Đo dung lượng, bộ nhớ, khởi động lạnh, p95, token, lỗi và hạn mức thực. Nếu E5 không phù hợp, giữ BM25 làm phương án dự phòng. Chỉ đổi embedding sau khi nhúng lại cả kho và chấm lại.                    |
| 2. Supabase staging             | Migration pgvector, quyền đọc, đồng bộ nguồn, RPC tìm kiếm và hạn mức.                                                                                                                                                        | So sánh kết quả SQL với local. Kiểm tra đổi, xóa, di chuyển FAQ và đọc trái quyền. Gửi đồng thời 10 câu khác ID từ một tài khoản mới, chỉ 3 lượt được chấp nhận. Gửi lặp một ID chỉ dùng một lượt. |
| 3. API và giao diện           | Thêm route, dịch vụ retrieval và Gemini phía server, hiển thị nguồn và lượt còn lại.                                                                                                                                         | Chạy kiểm tra TypeScript, build, test trình duyệt. Giả lập timeout, lỗi 429, ID nguồn giả và nội dung cố thay đổi chỉ dẫn.                                                                                                  |
| 4. Vercel Preview               | Tách dữ liệu thử khỏi production. Đo 5, 10 và 20 yêu cầu đồng thời. Chấm tay câu trả lời, ngoại lệ và nguồn.                                                                                                          | Không rò rỉ dữ liệu, không bịa ngày hoặc ngưỡng điểm trên bộ kiểm tra. Mọi lỗi Gemini đều có đường quay lại FAQ.                                                                                                   |
| 5. Mở theo nhóm               | Bật cho nhóm thử đủ điều kiện, sau đó mở rộng.                                                                                                                                                                                | Theo dõi p95, phần trăm trả lời có nguồn, tỉ lệ phải hỏi lại, chi phí, phản hồi và lỗi. Có thể tắt riêng Gemini hoặc tắt toàn bộ chatbot mà vẫn giữ mục Hỏi đáp cũ.                                        |

Mốc đo trước khi di chuyển thư mục là 128/147 đúng top-1 và 147/147 đúng top-3 trên tập phát triển, 14/20 và 19/20 trên câu khó. Đây là chất lượng truy xuất. Chấm riêng khả năng trả lời đúng, từ chối đúng và trích dẫn đúng. Dùng thêm câu độc lập trước khi kết luận chất lượng trên sinh viên thật.
