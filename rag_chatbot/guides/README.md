# Xuất câu hỏi thường gặp cho RAG Chatbot

`export-shared-faqs.mjs` lấy các câu hỏi và câu trả lời dùng chung từ bảng `public.qa_faqs` trong Supabase và ghi snapshot vào [`shared-faqs.md`](../shared-faqs.md).

```bash
node --env-file=.env.local rag_chatbot/export-shared-faqs.mjs
```

Cần có `NEXT_PUBLIC_SUPABASE_URL` và `SUPABASE_SECRET_KEY` trong `.env.local`. Có thể dùng `SUPABASE_SERVICE_ROLE_KEY` thay cho `SUPABASE_SECRET_KEY`. Khóa này vượt qua RLS, vì vậy chỉ lưu trong `.env.local` và không đưa vào chatbot, file Markdown hoặc Git.

Script chỉ đọc các cột `id`, `question`, `answer`, `position`, `version`, `updated_at` từ `public.qa_faqs`; không đọc `public.qa_questions` (hỏi đáp riêng của sinh viên), thông tin người dùng, hay hồ sơ. Thứ tự câu hỏi theo vị trí quản lý trong trang Hỏi đáp. Chạy lại script sau khi Chủ tịch thêm, sửa, xóa hoặc sắp xếp FAQ để cập nhật snapshot cho bước ingest RAG tiếp theo.

Tệp Markdown chứa nội dung dành cho sinh viên đã đăng nhập. Chủ tịch quản lý FAQ trong cổng SV5T; script này chỉ xuất dữ liệu, không thêm/sửa/xóa trên cơ sở dữ liệu.

## Chạy chatbot local

Mở [pipeline.ipynb](../pipeline.ipynb), chọn kernel `conda_nii_ragagentic`, bấm **Run All**. Đổi `query` tại bước 3 rồi chạy lại bước 3–4. Chỉ mục nằm trong RAM, không cần Supabase hay API key.

- [faq_data.py](../faq_data.py) đọc Markdown và tách cặp hỏi–đáp. [preprocessing.py](../preprocessing.py) chuẩn hóa văn bản và thêm chủ đề.
- [embeddings.py](../embeddings.py) nạp E5 từ cache local. [retrieval.py](../retrieval.py) kết hợp E5 và BM25.
- [generation.py](../generation.py) hiển thị FAQ nguyên văn và tùy chọn gọi Gemini với `model=GEMINI_MODEL`. [benchmark.py](../benchmark.py) chấm tìm kiếm.

Môi trường đã thử có Python 3.11, NumPy, rank-bm25, sentence-transformers, ipykernel và model `intfloat/multilingual-e5-small` đã tải sẵn. Gemini cần `httpx`, `python-dotenv` và `GEMINI_API_KEY_1` trong `rag_chatbot/.env`. Ollama chỉ dùng để đối chiếu model embedding cũ.

Xem [hướng dẫn đánh giá và triển khai](HUONG_DAN.md) để đọc kết quả các thử nghiệm trước.

## Chạy thử tích hợp website

Phạm vi hiện tại là FAQ chung. Notebook chạy từ gốc dự án hoặc trong thư mục `rag_chatbot`. Các lệnh sau chạy từ gốc trong môi trường `conda_nii_ragagentic`. Benchmark Node dùng Node 22.23 hoặc mới hơn, lần đầu tải E5 q8 từ Hugging Face về thư mục tạm.

```bash
python -m unittest discover -s rag_chatbot/pipeline_test -p 'test_*.py'
OMP_NUM_THREADS=4 python -m rag_chatbot.node_benchmark
npm run test:rag
NEXT_PUBLIC_RAG_ENABLED=true npm run check
```

### Kiểm tra nii trên máy và Vercel Preview

Bản Preview ngày 18/12/2026 và website local hiện dùng chung Supabase `sv5t-sgu`. Lượt hỏi của cùng một tài khoản và tổng lượt gọi Gemini được tính chung. Hai tệp SQL `202612180025_rag_faq.sql` và `202612190026_rag_round_robin.sql` đã chạy trực tiếp trên dự án này. Không chạy lại các tệp đó. Kiểm tra lịch sử migration trước khi dùng `supabase db push`.

Ở gốc dự án, đặt các biến sau trong `.env.development.local`, giữ các khóa Supabase trong `.env.local` và chạy `npm run dev`.

```dotenv
NEXT_PUBLIC_RAG_ENABLED=true
RAG_E5_ENABLED=true
RAG_GEMINI_DAILY_LIMIT=20
```

Khi chạy dev, Next.js đọc thêm `GEMINI_API_KEY_1` và `GEMINI_API_KEY_2` từ `rag_chatbot/.env` ở phía máy chủ nếu chưa cấu hình ở gốc dự án. `GEMINI_API_KEY` được ưu tiên hơn `GEMINI_API_KEY_1`. Nếu chỉ có một khóa hoặc hai khóa trùng nhau, nii dùng một khóa. Trên Linux, Turbopack kiểm tra thay đổi tệp mỗi 1,2 giây để tránh lỗi `OS file watch limit reached`. Sau khi đổi cấu hình, nếu tiến trình đã dừng thì chạy lại `npm run dev`.

