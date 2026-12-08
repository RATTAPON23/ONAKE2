"use client";

import React, { useState, useEffect, useRef } from "react";
import axiosCon from "@/app/config/axiosCon";
import { getme } from "@/app/service/authService";
import {
  Bot,
  CheckCircle2,
  CheckCircle,
  AlertCircle,
  Loader2,
  ExternalLink,
  RefreshCw,
  Save,
} from "lucide-react";
import { useUser } from "@/context/usercontext";

export default function SettingsPage() {
  const { user, fetchUser } = useUser();
  const [isOtpEnabled, setIsOtpEnabled] = useState(false);
  const [activeTab, setActiveTab] = useState("profile");
  const [loading, setLoading] = useState(false);

  // State สำหรับเก็บข้อมูลผู้ใช้ปัจจุบันจาก getme
  const [currentUserData, setCurrentUserData] = useState(null);
  const [isLoadingGetMe, setIsLoadingGetMe] = useState(false);

  // State สำหรับการจัดการเมนู เพิ่ม subtitle และ detail ตามที่ต้องการ
  const [savingMenu, setSavingMenu] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    group_department_id: "",
    subtitle: "",
    detail: "",
  });

  const [telegramChatId, setTelegramChatId] = useState("");
  const toastRef = useRef(null);
  const [toast, setToast] = useState({
    show: false,
    message: "",
    type: "success",
  });

  const BOT_USERNAME = "akatwebnoti_bot";

  const handleConnectTelegram = () => {
    const currentUserId =
      user?._id || user?.id || user?.userId || user?.user_id;

    if (!currentUserId) {
      showToastNotification("ไม่พบ User ID กรุณาลองใหม่อีกครั้ง", "error");
      return;
    }

    // 1. สร้าง URL แบบยิงตรงเข้าแอป Telegram (Direct Protocol)
    const directAppUrl = `tg://resolve?domain=${BOT_USERNAME}&start=${currentUserId}`;

    // 2. ลิงก์หน้าเว็บแบบเดิม
    const webUrl = `https://t.me/${BOT_USERNAME}?start=${currentUserId}`;

    // พยายามเปิดแอปพลิเคชัน Telegram โดยตรงก่อน
    window.location.href = directAppUrl;

    // ตั้งเวลาสำรอง: ถ้าในเครื่องไม่ได้ลงแอปไว้ ให้เปิดหน้าเว็บ t.me แทน
    setTimeout(() => {
      window.open(webUrl, "_blank");
    }, 1200);
  };

  // ดึงข้อมูลกลุ่มงานจาก currentUserData หรือ fallback ไปที่ user context
  const activeGroupDeptId =
    currentUserData?.groupdepartment ?? user?.groupdepartment;
  const activeGroupDeptName =
    currentUserData?.groupdepartmentName ?? user?.groupdepartmentName;

  useEffect(() => {
    if (user) {
      setIsOtpEnabled(Boolean(user.otp));
      setTelegramChatId(user.telegramChatId || "");
      if (user.groupdepartmentName || user.groupdepartment) {
        setFormData((prev) => ({
          ...prev,
          title: user.groupdepartmentName || "",
          group_department_id: user.groupdepartment || "",
        }));
      }
    }
  }, [user]);

  const showToastNotification = (message, type = "success") => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast({ show: false, message: "", type: "success" });
    }, 3000);
  };

  const handleToggleOtp = async (e) => {
    const isChecked = e.target.checked;

    if (isChecked && !user?.telegramChatId) {
      showToastNotification(
        "กรุณาผูก Telegram Chat ID ก่อนเปิดใช้งาน OTP",
        "error",
      );
      return;
    }

    setIsOtpEnabled(isChecked);
    setLoading(true);

    try {
      const res = await axiosCon.patch("/auth/users/toggle-otp", {
        otp: isChecked,
      });

      if (res.status === 200 || res.data?.status) {
        if (fetchUser) await fetchUser();
        showToastNotification(
          isChecked
            ? "เปิดใช้งาน OTP เรียบร้อยแล้ว"
            : "ปิดใช้งาน OTP เรียบร้อยแล้ว",
          "success",
        );
      }
    } catch (error) {
      console.error("Update OTP error:", error);
      setIsOtpEnabled(!isChecked);
      showToastNotification(
        error.response?.data?.message || "ไม่สามารถอัปเดตการตั้งค่าได้",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  // ฟังก์ชันดึงข้อมูลผู้ใช้ปัจจุบันผ่าน getme service
  const fetchMyData = async () => {
    setIsLoadingGetMe(true);
    try {
      const res = await getme();
      const data = res.data || res;
      setCurrentUserData(data);

      if (data?.groupdepartmentName || data?.groupdepartment) {
        setFormData((prev) => ({
          ...prev,
          title: data.groupdepartmentName || "",
          group_department_id: data.groupdepartment || "",
        }));
      }
    } catch (err) {
      console.error("Error fetching getme:", err);
    } finally {
      setIsLoadingGetMe(false);
    }
  };

  useEffect(() => {
    fetchMyData();
  }, []);

  const handleSaveMenu = async (e) => {
    e.preventDefault();
    if (!formData.title || !formData.group_department_id) {
      showToastNotification("กรุณาตรวจสอบข้อมูลชื่อเมนูและกลุ่มงาน", "error");
      return;
    }

    setSavingMenu(true);
    try {
      const payload = {
        title: formData.title,
        group_department_id: Number(formData.group_department_id),
        subtitle: formData.subtitle,
        detail: formData.detail,
      };

      const res = await axiosCon.post("/settings/documentsdepart", payload);
      if (res.status === 200 || res.status === 201) {
        showToastNotification("บันทึกเมนูเรียบร้อยแล้ว", "success");
        // รีเซ็ตเฉพาะฟิลด์เนื้อหา คงค่า title และ group_department_id ไว้ตามเดิม หรือล้างทั้งหมดตามต้องการ
        setFormData((prev) => ({
          ...prev,
          subtitle: "",
          detail: "",
        }));
      }
    } catch (error) {
      console.error("Save menu error:", error);
      showToastNotification(
        error.response?.data?.message || "ไม่สามารถบันทึกเมนูได้",
        "error",
      );
    } finally {
      setSavingMenu(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4 mt-25">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">ตั้งค่าระบบ</h1>
        <p className="text-sm text-slate-500">
          จัดการข้อมูลส่วนตัว การแจ้งเตือน และความปลอดภัยของบัญชีผู้ใช้
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <aside className="w-full md:w-64 shrink-0">
          <nav className="flex md:flex-col gap-1 bg-white p-2 rounded-2xl border border-slate-200/80 shadow-sm">
            <button
              onClick={() => setActiveTab("profile")}
              className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === "profile"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>👤</span> ข้อมูลส่วนตัว
            </button>
            <button
              onClick={() => setActiveTab("account")}
              className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === "account"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>🔒</span> บัญชีและความปลอดภัย
            </button>
            <button
              onClick={() => setActiveTab("addMenu")}
              className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === "addMenu"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>📂</span> เพิ่มเมนูใหม่
            </button>
          </nav>
        </aside>

        <main className="flex-1 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-sm">
          {activeTab === "profile" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  ข้อมูลส่วนตัว
                </h2>
                <p className="text-xs text-slate-500">
                  อัปเดตข้อมูลรายละเอียดผู้ใช้งานของคุณ
                </p>
              </div>
              <hr className="border-slate-100" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ชื่อ-นามสกุล
                  </label>
                  <div className="text-sm font-medium text-slate-800">
                    {user?.username || "-"}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    อีเมล
                  </label>
                  <div className="text-sm font-medium text-slate-800">
                    {user?.email || "-"}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    แผนกหรือสังกัด
                  </label>
                  <div className="text-sm font-medium text-slate-800">
                    {user?.department || "-"}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    กลุ่มงาน
                  </label>
                  <div className="text-sm font-medium text-slate-800">
                    {user?.groupdepartmentName || "-"}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "account" && (
            <div className="space-y-6 max-w-xl">
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-sky-500/10 text-sky-600 rounded-xl">
                      <Bot className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-800">
                        เชื่อมต่อ Telegram Bot
                      </h3>
                      <p className="text-xs text-slate-500">
                        สำหรับรับรหัส OTP เข้าสู่ระบบ
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => fetchUser && fetchUser()}
                    className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/50 transition-all"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
                <hr className="border-slate-200/60" />
                {user?.telegramChatId ? (
                  <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200/60 p-3.5 rounded-xl">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-emerald-800">
                          เชื่อมต่อสำเร็จแล้ว
                        </p>
                        <p className="text-[11px] text-emerald-600 font-mono">
                          Chat ID: {user.telegramChatId}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleConnectTelegram}
                      className="text-xs text-emerald-700 hover:underline flex items-center gap-1 font-medium"
                    >
                      เชื่อมต่อใหม่ <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      กดปุ่มด้านล่างเพื่อเปิด Telegram จากนั้นกดปุ่ม{" "}
                      <span className="font-bold text-sky-600 font-mono">
                        START
                      </span>{" "}
                      ในแอป เพื่อผูกบัญชีอัตโนมัติ
                    </p>
                    <button
                      onClick={handleConnectTelegram}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-sky-500 hover:bg-sky-600 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
                    >
                      <Bot className="w-4 h-4" />+ เพิ่ม Telegram Bot (กด Start
                      เพื่อเชื่อมต่อ)
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
                <div className="space-y-1 pr-4">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-slate-800">
                      การยืนยันตัวตนด้วย OTP
                    </p>
                    {loading && (
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    เพิ่มความปลอดภัยโดยส่ง OTP ไปที่ Telegram
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={isOtpEnabled}
                    disabled={loading || !user?.telegramChatId}
                    onChange={handleToggleOtp}
                    className="sr-only peer"
                  />
                  <div className="w-14 h-7 bg-slate-200 rounded-full peer peer-checked:after:translate-x-7 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:shadow-sm after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-blue-500 peer-checked:to-indigo-600 peer-disabled:opacity-40 transition-colors"></div>
                </label>
              </div>
            </div>
          )}

          {activeTab === "addMenu" && (
            <div className="space-y-4 max-w-xl">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  เพิ่มเมนูใหม่
                </h2>
                <p className="text-xs text-slate-500">
                  ระบบดึงชื่อกลุ่มงานมาเป็นชื่อเมนูและรหัสกลุ่มงานให้อัตโนมัติ
                </p>
              </div>
              <hr className="border-slate-100" />

              <form onSubmit={handleSaveMenu} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่อเมนู (Title)
                  </label>
                  <input
                    type="text"
                    value={formData.title}
                    onChange={(e) =>
                      setFormData({ ...formData, title: e.target.value })
                    }
                    placeholder="ชื่อเมนู"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    *ดึงค่าจากชื่อกลุ่มงานโดยอัตโนมัติ
                    (สามารถแก้ไขเพิ่มเติมได้หากต้องการ)
                  </p>
                </div>

                {/* เพิ่มช่องกรอก Subtitle (หัวข้อรอง) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    หัวข้อรอง (Subtitle)
                  </label>
                  <input
                    type="text"
                    value={formData.subtitle}
                    onChange={(e) =>
                      setFormData({ ...formData, subtitle: e.target.value })
                    }
                    placeholder="กรอกหัวข้อรอง (ถ้ามี)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* เพิ่มช่องกรอก Detail (รายละเอียด) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    รายละเอียด (Detail)
                  </label>
                  <textarea
                    value={formData.detail}
                    onChange={(e) =>
                      setFormData({ ...formData, detail: e.target.value })
                    }
                    placeholder="กรอกรายละเอียดเพิ่มเติม (ถ้ามี)"
                    rows={3}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    กลุ่มงาน (Group Department)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={activeGroupDeptName || "ไม่พบข้อมูลกลุ่มงาน"}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-slate-100 text-slate-600 cursor-not-allowed"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    รหัสกลุ่มงาน (ID): {activeGroupDeptId || "-"}
                  </p>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={savingMenu || !activeGroupDeptId}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all disabled:bg-slate-300"
                  >
                    {savingMenu ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    บันทึกเมนูใหม่
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* Toast Notification */}
      <div
        ref={toastRef}
        className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border backdrop-blur-md transition-all duration-300 ${
          toast.show
            ? "opacity-100 translate-y-0 scale-100"
            : "opacity-0 translate-y-4 scale-95 pointer-events-none"
        } ${
          toast.type === "success"
            ? "bg-emerald-500/90 text-white border-emerald-400/30"
            : "bg-rose-500/90 text-white border-rose-400/30"
        }`}
      >
        {toast.type === "success" ? (
          <CheckCircle2 className="w-5 h-5 shrink-0" />
        ) : (
          <AlertCircle className="w-5 h-5 shrink-0" />
        )}
        <span className="text-xs sm:text-sm font-medium">{toast.message}</span>
      </div>
    </div>
  );
}
