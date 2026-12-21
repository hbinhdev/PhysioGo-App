"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ApiError,
  getCurrentUser,
  loginWithPassword,
  logoutSession,
  verifyLoginOtp,
  type AuthUser,
} from "@/lib/authApi";
import { OtpInput } from "./OtpInput";
import { SocialAuthButtons } from "./SocialAuthButtons";
import { NotificationPermissionBanner } from "./NotificationPermissionBanner";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginForm() {
  const [step, setStep] = useState<"CREDENTIALS" | "OTP" | "SUCCESS">(
    "CREDENTIALS"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [challengeId, setChallengeId] = useState("");
  const [otp, setOtp] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((user) => {
        if (!active) return;
        setAuthUser(user);
        setStep("SUCCESS");
      })
      .catch(() => {
        // Not logged in yet; keep login screen
      });
    return () => {
      active = false;
    };
  }, []);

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
        setAuthUser(res);
        setStep("SUCCESS");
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
        setAuthUser(res);
        setStep("SUCCESS");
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
      setAuthUser(user);
      setStep("SUCCESS");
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

  const handleReset = async () => {
    try {
      await logoutSession();
    } catch {
      // Ignore logout cleanup errors
    }
    setStep("CREDENTIALS");
    setOtp("");
    setChallengeId("");
    setAuthUser(null);
    setError(null);
  };

  if (step === "SUCCESS" && authUser) {
    return (
      <NotificationPermissionBanner
        userLabel={`${authUser.email} • ${authUser.role}`}
        role="CLIENT"
        onReset={handleReset}
      />
    );
  }

  return (
    <div className="space-y-6">
      {step === "CREDENTIALS" ? (
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-slate-700 mb-1.5"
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
                className="w-full h-12 pl-4 pr-14 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showPassword ? "Ẩn" : "Hiện"}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] text-white text-sm font-semibold shadow-sm shadow-teal-700/20 transition disabled:opacity-60 cursor-pointer"
          >
            {isLoading ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-5">
          <div className="rounded-xl bg-teal-50/70 border border-teal-200/70 px-4 py-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-teal-800">Mã OTP 6 số đã gửi đến</p>
              <p className="text-sm font-bold text-teal-950 truncate">
                {normalizedEmail}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStep("CREDENTIALS");
                setError(null);
              }}
              className="text-xs font-semibold text-teal-700 hover:text-teal-900 underline shrink-0 cursor-pointer"
            >
              Đổi tài khoản
            </button>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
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
              <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading || otp.length < 6}
            className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] text-white text-sm font-semibold shadow-sm shadow-teal-700/20 transition disabled:opacity-60 cursor-pointer"
          >
            {isLoading ? "Đang xác thực..." : "Xác nhận đăng nhập"}
          </button>

          <div className="text-center text-xs text-slate-500">
            {countdown > 0 ? (
              <span>
                Gửi lại mã sau{" "}
                <strong className="text-slate-800">{countdown}s</strong>
              </span>
            ) : (
              <button
                type="button"
                disabled={isLoading}
                onClick={handleResendOtp}
                className="font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
              >
                Gửi lại mã OTP
              </button>
            )}
          </div>
        </form>
      )}

      {/* Google 1-Tap (Firebase Auth) */}
      <div className="relative flex items-center">
        <div className="flex-grow border-t border-slate-200" />
        <span className="mx-3 text-xs font-medium text-slate-400 uppercase tracking-wider">
          Hoặc
        </span>
        <div className="flex-grow border-t border-slate-200" />
      </div>

      <SocialAuthButtons
        onGoogleClick={() =>
          setError(
            "Vui lòng cấu hình Firebase Web SDK (NEXT_PUBLIC_FIREBASE_*) để kích hoạt Google Sign-In."
          )
        }
        loading={isLoading}
      />

      {/* Register & Browse without login */}
      <div className="pt-4 border-t border-slate-100 flex flex-col items-center gap-2">
        <p className="text-xs text-slate-600">
          Chưa có tài khoản?{" "}
          <Link
            href="/register"
            className="font-semibold text-teal-700 hover:text-teal-800"
          >
            Đăng ký ngay
          </Link>
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-teal-700 transition"
        >
          ← Quay lại trang chủ
        </Link>
      </div>
    </div>
  );
}
