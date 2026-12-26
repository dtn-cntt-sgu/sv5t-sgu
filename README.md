# SV5T SGU

Website xét duyệt và quản lý danh hiệu **Sinh viên 5 Tốt**. Repository dùng một ứng dụng Next.js full-stack để dễ triển khai trên Vercel, Supabase cho Auth/Postgres/RLS và Cloudflare R2 private bucket cho minh chứng.

## Architecture and UI application

### Kiến trúc hệ thống

![1798302973579](image/README/1798302973579.png)

### Kiến trúc RAG

![Sơ đồ minh họa quy trình truy xuất tài liệu và tạo câu trả lời của chatbot SV5T](image/README/1798300356748.png)

### UI website

![1798300191695](image/README/1798300191695.png)

![1798300324232](image/README/1798300324232.png)

![1798300295557](image/README/1798300295557.png)

## Trạng thái hiện tại

Foundation đã có:

- UI thống nhất cho guest, sinh viên, manager và admin; dashboard sinh viên.
- Ba cổng đăng nhập `/login`, `/manager/login`, `/admin/login`, đăng ký sinh viên và callback xác thực email.
- Schema, constraints, indexes, trigger đồng bộ Auth, RLS theo khoa và state machine hồ sơ.
- Luồng upload an toàn `presign --> PUT R2 --> HEAD + confirm`, private object, URL 5 phút, key cố định và hard-stop dung lượng ở app-layer.
- API tạo/nộp hồ sơ, danh sách/chi tiết/xét duyệt theo khoa, thống kê và kiểm tra R2 usage.

## Chạy local

Yêu cầu Node.js 20.19+ và npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Trên Linux, `npm run dev` mặc định dùng Webpack và kiểm tra thay đổi tệp mỗi 1,2 giây để tránh lỗi `ENOSPC` khi hết lượt theo dõi inotify. Nếu máy còn đủ lượt theo dõi, bạn có thể chọn Turbopack bằng `npm run dev -- --turbopack`.

Ứng dụng chạy tại `http://localhost:3000`. Kiểm tra toàn bộ trước khi push:

```bash
npm run check
```

## Cấu trúc source

```text
app/                         Route, page và REST API v1
components/                  UI dùng lại giữa các portal
lib/auth/                    Role, session và authorization
lib/config/                  Parse/validate environment
lib/r2/                      Private R2 client, key, presigned URL
lib/supabase/                Browser/server/admin clients
lib/validation/              Data contract Zod
supabase/migrations/         Schema, RLS, transaction/RPC
supabase/seed.sql            Seed
scripts/                     Script
config/                      Cấu hình dịch vụ (outside)
docs/                        Kiến trúc, API và kế hoạch
```

## Quy tắc kiến trúc

- Component UI không được import admin client hoặc R2 credential.
- Route Handler xác thực user trước, kiểm tra scope, rồi mới dùng Supabase secret key cho transaction cần thiết.
- Không tin `role`, `faculty_id`, file size hay MIME từ client; kiểm tra lại bằng profile/RPC/R2 `HEAD`.
- Hồ sơ mới luôn là `DRAFT`; chỉ chuyển `SUBMITTED` khi đủ file. File nộp lại chỉ chuyển `RESUBMITTED` sau khi tất cả file bị yêu cầu đã được thay.
- Manager khoa không bao giờ nhận dữ liệu khoa khác, kể cả khi tự sửa query/URL.
- Mọi thao tác nhạy cảm phải có audit snapshot; không cascade xóa audit theo tài khoản người thực hiện.

Xem [hướng dẫn thiết lập từng bước](docs/SETUP.md), [kiến trúc và quyết định kỹ thuật](docs/ARCHITECTURE.md), [hợp đồng API](docs/API.md), [kế hoạch triển khai/giao việc](docs/ROADMAP.md) và [hướng dẫn đóng góp](CONTRIBUTING.md).

## Đổi email tài khoản trong trang quản trị

