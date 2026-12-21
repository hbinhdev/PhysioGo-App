"use client";

import { useState } from "react";
import {
  ApiError,
  registerWithEmail,
  uploadFileWithPresignedUrl,
  verifyLoginOtp,
} from "@/lib/authApi";
import { OtpInput } from "./OtpInput";
import { SocialAuthButtons } from "./SocialAuthButtons";
import { NotificationPermissionBanner } from "./NotificationPermissionBanner";

type AccountRole = "CLIENT" | "EXPERT";
type Gender = "MALE" | "FEMALE" | "OTHER";
type SpecialtyTier = "STRETCHING" | "PHYSIOTHERAPY";

const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface UploadFileItem {
  name: string;
  sizeLabel: string;
  objectKey?: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function RegisterForm() {
  const [role, setRole] = useState<AccountRole>("CLIENT");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [googleVerified, setGoogleVerified] = useState(false);
  const [otpPhase, setOtpPhase] = useState(false);
  const [challengeId, setChallengeId] = useState("");
  const [otp, setOtp] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [gender, setGender] = useState<Gender>("MALE");
  const [specialtyTier, setSpecialtyTier] =
    useState<SpecialtyTier>("STRETCHING");
  const [yearsOfExperience, setYearsOfExperience] = useState("2");
  const [idCardNumber, setIdCardNumber] = useState("");
  const [idFrontFile, setIdFrontFile] = useState<UploadFileItem | null>(null);
  const [idBackFile, setIdBackFile] = useState<UploadFileItem | null>(null);
  const [credentialFiles, setCredentialFiles] = useState<UploadFileItem[]>([]);
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [authLabel, setAuthLabel] = useState("");

  const handleSingleFile = async (
    fileList: FileList | null,
    category: "id_card_front" | "id_card_back",
    setter: (item: UploadFileItem | null) => void
  ) => {
    const file = fileList?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError(`File "${file.name}" vượt quá giới hạn 5MB.`);
      return;
    }
    setError(null);
    let objectKey: string | undefined;
    try {
      objectKey = await uploadFileWithPresignedUrl(category, file);
    } catch {
      // Keep local preview state if user is not authenticated or S3 is not configured
    }
    setter({ name: file.name, sizeLabel: formatFileSize(file.size), objectKey });
  };

  const handleCredentialFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const validItems: UploadFileItem[] = [];
    for (const file of Array.from(fileList)) {
      if (file.size > 5 * 1024 * 1024) {
        setError(`Chứng chỉ "${file.name}" vượt quá giới hạn 5MB.`);
        return;
      }
      let objectKey: string | undefined;
      try {
        objectKey = await uploadFileWithPresignedUrl("credential", file);
      } catch {
        // Fallback when S3 or session is not active yet
      }
      validItems.push({
        name: file.name,
        sizeLabel: formatFileSize(file.size),
        objectKey,
      });
    }
    setError(null);
    setCredentialFiles((prev) => [...prev, ...validItems]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setError("Vui lòng nhập họ và tên đầy đủ.");
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!googleVerified) {
      if (!EMAIL_REGEX.test(normalizedEmail)) {
        setError("Vui lòng nhập địa chỉ email hợp lệ.");
        return;
      }
      if (password.length < 8) {
        setError("Mật khẩu cần ít nhất 8 ký tự.");
        return;
      }
    }
    const normalizedPhone = phone.replace(/\s+/g, "");
    if (!VN_PHONE_REGEX.test(normalizedPhone)) {
      setError("Vui lòng nhập số điện thoại Việt Nam hợp lệ.");
      return;
    }
    if (role === "EXPERT") {
      if (idCardNumber.trim().length < 9) {
        setError("Vui lòng nhập số CCCD hợp lệ để xác thực chuyên gia.");
        return;
      }
      if (!idFrontFile || !idBackFile) {
        setError("Vui lòng tải lên đủ ảnh CCCD mặt trước và mặt sau.");
        return;
      }
      if (credentialFiles.length === 0) {
        setError(
          "Vui lòng tải lên ít nhất 1 bằng cấp / chứng chỉ chuyên môn."
        );
        return;
      }
    }
    if (!agreedTerms) {
      setError("Bạn cần đồng ý với điều khoản sử dụng để tiếp tục.");
      return;
    }

    setError(null);
    if (googleVerified) {
      setAuthLabel(`${fullName.trim()} (${normalizedPhone}) • Google`);
      setSubmitted(true);
      return;
    }
    setIsLoading(true);
    try {
      const challenge = await registerWithEmail(normalizedEmail, password, role);
      setChallengeId(challenge.challengeId);
      setOtp("");
      setOtpPhase(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 409
            ? "Email này đã được đăng ký. Vui lòng chuyển sang Đăng nhập."
            : err.message
        );
      } else {
        setError("Không thể đăng ký tài khoản lúc này.");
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
      setAuthLabel(`${user.email} (${user.role})`);
      setOtpPhase(false);
      setSubmitted(true);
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

  const handleGoogleRegister = () => {
    setError(null);
    setLoadingGoogle(true);
    setTimeout(() => {
      setLoadingGoogle(false);
      setGoogleVerified(true);
    }, 350);
  };

  if (submitted) {
    return (
      <NotificationPermissionBanner
        userLabel={authLabel}
        role={role}
        onReset={() => setSubmitted(false)}
      />
    );
  }

  if (otpPhase) {
    return (
      <form onSubmit={handleVerifyOtp} className="space-y-5">
        <div className="rounded-xl bg-teal-50/70 border border-teal-200/70 px-4 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs text-teal-800">Mã OTP 6 số đã gửi đến</p>
            <p className="text-sm font-bold text-teal-950 truncate">
              {email.trim().toLowerCase()}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setOtpPhase(false);
              setError(null);
            }}
            className="text-xs font-semibold text-teal-700 hover:text-teal-900 underline shrink-0 cursor-pointer"
          >
            Quay lại
          </button>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Nhập mã xác thực OTP
          </label>
          <OtpInput value={otp} disabled={isLoading} onChange={setOtp} />
        </div>

        {error && (
          <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isLoading || otp.length < 6}
          className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold shadow-sm transition disabled:opacity-60 cursor-pointer"
        >
          {isLoading ? "Đang xác thực..." : "Xác nhận & Hoàn tất đăng ký"}
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      {/* Role Selector (Client vs Partner/Expert) */}
      <div>
        <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
          Bạn đăng ký với vai trò
        </span>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setRole("CLIENT");
              setError(null);
            }}
            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
              role === "CLIENT"
                ? "border-teal-600 bg-teal-50/70 ring-1 ring-teal-600"
                : "border-slate-200 bg-white hover:bg-slate-50"
            }`}
          >
            <p
              className={`text-sm font-bold ${
                role === "CLIENT" ? "text-teal-900" : "text-slate-800"
              }`}
            >
              Khách hàng
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Đặt lịch giãn cơ & VLTL
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setRole("EXPERT");
              setError(null);
            }}
            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
              role === "EXPERT"
                ? "border-teal-600 bg-teal-50/70 ring-1 ring-teal-600"
                : "border-slate-200 bg-white hover:bg-slate-50"
            }`}
          >
            <p
              className={`text-sm font-bold ${
                role === "EXPERT" ? "text-teal-900" : "text-slate-800"
              }`}
            >
              Chuyên gia / KTV
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Đăng ký hồ sơ đối tác
            </p>
          </button>
        </div>
      </div>

      {!googleVerified ? (
        <>
          <SocialAuthButtons
            onGoogleClick={handleGoogleRegister}
            loading={loadingGoogle}
            actionLabel="Đăng ký nhanh với"
          />

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 text-xs font-medium text-slate-400 uppercase tracking-wider">
              Hoặc điền thông tin
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>
        </>
      ) : (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-emerald-900">
          <span>
            Đã xác thực <strong>Google</strong>. Vui lòng hoàn tất thông tin hồ
            sơ bên dưới.
          </span>
          <button
            type="button"
            onClick={() => setGoogleVerified(false)}
            className="font-semibold text-emerald-700 underline shrink-0 cursor-pointer"
          >
            Đổi
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="reg-fullname"
            className="block text-sm font-medium text-slate-700 mb-1"
          >
            Họ và tên <span className="text-rose-500">*</span>
          </label>
          <input
            id="reg-fullname"
            type="text"
            placeholder="Nguyễn Văn An"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="reg-phone"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Số điện thoại <span className="text-rose-500">*</span>
            </label>
            <input
              id="reg-phone"
              type="tel"
              inputMode="tel"
              placeholder="0912345678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
            />
          </div>

          <div>
            <label
              htmlFor="reg-gender"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Giới tính
            </label>
            <select
              id="reg-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
            >
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </select>
          </div>
        </div>

        {!googleVerified && (
          <>
            <div>
              <label
                htmlFor="reg-email"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Email <span className="text-rose-500">*</span>
              </label>
              <input
                id="reg-email"
                type="email"
                placeholder="email@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
              />
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Mật khẩu <span className="text-rose-500">*</span>{" "}
                <span className="text-xs font-normal text-slate-400">
                  (Tối thiểu 8 ký tự)
                </span>
              </label>
              <input
                id="reg-password"
                type="password"
                placeholder="Nhập mật khẩu"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
              />
            </div>
          </>
        )}

        {/* Partner Onboarding Fields (PRD P-01 / Task T-24) */}
        {role === "EXPERT" && (
          <div className="space-y-4 pt-3 border-t border-slate-200">
            <div className="rounded-xl bg-amber-50 border border-amber-200/80 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
              Hồ sơ chuyên gia mặc định ở trạng thái <strong>PENDING</strong> và
              chỉ hiển thị công khai sau khi Admin duyệt CCCD & bằng cấp.
            </div>

            <div>
              <label
                htmlFor="reg-tier"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Phân tầng chuyên môn <span className="text-rose-500">*</span>
              </label>
              <select
                id="reg-tier"
                value={specialtyTier}
                onChange={(e) =>
                  setSpecialtyTier(e.target.value as SpecialtyTier)
                }
                className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
              >
                <option value="STRETCHING">
                  Cấp 1: Giãn cơ thể thao / Thư giãn (STRETCHING)
                </option>
                <option value="PHYSIOTHERAPY">
                  Cấp 2: Trị liệu VLTL & Nắn chỉnh xương khớp (PHYSIOTHERAPY)
                </option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="reg-cccd"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Số CCCD <span className="text-rose-500">*</span>
                </label>
                <input
                  id="reg-cccd"
                  type="text"
                  inputMode="numeric"
                  placeholder="07909xxxxxxx"
                  value={idCardNumber}
                  onChange={(e) => setIdCardNumber(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
                />
              </div>
              <div>
                <label
                  htmlFor="reg-exp"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Số năm kinh nghiệm
                </label>
                <input
                  id="reg-exp"
                  type="number"
                  min={0}
                  max={50}
                  value={yearsOfExperience}
                  onChange={(e) => setYearsOfExperience(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
                />
              </div>
            </div>

            {/* CCCD Upload (Front & Back) */}
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col items-center justify-center p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100/70 cursor-pointer text-center transition">
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) =>
                    handleSingleFile(
                      e.target.files,
                      "id_card_front",
                      setIdFrontFile
                    )
                  }
                />
                <span className="text-xs font-semibold text-slate-700">
                  CCCD Mặt trước *
                </span>
                <span className="text-[11px] text-slate-500 mt-1 truncate max-w-full">
                  {idFrontFile
                    ? `${idFrontFile.name} (${idFrontFile.sizeLabel})`
                    : "Chọn ảnh < 5MB"}
                </span>
              </label>

              <label className="flex flex-col items-center justify-center p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100/70 cursor-pointer text-center transition">
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) =>
                    handleSingleFile(
                      e.target.files,
                      "id_card_back",
                      setIdBackFile
                    )
                  }
                />
                <span className="text-xs font-semibold text-slate-700">
                  CCCD Mặt sau *
                </span>
                <span className="text-[11px] text-slate-500 mt-1 truncate max-w-full">
                  {idBackFile
                    ? `${idBackFile.name} (${idBackFile.sizeLabel})`
                    : "Chọn ảnh < 5MB"}
                </span>
              </label>
            </div>

            {/* Credentials Upload */}
            <div>
              <label className="flex flex-col items-center justify-center p-3.5 rounded-xl border border-dashed border-teal-300 bg-teal-50/40 hover:bg-teal-50 cursor-pointer text-center transition">
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,application/pdf"
                  className="hidden"
                  onChange={(e) => handleCredentialFiles(e.target.files)}
                />
                <span className="text-xs font-semibold text-teal-800">
                  + Tải lên Bằng cấp ĐH/CĐ VLTL hoặc Chứng chỉ hành nghề *
                </span>
                <span className="text-[11px] text-slate-500 mt-0.5">
                  Hỗ trợ nhiều file (JPG/PNG/PDF, mỗi file &lt; 5MB)
                </span>
              </label>

              {credentialFiles.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {credentialFiles.map((file, idx) => (
                    <li
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between text-xs bg-slate-100 rounded-lg px-3 py-1.5 text-slate-700"
                    >
                      <span className="truncate pr-2">
                        {file.name} ({file.sizeLabel})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCredentialFiles((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="text-rose-600 font-semibold hover:text-rose-700 cursor-pointer"
                      >
                        Xóa
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        <label className="flex items-start gap-2.5 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={agreedTerms}
            onChange={(e) => setAgreedTerms(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
          />
          <span className="text-xs text-slate-600 leading-relaxed">
            Tôi xác nhận thông tin cung cấp là chính xác và đồng ý với chính
            sách bảo mật hồ sơ sức khỏe của PhysioGo.
          </span>
        </label>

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
          {isLoading
            ? "Đang gửi mã xác thực..."
            : role === "EXPERT"
              ? "Nộp hồ sơ Chuyên gia"
              : "Tạo tài khoản Khách hàng"}
        </button>
      </form>
    </div>
  );
}

