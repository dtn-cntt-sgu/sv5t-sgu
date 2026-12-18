# Xuất câu hỏi thường gặp cho RAG Chatbot

`export-shared-faqs.mjs` lấy các câu hỏi và câu trả lời dùng chung từ bảng `public.qa_faqs` trong Supabase và ghi snapshot vào [`shared-faqs.md`](./shared-faqs.md).

```bash
node --env-file=.env.local nii_notes/rag_chatbot/export-shared-faqs.mjs
```

Cần có `NEXT_PUBLIC_SUPABASE_URL` và `SUPABASE_SECRET_KEY` trong `.env.local`. Có thể dùng `SUPABASE_SERVICE_ROLE_KEY` thay cho `SUPABASE_SECRET_KEY`. Khóa này vượt qua RLS, vì vậy chỉ lưu trong `.env.local` và không đưa vào chatbot, file Markdown hoặc Git.

Script chỉ đọc các cột `id`, `question`, `answer`, `position`, `version`, `updated_at` từ `public.qa_faqs`; không đọc `public.qa_questions` (hỏi đáp riêng của sinh viên), thông tin người dùng, hay hồ sơ. Thứ tự câu hỏi theo vị trí quản lý trong trang Hỏi đáp. Chạy lại script sau khi Chủ tịch thêm, sửa, xóa hoặc sắp xếp FAQ để cập nhật snapshot cho bước ingest RAG tiếp theo.

Tệp Markdown chứa nội dung dành cho sinh viên đã đăng nhập. Chủ tịch quản lý FAQ trong cổng SV5T; script này chỉ xuất dữ liệu, không thêm/sửa/xóa trên cơ sở dữ liệu.

## Chạy chatbot local

Mở [pipeline.ipynb](learning/pipeline.ipynb), chọn kernel `conda_nii_ragagentic`, bấm **Run All**. Đổi `query` tại bước 3 rồi chạy lại bước 3–4. Chỉ mục nằm trong RAM, không cần Supabase hay API key.

- [faq_data.py](learning/faq_data.py) đọc Markdown và tách cặp hỏi–đáp. [preprocessing.py](learning/preprocessing.py) chuẩn hóa văn bản và thêm chủ đề.
- [embeddings.py](learning/embeddings.py) nạp E5 từ cache local. [retrieval.py](learning/retrieval.py) kết hợp E5 và BM25.
- [generation.py](learning/generation.py) hiển thị FAQ nguyên văn và có thể tạo bản nháp qua Ollama local với `qwen2.5:0.5b`. [benchmark.py](learning/benchmark.py) chấm tìm kiếm.

Môi trường đã thử có Python 3.11, NumPy, rank-bm25, sentence-transformers, ipykernel và model `intfloat/multilingual-e5-small` đã tải sẵn. Chỉ cần cài thêm thư viện Python `ollama` và chạy Ollama nếu bật bản nháp hoặc so sánh các model Ollama.

Xem [hướng dẫn đánh giá và triển khai](learning/guides/HUONG_DAN.md) để đọc kết quả các thử nghiệm trước.
