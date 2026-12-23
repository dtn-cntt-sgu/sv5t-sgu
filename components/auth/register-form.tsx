"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { isFacultyCatalog, type Faculty } from "@/lib/domain/faculty-catalog";
import {
  Mail,
  MailCheck,
  Check,
  ArrowRight,
  CheckCircle2,
  LoaderCircle,
} from "lucide-react";
import { Brand } from "@/components/brand";

import "./register-form.css";

const MAX_PASSWORD_LENGTH = 21;

export function RegisterForm({
  initialFaculties = [],
}: {
  initialFaculties?: Faculty[];
}) {
  const [faculties, setFaculties] = useState<Faculty[]>(initialFaculties);
  const [catalogLoading, setCatalogLoading] = useState(
    initialFaculties.length === 0,
  );
  const [catalogError, setCatalogError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [majorId, setMajorId] = useState("");
  const [facultyId, setFacultyId] = useState("");
  const [email, setEmail] = useState("");
  const [confirmationEmail, setConfirmationEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{
    type: "error" | "success";
    text: string;
  }>();
  const majors = useMemo(
    () => faculties.find((faculty) => faculty.id === facultyId)?.majors ?? [],
    [faculties, facultyId],
  );

  const retryCatalog = useCallback(() => setAttempt((value) => value + 1), []);
  useEffect(() => {
    if (attempt === 0 && initialFaculties.length) return;
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      if (active) {
        setCatalogLoading(false);
        setCatalogError(
          "Kết nối chậm. Vui lòng thử tải lại danh sách khoa/ngành.",
        );
      }
    }, 15000);
    async function load() {
      setCatalogLoading(true);
      setCatalogError("");
      try {
        const response = await fetch("/api/v1/public/faculties", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error("catalog unavailable");
        const result = await response.json();
        if (!isFacultyCatalog(result.data)) throw new Error("Invalid catalog");
        const data = result.data;
        if (active && !controller.signal.aborted) {
          setFaculties(data);
          setFacultyId("");
          setMajorId("");
        }
      } catch {
        if (active && !controller.signal.aborted) {
          setFaculties([]);
          setCatalogError(
            "Chưa tải được danh sách khoa/ngành. Vui lòng thử lại.",
          );
        }
      } finally {
        clearTimeout(timer);
        if (active && !controller.signal.aborted) setCatalogLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [attempt, initialFaculties.length]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      catalogLoading ||
      !faculties.some((f) => f.id === facultyId) ||
      !majors.some((m) => m.id === majorId)
    ) {
      setMessage({
        type: "error",
        text: "Vui lòng chọn khoa và ngành hợp lệ trước khi đăng ký.",
      });
      return;
    }
    setPending(true);
    setMessage(undefined);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const password = String(form.get("password") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");
    if (
      password.length > MAX_PASSWORD_LENGTH ||
      confirmPassword.length > MAX_PASSWORD_LENGTH
    ) {
      setMessage({
        type: "error",
        text: `Mật khẩu không được dài quá ${MAX_PASSWORD_LENGTH} ký tự.`,
      });
      setPending(false);
      return;
    }
    if (password !== confirmPassword) {
      setMessage({ type: "error", text: "Mật khẩu nhập lại chưa khớp." });
      setPending(false);
      return;
    }
    try {
      const response = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mssv: form.get("mssv"),
          fullName: form.get("fullName"),
          email: form.get("email"),
          password: form.get("password"),
          facultyId: form.get("facultyId"),
          majorId: form.get("majorId"),
          className: form.get("className"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        const requestId = result.error?.requestId;
        const message = result.error?.message ?? "Không thể tạo tài khoản.";
        throw new Error(
          requestId ? `${message} (Mã yêu cầu: ${requestId})` : message,
        );
      }
      if (result.data.emailConfirmationRequired)
        setConfirmationEmail(String(form.get("email")));
      setMessage({
        type: "success",
        text: result.data.emailConfirmationRequired
          ? "Mở liên kết xác nhận trong email gửi đến"
          : "Đăng ký thành công. Bạn có thể đăng nhập ngay.",
      });
      formElement.reset();
      setEmail("");
      setFacultyId("");
      setMajorId("");
    } catch (error) {
      setMessage({
        type: "error",
        text:
          error instanceof Error ? error.message : "Không thể tạo tài khoản.",
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="register-page">
      <aside className="register-intro">
        <Brand />
        <div className="signup-guide">
          <div className="signup-art" aria-hidden="true" />
          <h1>
            Bắt đầu hành trình <span>Sinh viên 5 Tốt</span>
          </h1>
          <ol aria-label="Các bước đăng ký">
            {["Thông tin sinh viên", "Xác thực email", "Tạo hồ sơ"].map(
              (title, index) => {
                const step =
                  message?.type !== "success" ? 0 : confirmationEmail ? 1 : 2;
                return (
                  <li
                    key={title}
                    aria-current={index === step ? "step" : undefined}
                  >
                    <span>
                      {index < step ? <Check size={18} /> : index + 1}
                    </span>
                    {title}
                  </li>
                );
              },
            )}
          </ol>
        </div>
      </aside>
      <section className="signup-panel">
        <div className="signup-login">
          <span>Đã có tài khoản?</span> <Link href="/login">Đăng nhập</Link>
        </div>
        {message?.type === "success" ? (
          <div className="signup-complete" role="status">
            {confirmationEmail ? (
              <MailCheck size={48} />
            ) : (
              <CheckCircle2 size={48} />
            )}
            <h2>
              {confirmationEmail ? "Kiểm tra email" : "Tài khoản đã sẵn sàng"}
            </h2>
            <p>
              {message.text} <strong>{confirmationEmail}</strong>
            </p>
            {confirmationEmail && (
              <p>Nếu chưa thấy thư, hãy kiểm tra thư mục thư rác.</p>
            )}
            <Link className="button button-primary" href="/login">
              Đến trang đăng nhập <ArrowRight size={18} />
            </Link>
          </div>
        ) : (
          <form className="register-form" onSubmit={submit}>
            <div className="form-title">
              <h2>Tạo tài khoản sinh viên</h2>
              <p>Điền đầy đủ thông tin theo hồ sơ sinh viên của bạn.</p>
            </div>
            <div className="form-grid">
              <div className="signup-email">
                <label htmlFor="signup-email">
                  <Mail size={20} /> Email nhận liên kết xác thực
                </label>
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  placeholder="ten@gmail.com"
                  aria-describedby="email-hint"
                  value={email}
                  readOnly={pending}
                  onChange={(event) => setEmail(event.target.value)}
                />
                <small id="email-hint">
                  <b>Kiểm tra kỹ email.</b> Bạn sẽ dùng địa chỉ này để xác thực
                  tài khoản và đặt lại mật khẩu.
                </small>
              </div>
              <label>
                <span>Mã số sinh viên</span>
                <input
                  name="mssv"
                  required
                  minLength={5}
                  maxLength={20}
                  placeholder="VD: 3124410001"
                />
              </label>
              <label>
                <span>Họ và tên</span>
                <input
                  name="fullName"
                  required
                  minLength={2}
                  maxLength={100}
                  placeholder="Nguyễn Văn An"
                />
              </label>
              <div className="signup-study">
                <label>
                  <span>Khoa</span>
                  <select
                    name="facultyId"
                    required
                    value={facultyId}
                    disabled={catalogLoading || !faculties.length}
                    onChange={(event) => {
                      setFacultyId(event.target.value);
                      setMajorId("");
                    }}
                  >
                    <option value="">
                      {catalogLoading
                        ? "Đang tải danh sách khoa…"
                        : "Chọn khoa"}
                    </option>
                    {faculties.map((faculty) => (
                      <option
                        key={faculty.id}
                        value={faculty.id}
                        disabled={!faculty.id}
                      >
                        {faculty.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Ngành</span>
                  <select
                    name="majorId"
                    value={majorId}
                    onChange={(event) => setMajorId(event.target.value)}
                    required
                    disabled={!majors.length}
                  >
                    <option value="">Chọn ngành</option>
                    {majors.map((major) => (
                      <option key={major.id} value={major.id}>
                        {major.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Lớp</span>
                  <input
                    name="className"
                    required
                    minLength={2}
                    maxLength={50}
                    placeholder="VD: DCT1241"
                  />
                </label>
              </div>
              <label>
                <span>Mật khẩu</span>
                <input
                  name="password"
                  type="password"
                  required
                  minLength={10}
                  maxLength={MAX_PASSWORD_LENGTH}
                  autoComplete="new-password"
                  placeholder="10–21 ký tự"
                />
              </label>
              <label>
                <span>Nhập lại mật khẩu</span>
                <input
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={10}
                  maxLength={MAX_PASSWORD_LENGTH}
                  autoComplete="new-password"
                  placeholder="Nhập lại mật khẩu"
                />
              </label>
            </div>
            {email && (
              <p className="signup-review">
                Gửi liên kết xác thực đến <strong>{email}</strong>{" "}
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById("signup-email")?.focus()
                  }
                >
                  Sửa
                </button>
              </p>
            )}
            <label className="checkbox consent">
              <input type="checkbox" required />
              <span>
                Tôi xác nhận thông tin trên là chính xác và đồng ý với quy định
                xử lý dữ liệu của chương trình.
              </span>
            </label>
            {message && (
              <p className="form-message error" role="alert">
                {message.text}
              </p>
            )}
            <button
              className="button button-primary register-submit"
              disabled={pending || catalogLoading || !facultyId || !majorId}
            >
              {pending ? (
                <>
                  <LoaderCircle className="spin" size={18} /> Đang tạo tài khoản
                </>
              ) : (
                <>
                  Tạo tài khoản <ArrowRight size={18} />
                </>
              )}
            </button>
            {catalogError && (
              <div className="form-message error" role="alert">
                <p>{catalogError}</p>
                <button
                  type="button"
                  className="button button-outline"
                  onClick={retryCatalog}
                  disabled={catalogLoading}
                >
                  Thử tải lại danh sách
                </button>
              </div>
            )}
            {facultyId && !majors.length && (
              <p role="status">
                Khoa này chưa có ngành để đăng ký. Vui lòng liên hệ quản trị
                viên cập nhật danh mục.
              </p>
            )}
          </form>
        )}
      </section>
    </main>
  );
}