Đăng nhập bằng tài khoản sinh viên đang hoạt động, bấm biểu tượng nii ở góc dưới bên phải. Mở khung chat chỉ đọc số lượt còn lại. Sau câu thứ ba, nii báo hết lượt và khóa ô nhập đến 0 giờ theo giờ Việt Nam. Khi đạt trần 20 lần gọi Gemini mỗi ngày trên toàn ứng dụng, nii vẫn có thể trả FAQ hoặc gợi ý nguồn. Các biến trên Preview hiện chỉ áp dụng cho lần triển khai này, cần cấp lại khi triển khai mới.

### Lịch sử trên thiết bị

nii giữ 3 cặp hỏi–đáp gần nhất và các nguồn FAQ đi kèm trong `localStorage`, tách theo ID tài khoản. Khi mở chat, nii đọc lại đoạn hội thoại và kiểm tra số lượt hiện tại từ API. Lịch sử chỉ dùng để hiển thị trên trình duyệt, mỗi lần gửi chỉ chuyển câu hỏi mới và mã yêu cầu lên máy chủ. Xóa dữ liệu trang web sẽ xóa lịch sử trên trình duyệt đó nhưng không hoàn lượt. Localhost và các URL Preview khác nhau có vùng nhớ riêng.

### Thiết lập môi trường thử nghiệm riêng nếu cần

1. Dùng dự án Supabase thử nghiệm đã có schema website và dữ liệu FAQ mẫu. Áp dụng lần lượt [migration FAQ và hạn mức](../../supabase/migrations/202612180025_rag_faq.sql) và [migration luân phiên khóa Gemini](../../supabase/migrations/202612190026_rag_round_robin.sql) trước khi triển khai website. Không chạy thêm ví dụ SQL cũ trong hướng dẫn học.
2. Tạo `.env.staging.local` ở gốc, đặt `NEXT_PUBLIC_SUPABASE_URL` và `SUPABASE_SECRET_KEY` của staging. Kiểm tra đúng máy chủ trong kết quả lệnh đầu trước khi thêm `--apply`. Lệnh này chỉ cập nhật vector trong bảng `rag_faq_vectors`. Không dùng bản Markdown làm nguồn production.

```bash
python -m rag_chatbot.sync_vectors --env-file .env.staging.local
OMP_NUM_THREADS=4 python -m rag_chatbot.sync_vectors --env-file .env.staging.local --apply
```

3. Kiểm tra lại bằng lệnh đầu, kỳ vọng còn 0 FAQ cần cập nhật. Chạy lại sau khi sửa câu hỏi hoặc sắp xếp. BM25 đọc FAQ hiện hành. Vector cũ bị loại theo phiên bản. Xóa FAQ sẽ xóa cả vector.
4. Khi có Supabase staging, trỏ Vercel Preview tới dự án đó, thiết lập các biến sau rồi build lại. Vercel cần được cấp khóa Gemini riêng vì file Python `rag_chatbot/.env` chỉ dùng ở local.

| Biến                       | Giá trị thử nghiệm                                                                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_RAG_ENABLED` | `true` để mở UI và API. Mặc định tắt. Đổi biến này cần build lại.                                                                                     |
| `RAG_E5_ENABLED`          | `true` để dùng E5 + pgvector. Nếu tắt hoặc tải model lỗi, dùng BM25.                                                                                       |
| `GEMINI_API_KEY`          | Chỉ server. Dùng khóa phát triển cho Preview. Tách khóa production bằng phạm vi môi trường.                                                               |
| `GEMINI_API_KEY_2` | Khóa thứ hai, chỉ dùng ở máy chủ. Hai khóa luân phiên theo số thứ tự gọi Gemini trong ngày. |
| `GEMINI_MODEL`            | Mặc định `gemini-3.1-flash-lite`                                                                                                                                 |
| `RAG_GEMINI_DAILY_LIMIT`  | Mặc định `0` tắt Gemini. Có thể đặt `20` cho thử nghiệm tùy quota thực tế. Đây là trần số lần gọi của ứng dụng, không phải quota Google. |

5. Đăng nhập bằng tài khoản sinh viên, mở nii ngay trên dashboard. Thử nguyên văn một FAQ, một câu diễn đạt lại và một câu không đủ nguồn. Lượt thứ tư cần bị chặn. Mở chi tiết FAQ không phát sinh lượt mới. Kiểm tra tài khoản khác độc lập, chuyển ngày theo giờ Việt Nam, nhiều tab, lỗi model và thời gian khởi động lạnh. Trước khi mở rộng, kiểm tra tải thật trên Preview và chấm tay độ chính xác, trích dẫn, khả năng từ chối.
6. Tắt riêng Gemini bằng hạn mức 0, tắt E5 bằng `RAG_E5_ENABLED=false`, hoặc đặt `NEXT_PUBLIC_RAG_ENABLED=false` và redeploy để trở về Hỏi đáp cũ. Không cần xóa bảng. Bảng lượt lưu UUID yêu cầu theo ngày để chống gửi trùng, không lưu câu hỏi hay hội thoại. Lỗi kết nối sau khi đã nhận yêu cầu có thể khiến lượt vẫn được tính, nhất là khi function bị dừng đột ngột.

Xem [kế hoạch triển khai](KE_HOACH_PRODUCTION.md) để biết các bước tiếp theo.
