# Từ 49 FAQ đến chatbot Sinh viên 5 tốt

**Chọn cho bản thử đầu tiên** — BM25 có chủ đề, hiển thị tối đa ba câu hỏi để sinh viên chọn và đọc nguyên văn. Nếu đã có máy chạy Python thường trực, thử thêm E5 kết hợp BM25. Khi có công văn, lưu embedding trong Postgres của dự án hiện tại. Vẫn cần một nơi chạy model để nhúng truy vấn.

## Chạy lại

Mở [pipeline.ipynb](../pipeline.ipynb), chọn kernel `conda_nii_ragagentic` rồi chạy từ đầu. Bản này dùng E5 kết hợp BM25. Đổi `query` ở bước 3 và chạy lại bước 3–4. Khi chưa khớp chính xác, FAQ đầu tiên chỉ là gợi ý. Đặt `selected` bằng số FAQ khác trong danh sách để đọc nguồn đó. Có thể bật Gemini bằng `model=GEMINI_MODEL`. Khởi động lại kernel sau khi sửa module Python.

Từ thư mục gốc dự án, trong môi trường đã có trên máy này:

```bash
conda activate conda_nii_ragagentic
python -m unittest -v rag_chatbot.pipeline_test.test_retrieval
python -m rag_chatbot.benchmark --latency 147
OMP_NUM_THREADS=4 python -m rag_chatbot.benchmark --models e5 --latency 147 --output results.json
python -m rag_chatbot.challenge
OMP_NUM_THREADS=4 python -m rag_chatbot.challenge e5
python -m rag_chatbot.benchmark --models nomic-raw nomic bge-m3
```

- Bản BM25 dùng Python 3.11, numpy 2.4.6 và rank-bm25 0.2.2 trong môi trường đã thử. E5 dùng sentence-transformers 5.5.1 và bản `intfloat/multilingual-e5-small` trong cache Hugging Face, chạy CPU, không tự tải. Ollama dùng thư viện Python 0.6.5, máy chủ local cổng 11434, model `nomic-embed-text` và `bge-m3`.
- [faq_data.py](../faq_data.py) mặc định đọc `rag_chatbot/raw_data/FAQ_no_count.md`. Để thử snapshot mới do script export sinh ra, dùng `Index(load_faqs(root / "rag_chatbot/shared-faqs.md"), focused=True)` trong notebook. Không gộp thêm bản sao FAQ. Bộ nhãn cũ chỉ dùng với snapshot 49 câu. Khi cập nhật dữ liệu, đối soát theo UUID trước khi chấm.
- [benchmark.py](../benchmark.py) xuất JSON chứa câu truy vấn, nhãn, top 3 và hạng đúng khi dùng `--output`. Chỉ dùng dữ liệu mô phỏng ở đây. `nii_notes/` bị Git bỏ qua. Nếu đưa lên repo, tách mã ra thư mục riêng và giữ snapshot, kết quả, .env ngoài Git.

## Chẩn đoán và sửa