Trước khi triển khai API đổi email, áp dụng migration `supabase/migrations/202610290024_admin_email_availability.sql` trong Supabase SQL Editor (sau migration `202609220018_sync_auth_email.sql`). Migration chỉ thêm RPC kiểm tra, không thay đổi email hoặc xóa tài khoản. RPC chỉ cho `service_role` thực thi và kiểm tra cả `auth.users` lẫn `public.users`, bao gồm tài khoản Auth chưa hoàn tất đăng ký/chưa có hồ sơ.

- Email đã thuộc tài khoản khác trả `409 EMAIL_EXISTS`. Không tự xóa hoặc gộp tài khoản để lấy lại email. Kiểm tra tài khoản sở hữu email trong **Supabase → Authentication → Users** và xác minh chủ tài khoản trước khi xử lý dữ liệu.
- Supabase Auth có thể bọc lỗi SQL `23505`/`users_email_partial_key` thành HTTP 500 `unexpected_failure`; SDK có thể trả lỗi không có `code`. API kiểm tra trước cập nhật và kiểm tra lại sau lỗi Auth để nhận diện cả trường hợp yêu cầu đồng thời. Các lỗi không liên quan vẫn được ghi nhận là lỗi máy chủ.
- Trigger migration 018 vẫn đồng bộ email Auth và hồ sơ trong cùng transaction. API kiểm tra lại hồ sơ trước khi báo thành công. Thiếu RPC/quyền/schema trả 503; mã yêu cầu nằm trong phản hồi API để đối chiếu log `[ADMIN_USER_EMAIL]` theo `requestId` và `stage`.

Kiểm thử hồi quy: `npm run test:admin-email` (Postgres cục bộ qua PGlite và route với Auth giả lập; không thay đổi dữ liệu production).

## Xuất ZIP và giải phóng dung lượng

Tốt nhất sau mỗi đợt xét duyệt, nên xuất toàn bộ dữ liệu của đợt đó và xóa dữ liệu của nó trên R2 và Supabase (chỉ lưu thống kê). Vì dung lượng R2 giới hạn.
Tuy nhiên, có một vấn đề là mỗi khi xuất file zip thì phải lưu file zip đó trên R2 nên sẽ tốn thêm 1 phần dung lượng

--> Do vậy, mỗi lần xuất, vừa thực hiện thao tác xóa trên web và thực hiện (thủ công) cả thao tác xóa file zip đó trên R2

## Thông báo từ Chủ tịch đến sinh viên

Chạy `supabase/migrations/202609300020_student_notifications.sql` trong Supabase SQL Editor sau các migration hiện có (bao gồm `202609300019`). Migration tạo bảng thông báo, trạng thái đọc riêng, RPC có kiểm tra quyền và cấu hình Realtime.

- Chủ tịch (`SCHOOL_PRESIDENT`): vào **Thông báo sinh viên** (`/manager/notifications`). Bên trái soạn tiêu đề/nội dung và xem trước; bên phải xem lịch sử đã gửi, mới nhất trước. Chỉ tài khoản Chủ tịch đang hoạt động có quyền gửi.
- Nội dung chỉ là văn bản, hỗ trợ tiêu đề đoạn, in đậm, in nghiêng, danh sách và xuống dòng. Không xử lý HTML, ảnh hay tệp đính kèm. Giới hạn tiêu đề 160 ký tự, nội dung 10.000 ký tự.
- Sinh viên: vào **Thông báo** (`/dashboard/notifications`) hoặc nhấn chuông trên header. Chuông hiển thị số chưa đọc và rung liên tục khi còn thông báo chưa đọc; chế độ giảm chuyển động của thiết bị sẽ tắt hiệu ứng rung.
- Mở một thông báo mới đánh dấu thông báo đó đã đọc. Trạng thái được lưu theo tài khoản, đồng bộ giữa các tab/thiết bị bằng Realtime; tự cập nhật lại mỗi 30 giây và khi quay lại tab/kết nối mạng.
- Mọi sinh viên đang hoạt động sau khi đăng nhập đều xem được lịch sử thông báo, kể cả tài khoản tạo sau ngày gửi. Không gửi email/push ngoài ứng dụng.
- Gửi lại cùng một yêu cầu không tạo bản sao. Thao tác gửi được ghi audit trong cùng transaction.

