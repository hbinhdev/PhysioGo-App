"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import {
  ApiError,
  getCurrentUser,
  loginWithPassword,
  verifyLoginOtp,
} from "@/lib/authApi";
import { OtpInput } from "./OtpInput";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<"CREDENTIALS" | "OTP">("CREDENTIALS");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [challengeId, setChallengeId] = useState("");
  const [otp, setOtp] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((user) => {
        if (!active) return;
        if (user.role?.toUpperCase() === "ADMIN") {
          router.replace("/admin");
        }
      })
      .catch(() => {
        // Not logged in yet
      });
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const normalizedEmail = email.trim().toLowerCase();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      setError("Vui lòng nhập địa chỉ email hợp lệ.");
      return;
    }
    if (!password) {
      setError("Vui lòng nhập mật khẩu.");
      return;
    }

    setError(null);
    setIsLoading(true);
    try {
      const res = await loginWithPassword(normalizedEmail, password);
      if (res.requiresOtp === false) {
        if (res.role?.toUpperCase() !== "ADMIN") {
          setError("Tài khoản này không có quyền quản trị (ADMIN).");
          return;
        }
        router.replace("/admin");
        return;
      }
      setChallengeId(res.challengeId);
      setOtp("");
      setCountdown(res.resendAfter || 60);
      setStep("OTP");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setError("Email hoặc mật khẩu không chính xác.");
        } else if (err.status === 429) {
          setError("Vui lòng đợi 60 giây trước khi yêu cầu lại mã OTP.");
        } else {
          setError(err.message);
        }
      } else {
        setError("Đã có lỗi xảy ra khi đăng nhập.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError(null);
    setIsLoading(true);
    try {
      const res = await loginWithPassword(normalizedEmail, password);
      if (res.requiresOtp === false) {
        router.replace("/admin");
        return;
      }
      setChallengeId(res.challengeId);
      setOtp("");
      setCountdown(res.resendAfter || 60);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 429
            ? "Vui lòng đợi đủ 60 giây trước khi gửi lại mã."
            : err.message
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length < 6 || !challengeId) {
      setError("Vui lòng nhập đủ 6 chữ số OTP.");
      return;
    }

    setError(null);
    setIsLoading(true);
    try {
      const user = await verifyLoginOtp(challengeId, otp);
      if (user.role?.toUpperCase() !== "ADMIN") {
        setError("Tài khoản này không có quyền quản trị (ADMIN).");
        return;
      }
      router.replace("/admin");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 401
            ? "Mã OTP không đúng hoặc đã hết hạn."
            : err.message
        );
      } else {
        setError("Không thể xác thực mã OTP.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (step === "OTP") {
    return (
      <form onSubmit={handleVerifyOtp} className="space-y-4">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-teal-200/70 bg-teal-50/70 px-3.5 py-2.5 dark:border-teal-800 dark:bg-teal-500/10">
          <div className="min-w-0">
            <p className="text-xs text-teal-800 dark:text-teal-300">
              Mã OTP 6 số đã gửi đến
            </p>
            <p className="truncate text-sm font-semibold text-teal-950 dark:text-teal-100">
              {normalizedEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setStep("CREDENTIALS");
              setError(null);
            }}
            className="shrink-0 text-xs font-semibold text-teal-700 underline hover:text-teal-900 dark:text-teal-400 cursor-pointer"
          >
            Đổi
          </button>
        </div>

        <div>
          <label className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Nhập mã xác thực OTP
          </label>
          <OtpInput
            value={otp}
            disabled={isLoading}
            onChange={(val) => {
              setOtp(val);
              if (error) setError(null);
            }}
          />
          {error && (
            <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isLoading || otp.length < 6}
          className="h-11 w-full rounded-xl bg-teal-700 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 cursor-pointer"
        >
          {isLoading ? "Đang xác thực..." : "Xác nhận đăng nhập"}
        </button>

        <div className="text-center text-xs text-slate-500 dark:text-slate-400">
          {countdown > 0 ? (
            <span>
              Gửi lại mã sau <strong className="tabular-nums">{countdown}s</strong>
            </span>
          ) : (
            <button
              type="button"
              disabled={isLoading}
              onClick={handleResendOtp}
              className="font-semibold text-teal-700 hover:underline dark:text-teal-400 cursor-pointer"
            >
              Gửi lại mã OTP
            </button>
          )}
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleLogin} className="space-y-4">
      <div>
        <label
          htmlFor="login-email"
          className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          Email
        </label>
        <input
          id="login-email"
          type="email"
          autoComplete="email"
          placeholder="admin@gmail.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError(null);
          }}
          className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400"
        />
      </div>

      <div>
        <label
          htmlFor="login-password"
          className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          Mật khẩu
        </label>
        <div className="relative flex items-center">
          <input
            id="login-password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Nhập mật khẩu"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError(null);
            }}
            className="h-11 w-full rounded-xl border border-slate-300 bg-white pr-11 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            title={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            className="absolute right-2.5 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600 dark:border-rose-800/70 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={isLoading}
        className="h-11 w-full rounded-xl bg-teal-700 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 cursor-pointer"
      >
        {isLoading ? "Đang đăng nhập..." : "Đăng nhập"}
      </button>
    </form>
  );
}
