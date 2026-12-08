"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { login } from "../../app/service/authService";
import {
  User,
  Lock,
  KeyRound,
  X,
  Monitor,
  CheckCircle2,
  XCircle,
  Settings,
  Globe,
  CreditCard,
  ScanFace,
  Smartphone,
  Eye,       // 🟢 1. Import ไอคอนเพิ่ม
  EyeOff,    // 🟢 1. Import ไอคอนเพิ่ม
} from "lucide-react";
import { encrypt } from "../lib/crypto";
import Swal from "sweetalert2";
import { useUser } from "@/context/usercontext";
import { useQuery } from "@tanstack/react-query";
import axiosCon from "../config/axiosCon";
import { OTPInput, OTPInputContext } from "input-otp";

export default function LoginPage() {
  const router = useRouter();
  const { fetchUser } = useUser();
  const [otp, setOtp] = useState("");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false); // 🟢 2. เพิ่ม State สำหรับเปิด/ปิดรหัสผ่าน
  const [loading, setLoading] = useState(false);

  // State สำหรับ OTP Modal
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [timer, setTimer] = useState(30);

  // Step 1: Handle Login (Username/Password)
  const handleLogin = async (e) => {
    e?.preventDefault();
    if (!username.trim() || !password.trim()) {
      Swal.fire({
        title: "แจ้งเตือน",
        text: "กรุณากรอก รหัสผู้ใช้ และ รหัสผ่าน",
        icon: "warning",
        confirmButtonColor: "#3085d6",
      });
      return;
    }
    try {
      setLoading(true);
      const payload = { username, password };
      const encryptData = await encrypt(JSON.stringify(payload));
      const res = await login({ data: encryptData });

      if (res?.requiresOtp === true) {
        sessionStorage.setItem("otpUserId", String(res.userId));
        setOtp("");
        setIsOtpModalOpen(true);
        return;
      }

      if (res?.status === false) {
        Swal.fire({
          title: "เข้าสู่ระบบไม่สำเร็จ",
          text: res.message || "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง",
          icon: "error",
          confirmButtonColor: "#d33",
        });
        return;
      }

      const accessToken = res?.accessToken || res?.data?.accessToken;
      const refreshToken = res?.refreshToken || res?.data?.refreshToken;

      if (!accessToken) throw new Error("ไม่พบ Access Token");

      localStorage.setItem("accessToken", accessToken);
      if (refreshToken) localStorage.setItem("refreshToken", refreshToken);

      await fetchUser();

      await Swal.fire({
        title: "เข้าสู่ระบบสำเร็จ",
        icon: "success",
        confirmButtonColor: "#4CBB17",
        timer: 1500,
        showConfirmButton: false,
      });

      router.push("/home/home_admin");
    } catch (err) {
      console.error("Login Error:", err);
      Swal.fire({
        title: "เข้าสู่ระบบไม่สำเร็จ",
        text:
          err?.response?.data?.message ||
          err?.message ||
          "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง",
        icon: "error",
        confirmButtonColor: "#d33",
      });
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Handle Verify OTP
  const handleVerifyOtp = async () => {
    if (otp.length !== 6) {
      Swal.fire({
        title: "แจ้งเตือน",
        text: "กรุณากรอกรหัส OTP ให้ครบ 6 หลัก",
        icon: "warning",
        confirmButtonColor: "#3085d6",
      });
      return;
    }

    try {
      setOtpLoading(true);
      const userId = sessionStorage.getItem("otpUserId");
      if (!userId) throw new Error("ไม่พบข้อมูลการยืนยันตัวตน");

      const payload = { userId: Number(userId), otp };
      const encryptData = await encrypt(JSON.stringify(payload));

      const res = await axiosCon.post("/auth/verify-otp", {
        data: encryptData,
      });

      if (res.data?.status === false) {
        throw new Error(res.data?.message || "OTP ไม่ถูกต้อง");
      }

      const accessToken = res.data?.accessToken || res.data?.data?.accessToken;
      const refreshToken =
        res.data?.refreshToken || res.data?.data?.refreshToken;

      if (!accessToken)
        throw new Error("ยืนยัน OTP สำเร็จ แต่ไม่พบ Access Token");

      localStorage.setItem("accessToken", accessToken);
      if (refreshToken) localStorage.setItem("refreshToken", refreshToken);

      sessionStorage.removeItem("otpUserId");
      setIsOtpModalOpen(false);
      setOtp("");

      await fetchUser();

      await Swal.fire({
        title: "ยืนยัน OTP สำเร็จ",
        text: "เข้าสู่ระบบเรียบร้อยแล้ว",
        icon: "success",
        confirmButtonColor: "#4CBB17",
        timer: 1500,
        showConfirmButton: false,
      });

      router.push("/home/home_admin");
    } catch (err) {
      console.error("Verify OTP Error:", err);
      Swal.fire({
        title: "รหัส OTP ไม่ถูกต้อง",
        text:
          err?.response?.data?.message ||
          err?.message ||
          "กรุณาตรวจสอบรหัส OTP อีกครั้ง",
        icon: "error",
        confirmButtonColor: "#d33",
      });
    } finally {
      setOtpLoading(false);
    }
  };

  // ดึงข้อมูล version
  const fetchVersion = async () => {
    const res = await axiosCon.get("/web/version");
    return res.data;
  };

  const { data: version } = useQuery({
    queryKey: ["version"],
    queryFn: fetchVersion,
  });

  useEffect(() => {
    let interval = null;
    if (isOtpModalOpen) {
      setTimer(30);
      setOtp("");
      interval = setInterval(() => {
        setTimer((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            setIsOtpModalOpen(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isOtpModalOpen]);

  return (
    <>
      <main
        className="min-h-screen w-full flex items-center justify-center p-2 sm:p-4 font-sans select-none bg-cover bg-center bg-no-repeat relative overflow-x-hidden mt-10"
        style={{
          backgroundImage: "url('/hosback.png')",
        }}
      >
        {/* Dark / Blur Overlay */}
        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"></div>

        {/* Main HOSxP Window Frame */}
        <div className="w-full max-w-[720px] bg-[#e6e6e6] border-2 border-slate-500 rounded-t-lg rounded-b-md shadow-2xl overflow-hidden text-slate-800 relative z-10 my-auto">
          {/* Top Title Bar */}
          <div className="bg-gradient-to-r from-slate-800 via-slate-700 to-slate-800 text-white text-xs px-3 py-1 flex items-center justify-between font-bold border-b border-slate-600">
            <span className="truncate pr-2">โรงพยาบาลอากาศอำนวย Login</span>
            <div className="flex gap-1.5 shrink-0">
              <span className="w-3 h-3 bg-slate-500 rounded-sm inline-block hover:bg-slate-400 cursor-pointer"></span>
              <span className="w-3 h-3 bg-rose-600 rounded-sm inline-block hover:bg-rose-500 cursor-pointer text-[10px] leading-3 text-center">
                ✕
              </span>
            </div>
          </div>

          {/* Banner Header (Blue/Cyan Gradient) */}
          <div className="bg-gradient-to-r from-sky-400 via-cyan-300 to-sky-200 p-2.5 sm:p-3.5 relative border-b border-sky-400 flex items-center justify-between gap-2 overflow-hidden">
            <div className="flex items-center gap-2.5 sm:gap-3 z-10 min-w-0 flex-1">
              <div className="w-11 h-11 sm:w-14 sm:h-14 bg-white rounded-full border-2 border-rose-400 flex items-center justify-center shadow-md shrink-0">
                <span className="text-sm sm:text-xl font-black text-blue-600 italic">
                  Akat
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-base sm:text-xl md:text-2xl font-black text-blue-900 tracking-tight drop-shadow-sm leading-tight truncate">
                  Akat Amnuai Hospital
                </h1>
                <h2 className="text-xs sm:text-base md:text-lg font-bold text-slate-800 tracking-tight leading-tight truncate">
                  โรงพยาบาลอากาศอำนวย
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] sm:text-xs font-semibold text-slate-700 mt-0.5">
                  <span>
                    รุ่น :{" "}
                    <strong className="text-fuchsia-700">
                      {version?.version || "4.64.11.3"}
                    </strong>
                  </span>
                  <span>
                    DB : <strong className="text-emerald-700">Online</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* แสดงเฉพาะจอใหญ่เพื่อไม่ให้บัง/ดันชื่อโรงพยาบาล */}
            <div className="hidden lg:flex flex-col items-end justify-between h-full z-10 shrink-0">
              <span className="text-xs font-bold text-fuchsia-600 cursor-pointer hover:underline">
                Thai
              </span>
              <div className="w-14 h-11 bg-slate-300/40 rounded-lg border border-white/50 flex items-center justify-center">
                <User size={26} className="text-slate-600/60" />
              </div>
            </div>
          </div>

          {/* Main Content Area */}
          <form onSubmit={handleLogin} className="p-3 sm:p-5 bg-[#e6e6e6]">
            <div className="text-xs font-bold text-slate-700 mb-3 border-b border-slate-300 pb-1">
              เข้าสู่ระบบ
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              {/* Left Screen Graphic */}
              <div className="hidden sm:flex sm:col-span-3 justify-center">
                <div className="w-28 h-28 sm:w-32 sm:h-32 bg-white border-2 border-slate-300 rounded shadow-inner p-1.5 flex flex-col items-center justify-center">
                  <div className="w-20 h-14 sm:w-24 sm:h-16 bg-gradient-to-b from-sky-100 to-sky-200 border-2 sm:border-4 border-slate-700 rounded flex flex-col items-center justify-center shadow">
                    <Monitor size={22} className="text-slate-600 mb-0.5" />
                    <div className="w-8 h-1 bg-slate-400 rounded-sm"></div>
                  </div>
                  <div className="w-8 h-2 bg-slate-400 rounded-b mt-1"></div>
                  <div className="w-12 h-1 bg-slate-500 rounded-full"></div>
                </div>
              </div>

              {/* Center Input Form */}
              <div className="sm:col-span-5 flex flex-col gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    รหัสผู้ใช้
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full bg-white border border-slate-400 rounded px-2.5 py-1.5 text-xs sm:text-sm font-semibold outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-inner"
                      autoFocus
                    />
                  </div>
                </div>

                {/* 🟢 3. ปรับปรุงส่วน Password ให้มีปุ่มเปิด/ปิดตา */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    รหัสผ่าน
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-white border border-slate-400 rounded pl-2.5 pr-8 py-1.5 text-xs sm:text-sm font-semibold outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-inner"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 text-slate-500 hover:text-slate-700 focus:outline-none p-0.5 rounded transition"
                      tabIndex={-1} // ป้องกันไม่ให้ tab หยุดที่ปุ่มตา
                    >
                      {showPassword ? (
                        <EyeOff size={16} className="text-slate-600" />
                      ) : (
                        <Eye size={16} className="text-slate-500" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Special Action Buttons */}
              <div className="sm:col-span-4 grid grid-cols-2 sm:grid-cols-1 gap-1.5 mt-2 sm:mt-0">
                <button
                  type="button"
                  disabled
                  className="flex items-center justify-start gap-1.5 bg-slate-200 border border-slate-300 rounded p-1.5 text-xs font-bold text-slate-400 opacity-60 cursor-not-allowed shadow-none"
                >
                  <div className="w-5 h-6 bg-slate-300 border border-slate-400 rounded-sm flex items-center justify-center shrink-0">
                    <div className="w-3.5 h-4 border border-slate-400 grid grid-cols-2 gap-0.5 p-0.5">
                      <div className="bg-slate-400"></div>
                      <div className="bg-slate-400"></div>
                    </div>
                  </div>
                  <span className="text-left leading-tight text-[10px] sm:text-[11px]">
                    เข้าสู่ระบบด้วย
                    <br />
                    บัตรประชาชน
                  </span>
                </button>

                <button
                  type="button"
                  disabled
                  className="flex items-center justify-start gap-1.5 bg-slate-200 border border-slate-300 rounded p-1.5 text-xs font-bold text-slate-400 opacity-60 cursor-not-allowed shadow-none"
                >
                  <Smartphone size={16} className="text-slate-400 shrink-0" />
                  <span className="text-[10px] sm:text-[11px] truncate">
                    เข้าสู่ระบบด้วย OTP
                  </span>
                </button>

                <button
                  type="button"
                  disabled
                  className="flex items-center justify-start gap-1.5 bg-slate-200 border border-slate-300 rounded p-1.5 text-xs font-bold text-slate-400 opacity-60 cursor-not-allowed shadow-none"
                >
                  <ScanFace size={16} className="text-slate-400 shrink-0" />
                  <span className="text-[10px] sm:text-[11px] truncate">
                    เข้าสู่ระบบด้วย FaceID
                  </span>
                </button>

                <button
                  type="button"
                  disabled
                  className="flex items-center justify-start gap-1.5 bg-slate-200 border border-slate-300 rounded p-1.5 text-xs font-bold text-slate-400 opacity-60 cursor-not-allowed shadow-none"
                >
                  <CreditCard size={14} className="text-slate-400 shrink-0" />
                  <span className="text-[10px] sm:text-[11px] truncate">
                    ProviderID Login
                  </span>
                </button>
              </div>
            </div>

            {/* Bottom Form Actions (Submit & Cancel) */}
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 mt-5 pt-3 border-t border-slate-300">
              <button
                type="button"
                onClick={() => {
                  setUsername("");
                  setPassword("");
                }}
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-gradient-to-b from-rose-100 to-rose-300 hover:from-rose-200 hover:to-rose-400 border border-rose-500 rounded px-4 py-1.5 text-xs font-bold text-slate-800 shadow transition active:translate-y-0.5"
              >
                <XCircle size={16} className="text-rose-700" />
                <span>ยกเลิก</span>
              </button>

              <button
                type="submit"
                disabled={loading}
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-gradient-to-b from-emerald-100 to-emerald-300 hover:from-emerald-200 hover:to-emerald-400 border border-emerald-500 rounded px-4 py-1.5 text-xs font-bold text-slate-800 shadow transition active:translate-y-0.5 disabled:opacity-50"
              >
                <CheckCircle2 size={16} className="text-emerald-700" />
                <span>{loading ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}</span>
              </button>
            </div>
          </form>

          {/* Footer / Status Bar */}
          <div className="bg-[#d9d9d9] border-t border-slate-300 px-3 py-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="flex items-center gap-1 bg-slate-200 hover:bg-slate-300 border border-slate-400 px-2 py-0.5 rounded shadow-sm text-[11px]"
              >
                <Settings size={12} />
                <span>การเชื่อมต่อ</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* 🟢 MODAL สำหรับกรอก OTP */}
      {isOtpModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl p-5 sm:p-8 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 flex flex-col items-center relative text-slate-800">
            <button
              onClick={() => setIsOtpModalOpen(false)}
              className="absolute top-3 right-3 sm:top-4 sm:right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition"
            >
              <X size={20} />
            </button>

            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mb-3 sm:mb-4 shrink-0">
              <KeyRound size={26} />
            </div>

            <h3 className="text-lg sm:text-xl font-bold text-slate-800 mb-1 text-center">
              ยืนยันตัวตนด้วย OTP
            </h3>

            <p className="text-xs sm:text-sm text-slate-500 text-center mb-2">
              กรุณากรอกรหัส OTP 6 หลักที่ได้รับเพื่อเข้าสู่ระบบ
            </p>

            <div className="text-[11px] sm:text-xs font-semibold text-amber-600 bg-amber-50 px-3 py-1.5 rounded-full mb-5 border border-amber-200/60">
              ⏱️ หน้าต่างนี้จะปิดลงภายใน{" "}
              <span className="font-bold text-amber-700">{timer}</span> วินาที
            </div>

            <OTPInput
              maxLength={6}
              value={otp}
              onChange={setOtp}
              inputMode="numeric"
              containerClassName="flex gap-1.5 sm:gap-2 justify-center mb-4 w-full"
            >
              <OTPInputContext.Consumer>
                {(context) => (
                  <>
                    {context.slots.map((slot, index) => (
                      <div
                        key={index}
                        className={`
                      flex h-11 w-9 sm:h-12 sm:w-12 items-center justify-center
                      rounded-lg sm:rounded-xl border-2 text-lg sm:text-xl font-bold
                      transition-all text-slate-800 shrink-0
                      ${
                        slot.isActive
                          ? "border-blue-500 ring-2 sm:ring-4 ring-blue-100 bg-white"
                          : "border-slate-200 bg-slate-50"
                      }
                    `}
                      >
                        {slot.char || <span className="text-slate-300">•</span>}
                      </div>
                    ))}
                  </>
                )}
              </OTPInputContext.Consumer>
            </OTPInput>

            <button
              type="button"
              onClick={handleVerifyOtp}
              disabled={otp.length !== 6 || otpLoading}
              className="w-full py-2.5 mt-2 rounded-xl font-semibold bg-blue-600 hover:bg-blue-700 text-white transition disabled:opacity-50 shadow-md shadow-blue-500/20 text-sm"
            >
              {otpLoading ? "กำลังตรวจสอบ..." : "ยืนยันรหัส OTP"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