Kiểm thử database cục bộ: `node --test scripts/tests/notifications.test.mjs`.

## Hỏi đáp giữa sinh viên và Chủ tịch

Chạy `supabase/migrations/202610010021_questions_and_answers.sql` trong Supabase SQL Editor sau các migration hiện có để kích hoạt chức năng.

- Sinh viên: **Hỏi đáp** (`/dashboard/qa`). Bên trái là câu hỏi chung dạng đóng/mở; bên phải gửi câu hỏi riêng và xem lịch sử trả lời.
- Chủ tịch (`SCHOOL_PRESIDENT`): **Hỏi đáp** (`/manager/qa`). Có thể thêm, sửa, xóa (có xác nhận) và đổi thứ tự câu hỏi chung bằng nút lên/xuống. Danh sách câu hỏi riêng có bộ lọc chờ trả lời/đã trả lời/tất cả và phân trang 20 câu.
- Mỗi sinh viên chỉ có tối đa một câu hỏi chưa được trả lời. Database kiểm tra giới hạn này bằng khóa transaction và unique index, kể cả khi gửi từ nhiều tab. Sau khi Chủ tịch trả lời, sinh viên có thể hỏi tiếp.
- Câu hỏi chung được chia sẻ cho sinh viên đã đăng nhập và Chủ tịch. Trao đổi cá nhân chỉ người hỏi và Chủ tịch được đọc; quản lý khoa và quản trị viên không được truy cập.
- Nội dung là văn bản thuần, giữ xuống dòng. Câu hỏi chung tối đa 240 ký tự, câu hỏi riêng 3.000 ký tự, câu trả lời 5.000 ký tự. Không hỗ trợ tệp đính kèm.
- Trang đang mở cập nhật qua Supabase Realtime, có đồng bộ lại mỗi 30 giây và khi quay lại tab/kết nối mạng. Không tự chuyển câu hỏi riêng thành câu hỏi chung.
- Các thao tác quản lý FAQ/trả lời đều có audit. Câu trả lời riêng sau khi gửi được giữ nguyên; gửi lại cùng yêu cầu không tạo thêm câu hỏi hoặc câu trả lời.

Kiểm thử database cục bộ: `node --test scripts/tests/qa.test.mjs`.

## Quản lý danh sách đăng kí tham gia

Cổng quản lý dùng layout chung tại `app/manager/(workspace)/layout.tsx`; thông tin tài khoản được xác thực và lấy từ server ngay lần mở đầu, rồi giữ trong context khi chuyển giữa các mục menu. Các đường dẫn `/manager/...` vẫn giữ nguyên. Khi quay lại tab hoặc cập nhật hồ sơ cá nhân, context tải lại thông tin nhưng giữ menu trong lúc chờ; mất phiên hoặc bị từ chối quyền sẽ xóa thông tin cũ. Trang `/manager/login` nằm ngoài layout này.

