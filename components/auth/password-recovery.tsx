"use client";

import { useState, type FormEvent } from "react";
import { isAuthError } from "@supabase/supabase-js";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Check,
  MailCheck,
  CheckCircle2,
  LoaderCircle,
  LockKeyhole,
  Mail,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { createClient } from "@/lib/supabase/client";

import "./password-recovery.css";

type RecoveryMessage = { success: boolean; text: string };

export function ForgotPassword({
  invalidLink = false,
}: {
  invalidLink?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<RecoveryMessage | undefined>(
    invalidLink
      ? {
          success: false,
          text: "Không thể xác minh liên kết. Hãy yêu cầu liên kết mới và mở trên cùng trình duyệt.",
        }
      : undefined,
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(undefined);
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (error) throw error;
      setMessage({
        success: true,
        text: "Đã tiếp nhận yêu cầu. Nếu email đã đăng ký, hãy kiểm tra cả thư mục thư rác.",
      });
    } catch (error) {
      const status = isAuthError(error) ? error.status : undefined;
      setMessage({
        success: false,
        text:
          status === 429
            ? "Bạn đã gửi quá nhiều yêu cầu. Vui lòng chờ rồi thử lại."
            : "Không thể gửi yêu cầu khôi phục. Vui lòng thử lại sau hoặc liên hệ quản trị viên nếu lỗi tiếp diễn.",
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <RecoveryShell step={message?.success ? 2 : 1}>
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-heading">
          <div className="recovery-icon">
            {message?.success ? <MailCheck /> : <Mail />}
          </div>
          <h1>{message?.success ? "Kiểm tra email" : "Quên mật khẩu?"}</h1>
          <p>
            {message?.success
              ? "Mở liên kết trong email trên trình duyệt này để đặt mật khẩu mới."
              : "Nhập địa chỉ email đã đăng ký để nhận liên kết đặt lại mật khẩu."}
          </p>
        </div>
        <label>
          <span>Địa chỉ email</span>
          <div className="input-wrap">
            <Mail size={18} />
            <input
              name="email"
              readOnly={pending}
              onChange={() => setMessage(undefined)}
              type="email"
              autoComplete="email"
              required
              placeholder="ten@sgu.edu.vn"
            />
          </div>
        </label>
        {message && (
          <p
            className={`form-message ${message.success ? "success" : "error"}`}
            role={message.success ? "status" : "alert"}
          >
            {message.success && <CheckCircle2 size={17} />}
            {message.text}
          </p>
        )}
        <button
          className="button button-primary button-full"
          disabled={pending}
        >
          {pending ? (
            <>
              <LoaderCircle className="spin" size={18} /> Đang gửi
            </>
          ) : (
            <>
              {message?.success ? "Gửi lại hướng dẫn" : "Gửi hướng dẫn"}{" "}
              <ArrowRight size={19} />
            </>
          )}
        </button>
        <p className="auth-switch">
          <Link href="/login">
            <ArrowLeft size={13} /> Quay lại đăng nhập
          </Link>
        </p>
      </form>
    </RecoveryShell>
  );
}

export function ResetPassword() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<RecoveryMessage>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(undefined);
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password"));
    if (password !== data.get("confirmPassword")) {
      setMessage({ success: false, text: "Mật khẩu nhập lại chưa khớp." });
      setPending(false);
      return;
    }
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setMessage({
        success: true,
        text: "Đổi mật khẩu thành công. Bạn có thể đăng nhập lại.",
      });
    } catch (error) {
      const code = isAuthError(error) ? error.code : undefined;
      setMessage({
        success: false,
        text:
          code === "same_password"
            ? "Hãy chọn mật khẩu khác mật khẩu hiện tại."
            : code === "weak_password"
              ? "Mật khẩu chưa đủ mạnh. Hãy chọn mật khẩu phức tạp hơn."
              : isAuthError(error) &&
                  (error.status === 401 ||
                    error.name === "AuthSessionMissingError" ||
                    code === "session_not_found")
                ? "Liên kết không hợp lệ hoặc đã hết hạn. Hãy gửi yêu cầu mới."
                : "Không thể cập nhật mật khẩu. Vui lòng thử lại sau.",
      });
    } finally {
      setPending(false);
    }
  }

  if (message?.success)
    return (
      <RecoveryShell step={3}>
        <div className="auth-heading" role="status">
          <div className="recovery-icon">
            <CheckCircle2 />
          </div>
          <h1>Đã đổi mật khẩu</h1>
          <p>Bạn có thể đăng nhập bằng mật khẩu mới.</p>
        </div>
        <Link className="button button-primary button-full" href="/login">
          Đăng nhập ngay <ArrowRight size={19} />
        </Link>
      </RecoveryShell>
    );

  return (
    <RecoveryShell step={3}>
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-heading">
          <div className="recovery-icon">
            <KeyRound />
          </div>
          <h1>Đặt lại mật khẩu</h1>
          <p>Dùng từ 10 đến 72 ký tự và chọn mật khẩu khác mật khẩu cũ.</p>
        </div>
        <PasswordField name="password" label="Mật khẩu mới" />
        <PasswordField name="confirmPassword" label="Nhập lại mật khẩu" />
        {message && (
          <p
            className={`form-message ${message.success ? "success" : "error"}`}
            role={message.success ? "status" : "alert"}
          >
            {message.success && <CheckCircle2 size={17} />}
            {message.text}
          </p>
        )}
        <button
          className="button button-primary button-full"
          disabled={pending}
        >
          {pending ? (
            <>
              <LoaderCircle className="spin" size={18} /> Đang cập nhật
            </>
          ) : (
            "Lưu mật khẩu mới"
          )}
        </button>
        <p className="auth-switch">
          <Link href="/forgot-password">
            <ArrowLeft size={16} /> Yêu cầu liên kết mới
          </Link>
        </p>
      </form>
    </RecoveryShell>
  );
}

function PasswordField({ name, label }: { name: string; label: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="recovery-field">
      <label htmlFor={name}>{label}</label>
      <div className="input-wrap">
        <LockKeyhole size={18} />
        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          minLength={10}
          maxLength={72}
          autoComplete="new-password"
          required
        />
        <button
          type="button"
          aria-label={`${visible ? "Ẩn" : "Hiện"} ${label.toLowerCase()}`}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
    </div>
  );
}

function RecoveryShell({
  children,
  step,
}: {
  children: React.ReactNode;
  step: 1 | 2 | 3;
}) {
  return (
    <main className="recovery-page">
      <aside>
        <Brand />
        <div className="recovery-guide">
          <div className="recovery-art" aria-hidden="true" />
          <h2>Khôi phục tài khoản</h2>
          <ol aria-label="Các bước khôi phục">
            {["Nhập email", "Kiểm tra email", "Đặt mật khẩu"].map(
              (label, i) => (
                <li
                  key={label}
                  aria-current={step === i + 1 ? "step" : undefined}
                  className={i < step ? "active" : undefined}
                >
                  <span>{i + 1 < step ? <Check size={18} /> : i + 1}</span>
                  {label}
                </li>
              ),
            )}
          </ol>
        </div>
      </aside>
      <section>
        <Link className="back-link" href="/">
          <ArrowLeft size={16} /> Trang chủ
        </Link>
        <div className="recovery-content">
          {children}
          <p className="recovery-note">
            <ShieldCheck size={20} />
            Không chia sẻ liên kết khôi phục với bất kỳ ai.
          </p>
        </div>
      </section>
    </main>
  );
}