1. **FAQ là một đơn vị trả lời.** Giữ cặp hỏi–đáp nguyên vẹn và metadata, không cắt theo số ký tự. Bản cũ hạ chữ thường toàn file, `continue` khi thiếu nhãn và chuẩn hóa truy vấn khác nhau giữa ô demo và ô so sánh. Bản mới bảo toàn văn bản để trích nguồn, gỡ escape Markdown và kiểm tra số lượng, UUID trùng, nhãn lệch. Khi dùng ID ổn định, vị trí chỉ còn để hiển thị.
2. **Phân biệt các ý định dễ nhầm.** “Tiêu chí hội nhập” là FAQ 38 về cả ba phần. “Hoạt động hội nhập” là FAQ 48. FAQ 6 nói thành tích bổ sung, FAQ 8 liệt kê điều kiện bắt buộc của SV5T tiêu biểu. [topics.json](../topics.json) thêm tiêu đề tìm kiếm cho 9 mục, gắn với UUID và version. Khi quản trị viên sửa hoặc di chuyển FAQ, kiểm tra lại tiêu đề vì version có thể tăng. Không dùng tiêu đề tự bổ sung làm căn cứ trả lời.
3. **Giảm nhiễu.** Trong phạm vi FAQ này, lược cụm chung “Sinh viên 5 tốt”, giữ “tiêu biểu”, mở rộng GPA, NCKH, CLB... Áp dụng cho truy vấn và câu hỏi trong kho. BM25 dùng tiếng Việt không dấu, từng từ và cặp từ liền nhau. Phiên bản có chủ đề cộng thêm 0,25 lần điểm BM25 của đáp án. Tên `bm25+` trong script chỉ cấu hình đã chỉnh này, thuật toán nền là BM25Okapi.
4. **Đo từng model đúng cách.** Nomic thô mô phỏng notebook, Nomic có [tiền tố tìm kiếm](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5) dùng `search_query:` và `search_document:`. [BGE-M3](https://huggingface.co/BAAI/bge-m3) không cần tiền tố. [E5](https://huggingface.co/intfloat/multilingual-e5-small/blob/main/README.md) dùng `query: ` hai phía khi ghép các câu hỏi tương đương, dùng `passage: ` cho tài liệu hỏi–đáp đầy đủ. Chuẩn hóa độ dài vector rồi tính tích vô hướng. Hybrid cộng 1/(10 + hạng) trên tối đa 10 ứng viên có điểm dương mỗi nhánh, hạng bắt đầu từ 1. Không dùng cosine hay điểm kết hợp như xác suất.
5. **Tách tìm kiếm khỏi trả lời.** Prompt cũ đề xuất hoạt động bằng tiếng Anh và dùng các biến chưa khởi tạo. V2 bỏ bước sinh tự do ở giai đoạn FAQ. Hàm `suggest()` trả đáp án gốc khi khớp duy nhất sau chuẩn hóa cơ bản. Còn lại hiện gợi ý hoặc báo không tìm thấy. Nên luôn có nút “Không có câu phù hợp” dẫn tới mục Hỏi đáp riêng.

## Kết quả local ngày 18/12/2026

Snapshot ngày 04/12/2026. Dùng 147 câu diễn đạt lại trong [testset.py](../testset.py), mỗi FAQ có 3 câu. Không tính câu hỏi gốc hoặc ba ví dụ notebook vào điểm. Mỗi câu có một nhãn. Top-1 tính đúng ở vị trí đầu, Hit@3 tính đúng ở bất kỳ vị trí nào trong ba kết quả, MRR@3 lấy trung bình điểm 1, 1/2, 1/3 hoặc 0.

| Cấu hình                              |  Top-1 |  Hit@3 |  MRR@3 |
| --------------------------------------- | -----: | -----: | -----: |
| Nomic thô, câu hỏi                   | 46,26% | 64,63% | 0,5465 |
| Nomic thô, hỏi và đáp              | 44,22% | 70,75% | 0,5624 |
| Nomic có tiền tố, câu hỏi          | 42,86% | 60,54% | 0,5091 |
| Nomic có tiền tố, hỏi và đáp     | 48,30% | 68,03% | 0,5714 |
| BGE-M3, câu hỏi                       | 65,31% | 76,19% | 0,7041 |
| BGE-M3, hỏi và đáp                  | 71,43% | 81,63% | 0,7596 |
| E5, câu hỏi                           | 68,03% | 80,95% | 0,7392 |
| E5, hỏi và đáp                      | 71,43% | 83,67% | 0,7732 |
| BM25, câu hỏi                         | 70,75% | 85,71% | 0,7732 |
| BM25 có chủ đề và đáp án        | 80,27% | 98,64% | 0,8878 |
| E5 có chủ đề                        | 86,39% | 98,64% | 0,9240 |
| BGE-M3 có chủ đề + BM25 đã chỉnh | 85,71% |   100% | 0,9252 |
| E5 có chủ đề + BM25 đã chỉnh     | 87,07% |   100% | 0,9320 |

Đã xem lỗi để chọn từ viết tắt và tiêu đề trên tập này. Đây là điểm phát triển. E5 hybrid xếp sai đầu danh sách ở 19/147 câu. Ví dụ “bao giờ mở cổng nộp hồ sơ” xếp cách nộp trước thời gian mở cổng. Hai cấu hình hybrid chỉ hơn kém nhau 2 câu top-1.

Đo lần lượt 147 truy vấn đơn trên CPU Core Ultra 5 125H, sau khởi động, index nằm trong RAM. BM25 đã chỉnh có p50/p95 là 0,78/1,06 ms. E5 hybrid có p50/p95 là 31,28/47,26 ms với 4 luồng OMP. Số đo gồm nhúng câu hỏi nếu có, tìm và xếp hạng, chưa gồm mạng, xác thực, DB, nạp model hoặc sinh câu trả lời. Chấm hạng dùng batch, có thể chênh nhẹ với truy vấn đơn.

### Kiểm tra riêng trước khi quyết định

[challenge.py](../challenge.py) có 20 câu mô phỏng mới, gồm không dấu, viết tắt, câu nêu tình huống và cách nói đời thường. Chạy sau khi chỉnh thuật toán. BM25 đúng đầu 14/20 và có mặt trong top 3 ở 18/20. E5 hybrid tương ứng 14/20 và 19/20. Cả hai bỏ sót “Bằng Anh văn cũ quá date dùng được chứ?”. Đây là câu mơ hồ về loại chứng chỉ, nên hỏi lại có phải B1. Tập nhỏ này chưa đủ để khẳng định E5 hơn trên người dùng thật.

Cả 8 câu thiếu thông tin, cá nhân hoặc ngoài phạm vi đều **vẫn nhận gợi ý**. Không câu nào được tự trả lời do quy tắc khớp trực tiếp. Quy tắc này cũng không tự trả lời 147 câu diễn đạt lại. Muốn tự động trả lời rộng hơn, cần chấm thêm khả năng từ chối.

| Truy vấn thử                                       | Nguồn đứng đầu ở cả hai bản đã chỉnh | Giới hạn khi trả lời                                                                         |
| ---------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Thời gian nào bắt đầu đăng kí danh hiệu?    | FAQ 2                                           | Chỉ có kênh thông báo, chưa có ngày cụ thể.                                            |
| Về tiêu chí hội nhập, em cần đạt những gì? | FAQ 38                                          | Nêu ba phần và yêu cầu tối thiểu mỗi phần. Đọc thêm 39, 44, 48 để nêu chi tiết.  |
| Mình cần nộp những hồ sơ gì?                  | FAQ 10                                          | Chỉ có hình thức nộp. FAQ 12 mô tả minh chứng. Chưa có danh mục giấy tờ đầy đủ. |

Ví dụ trả lời câu cuối dựa trên FAQ 10: “FAQ hiện chỉ hướng dẫn khai hồ sơ trực tuyến và nộp về Liên Chi hội Sinh viên khoa. Danh mục giấy tờ chưa được liệt kê. Bạn xem thông báo của Hội Sinh viên trường để lấy biểu mẫu của đợt xét nhé.”

### Cách chấm lần tiếp theo

- Thu câu hỏi đã loại dữ liệu cá nhân theo quy trình được phép, hoặc nhờ sinh viên viết câu độc lập. Gắn nhãn theo `faq_id` hoặc `document_id + page + section`, cho phép nhiều nguồn đúng. Tách theo nhóm cách diễn đạt, giữ riêng tập cuối và khóa cấu hình trước khi chạy. Không nhúng các câu kiểm tra vào index.
- Phân biệt khớp một nguồn, cần đủ nhiều nguồn, hỏi mơ hồ và không có đáp án. Với câu nhiều ý, đo tỉ lệ tìm đủ mọi nguồn cần thiết. Chấm thủ công đáp án theo từng nhận định, đặc biệt con số, năm học, ngoại lệ và trích dẫn. Tính tỉ lệ trả lời sai trên câu cần từ chối, độ chính xác trong các câu tự trả lời và tỉ lệ tự trả lời trên toàn tập.
- Nếu thêm LLM, chỉ truyền nguồn còn hiệu lực đã được phép đọc, coi nội dung tài liệu là dữ liệu. Yêu cầu trả lời tiếng Việt, gắn mã nguồn cho mỗi ý, nêu rõ phần thiếu và hỏi lại khi mơ hồ. Kiểm tra mã trích dẫn thuộc tập truy xuất. Chạy lại bộ câu thiếu nguồn và kiểm tra người thật trước khi mở rộng. Chỉ thử reranker khi lỗi tập trung ở top-1 dù nguồn đã lọt top 3.

## Đưa lên website theo hai giai đoạn

### Giai đoạn 1 — FAQ và hạn mức

500 người × 3 câu = tối đa 1.500 truy vấn/ngày, 45.000 trong 30 ngày. Trung bình nếu chia đều chỉ khoảng 0,017 truy vấn/giây. Giờ mở đăng ký có thể dồn tải. Thử 5, 10 rồi 20 yêu cầu đồng thời trên staging, đo p50/p95 toàn tuyến, tỉ lệ timeout, phản hồi 429 và chi phí mỗi câu. Máy chạy model, số token và thời gian khởi động cần dự toán riêng.

1. Thêm `POST /api/v1/qa/chat` theo mẫu [route Hỏi đáp](../../../app/api/v1/qa/route.ts). Dùng `requireUser(["STUDENT", "SCHOOL_PRESIDENT"])` nếu giữ quyền đọc FAQ hiện tại. Xác thực dữ liệu đầu vào, giới hạn độ dài, lấy ID từ phiên. Trả `Cache-Control: private, no-store`. Không đưa dữ liệu FAQ lên đường dẫn public.
2. Tính lượt cho một câu hỏi hợp lệ trước khi gọi model. Xem một nguồn từ danh sách không tốn thêm lượt. Trả 429 khi hết lượt, 503 nếu không kiểm tra được hạn mức. Không tự gửi lại khi timeout nếu chưa có cơ chế chống tính trùng. Với sản phẩm thực, dùng request ID duy nhất theo người dùng để xử lý thử lại, ghi nhận và hoàn lượt lỗi máy chủ trong giao dịch. Kiểm thử nhiều tab đồng thời và lúc sang ngày mới.
3. Lấy nội dung từ `public.qa_faqs` theo quyền người dùng. Không nhúng `public.qa_questions`, hồ sơ hoặc toàn bộ kết quả RPC `qa_page` vì có dữ liệu riêng. Nếu dùng Python, chạy dịch vụ nội bộ chỉ nhận request từ backend, nạp index một lần và cập nhật theo thay đổi dữ liệu. Nếu chỉ có Next.js, chuyển cách tính BM25 sang TypeScript và chạy đối chiếu top 3 trước khi thay thế. Đọc lại nguồn theo ID và version bằng phiên người dùng trước khi trả về để tránh hiển thị mục đã xóa hoặc sửa.
4. Chỉ ghi log thời gian, cấu hình, ID nguồn và phản hồi hữu ích/không hữu ích khi cần. Giữ khóa server trong backend. [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) và [phân quyền FAQ hiện tại](../../../supabase/migrations/202610010021_questions_and_answers.sql) là cơ sở kiểm tra truy cập.

Ví dụ SQL **để kiểm thử trên staging**, chưa chạy và chưa tạo migration. RPC chỉ cho backend có `service_role`, nhận ID do `requireUser` xác thực. Ví dụ tính lượt ngay khi nhận yêu cầu, chưa chống retry hoặc hoàn lượt. Dùng [UPSERT nguyên tử của Postgres](https://www.postgresql.org/docs/current/sql-insert.html) để hai tab không thể cùng lấy lượt thứ ba.

```sql
begin;
create table public.rag_daily_usage (
  user_id uuid not null references public.users(id) on delete cascade,
  local_day date not null,
  used smallint not null check (used between 1 and 3),
  primary key (user_id, local_day)
);
alter table public.rag_daily_usage enable row level security;
revoke all on public.rag_daily_usage from public, anon, authenticated;
grant select, insert, update on public.rag_daily_usage to service_role;

create function public.rag_take_turn(p_user_id uuid)
returns boolean language sql security invoker set search_path = '' as $$
  with taken as (
    insert into public.rag_daily_usage as u (user_id, local_day, used)
    values (p_user_id, (now() at time zone 'Asia/Ho_Chi_Minh')::date, 1)
    on conflict (user_id, local_day) do update
      set used = u.used + 1 where u.used < 3
    returning 1
  )
  select exists (select 1 from taken);
$$;
revoke all on function public.rag_take_turn(uuid) from public, anon, authenticated;
grant execute on function public.rag_take_turn(uuid) to service_role;
commit;
```

Chỉ dùng [admin client phía server](../../../lib/supabase/admin.ts) cho RPC hạn mức. Đặt lịch dọn các ngày cũ theo thời gian lưu cần thiết. Test staging bằng 10 yêu cầu đồng thời cùng ID chưa dùng lượt, kỳ vọng đúng 3 lượt thành công, 7 phản hồi 429. Kiểm tra thêm tài khoản khác không bị ảnh hưởng, khách chưa đăng nhập bị từ chối và ngày mới ở Việt Nam có lại 3 lượt.

### Giai đoạn 2 — tối đa 5 công văn, mỗi file 10 trang

Dùng [pgvector trên Supabase](https://supabase.com/docs/guides/ai/vector-columns) trong dự án hiện có. [Gói Free](https://supabase.com/pricing) tại thời điểm kiểm tra có 500 MB database mỗi dự án, 5 GB egress và có thể tạm dừng sau một tuần không hoạt động. Kiểm tra dung lượng toàn website qua RPC hiện có `database_size_bytes()` ở backend. Nếu có 300 đoạn, phần số thực float32 cho E5 là 300 × 384 × 4 = 460.800 byte, khoảng 0,46 MB. BGE-M3 1.024 chiều tương ứng khoảng 1,23 MB. Đây là ví dụ, chưa tính văn bản, metadata, chi phí lưu hàng, log và chỉ mục. Chưa cần vận hành VectorDB riêng.

- Tách theo điều, khoản và tiêu đề. Thử 250–400 token theo tokenizer E5 cho mỗi đoạn, chồng 30–50 token khi buộc phải cắt đoạn dài. Kiểm tra cả tiêu đề và tiền tố trong giới hạn 512 token. Giữ ngưỡng điểm, đối tượng và ngoại lệ cùng nhau. Kiểm tra OCR, bảng và số trang của PDF scan.
- Mỗi đoạn lưu `source_id, source_version, section, page_start, page_end, academic_year, effective_from, effective_to, visibility, content, content_hash, embedding_model, preprocessing_version, embedding`. Dùng `extensions.vector(384)` nếu chọn E5. Giữ riêng văn bản nguyên bản và văn bản dùng để tìm. Với công văn dùng `passage: ` cho đoạn và `query: ` cho truy vấn, giữ tên danh hiệu khi có nhiều loại tài liệu. Chỉ nhúng lại nội dung thay đổi, xây lại toàn bộ vector khi đổi model hoặc cách biểu diễn. Chuyển sang phiên bản mới sau khi kiểm tra đủ đoạn, loại nguồn cũ khỏi tìm kiếm.
- Bật RLS cho bảng đoạn, giới hạn ghi cho quy trình ingest và kiểm tra quyền đọc ít nhất như FAQ. Lọc theo quyền, năm, hiệu lực và phiên bản model **trước** khi xếp hạng. Bắt đầu bằng [tìm chính xác trong pgvector](https://github.com/pgvector/pgvector#indexing) với `ORDER BY embedding <=> query_embedding LIMIT 10` trong RPC dùng quyền người gọi. Chỉ thêm HNSW nếu đo thấy cần. Trả ID, nội dung và metadata của kết quả, không tải mọi vector về mỗi lần hỏi.
- Trộn thứ hạng ngữ nghĩa và từ khóa, loại đoạn trùng, giữ nguồn và số trang. Khi FAQ khác công văn, hiển thị chỗ khác biệt để người phụ trách kiểm tra hiệu lực trước khi trả lời chắc chắn. Đo lại trên câu hỏi về công văn, số liệu, nhiều nguồn và khác năm học. Kết quả trên 49 FAQ không đại diện cho PDF.