- Chỉ Chủ tịch (`SCHOOL_PRESIDENT`) đang hoạt động được vào **Danh sách đăng kí** (`/manager/participation`), đọc danh sách, xuất Excel và reset. Quyền được kiểm tra ở trang, API và RPC trong database.
- Bên trái là bảng cuộn toàn bộ sinh viên đã đăng kí từ header, không phân trang; tìm kiếm không phân biệt dấu theo họ tên, MSSV, lớp, khoa/ngành, email, số điện thoại và lọc theo khoa. Danh sách tự cập nhật qua bộ đếm Realtime và đồng bộ lại mỗi 30 giây/khi quay lại tab.
- Bên phải xuất Excel `.xlsx` gồm toàn bộ danh sách (không phụ thuộc bộ lọc), giữ số 0 đầu MSSV/số điện thoại và hiển thị thời gian Việt Nam.
- Reset qua hai bước: nhập đúng `xacnhanresetdanhsachdangki` và bấm **Xác nhận bước 1**, rồi bấm **Xác nhận xóa toàn bộ danh sách**. Database cấp mã xác nhận riêng cho người thao tác, hiệu lực 5 phút. Bước đầu không xóa dữ liệu; hủy sẽ đóng luồng xác nhận.
- Reset chỉ xóa lượt đăng kí, cập nhật bộ đếm và ghi audit trong cùng transaction. Hồ sơ xét duyệt/tài khoản được giữ nguyên; sinh viên có thể đăng kí lại. Gửi lại cùng yêu cầu sau lỗi mạng không xóa lượt đăng kí phát sinh sau lần reset đầu.

Kiểm thử database cục bộ: `node --test scripts/tests/participation-management.test.mjs`.

### Xử lý lỗi khi mở danh sách đăng kí

- `PGRST202`: PostgREST chưa tìm thấy RPC hoặc chữ ký hàm trong schema cache. Kiểm tra đúng Supabase project và đã áp dụng migration `202610100022`. Nếu các API sau đó trả 200 thì RPC đã sẵn sàng; không chạy lại migration tạo bảng chỉ vì các dòng lỗi cũ còn trong terminal.
- Khi lỗi còn lặp lại, chạy `supabase/maintenance/check_participation_rpc.sql` trong SQL Editor để kiểm tra bảng, trigger, chữ ký/tham số, quyền thực thi và yêu cầu tải lại schema cache. Script không xóa dữ liệu. API danh sách, Excel và cả hai bước reset trả `503` với mã yêu cầu khi thiếu RPC hoặc gặp lỗi phổ biến về schema/quyền. Giao diện reset hiển thị mã yêu cầu; đối chiếu mã đó với Vercel Function Logs (`stage: reset_participation_registrations`) để xem lỗi SQL cụ thể.
- Mã SQL `21000` với thông điệp `DELETE requires a WHERE clause`: áp dụng migration `202610170023_fix_participation_reset_delete.sql`. Migration thay RPC để xóa theo khóa chính `user_id` vốn luôn khác `NULL`, nên vẫn reset toàn bộ lượt đăng kí và cập nhật bộ đếm/audit trong cùng transaction.
- Hydration warning có `bis_skin_checked`, `bis_register`, `__processed_*` cùng lỗi `M_ID` tại `chrome-extension://eppiocemhmnlbhjplcgkofciiegomcon/...`: log chỉ ra extension **Urban VPN Proxy** can thiệp vào DOM và phát sinh lỗi trong chính mã extension. Vào `chrome://extensions`, đối chiếu ID trên, tắt extension rồi tải lại trang. Có thể kiểm tra bằng một profile Chrome mới không có extension hoặc cửa sổ ẩn danh đã tắt quyền chạy extension. Nếu vẫn còn cảnh báo, kiểm tra extension khác cũng đang chèn các thuộc tính này.
- Giữ kiểm tra hydration của React hoạt động để phát hiện lỗi ứng dụng. `suppressHydrationWarning` chỉ có tác dụng một cấp và không sửa được lỗi JavaScript `M_ID` trong extension.

Tài liệu đối chiếu: [PostgREST errors](https://docs.postgrest.org/en/stable/references/errors.html), [schema cache reload](https://docs.postgrest.org/en/stable/references/schema_cache.html), [Next.js hydration](https://nextjs.org/docs/messages/react-hydration-error), [Urban VPN Proxy và ID extension](https://chromewebstore.google.com/detail/urban-vpn-proxy/eppiocemhmnlbhjplcgkofciiegomcon).
