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
  Trash2,
  ExternalLink,
  RefreshCw,
  Plus,
  Save,
  ShieldCheck,
  Milestone,
  Clock,
  XCircle,
} from "lucide-react";
import { useUser } from "@/context/usercontext";

export default function SettingsPage() {
  const { user, fetchUser } = useUser();
  const [isOtpEnabled, setIsOtpEnabled] = useState(false);
  const [activeTab, setActiveTab] = useState("profile");
  const [loading, setLoading] = useState(false);
  // State สำหรับจัดการแผนก
  const [departments, setDepartments] = useState([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newDepartmentName, setNewDepartmentName] = useState("");
  const [isAddingDept, setIsAddingDept] = useState(false);
  const [isLoadingDepts, setIsLoadingDepts] = useState(false);

  // State สำหรับข้อมูลผู้ใช้ปัจจุบัน
  const [currentUserData, setCurrentUserData] = useState(null);
  const [isLoadingGetMe, setIsLoadingGetMe] = useState(false);

  // State สำหรับฟอร์มขอสิทธิ์ Superuser
  const [requestReason, setRequestReason] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

  // State สำหรับรายการคำขอ (สำหรับ Superuser / Admin ตรวจสอบ)
  const [superuserRequests, setSuperuserRequests] = useState([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);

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

  useEffect(() => {
    if (user) {
      setIsOtpEnabled(Boolean(user.otp));
      setTelegramChatId(user.telegramChatId || "");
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

  const fetchDepartments = async () => {
    setIsLoadingDepts(true);
    try {
      const res = await axiosCon.get("/auth/users/departments");
      setDepartments(res.data);
    } catch (err) {
      console.error("Error fetching departments:", err);
    } finally {
      setIsLoadingDepts(false);
    }
  };

  const fetchMyData = async () => {
    setIsLoadingGetMe(true);
    try {
      const res = await getme();
      setCurrentUserData(res.data || res);
    } catch (err) {
      console.error("Error fetching getme:", err);
    } finally {
      setIsLoadingGetMe(false);
    }
  };

  // ดึงรายการคำขอสิทธิ์ Superuser (สำหรับ Admin / Superuser)
  const fetchSuperuserRequests = async () => {
    setIsLoadingRequests(true);
    try {
      const res = await axiosCon.get("/auth/superuser/requests");
      setSuperuserRequests(res.data || []);
    } catch (err) {
      console.error("Error fetching requests:", err);
    } finally {
      setIsLoadingRequests(false);
    }
  };

  useEffect(() => {
    fetchDepartments();
    fetchMyData();
    if (
      user?.role === "admin" ||
      user?.role === "superuser" ||
      user?.isSuperuser
    ) {
      fetchSuperuserRequests();
    }
  }, [user]);

  const handleCreateDepartment = async () => {
    if (!newDepartmentName.trim()) return;
    setIsAddingDept(true);

    try {
      await axiosCon.post("/auth/users/addDepartments", {
        name: newDepartmentName.trim(),
      });
      showToastNotification("เพิ่มแผนกเรียบร้อยแล้ว", "success");
      setNewDepartmentName("");
      setIsAdding(false);
      fetchDepartments();
    } catch (error) {
      showToastNotification(
        error.response?.data?.message || "ไม่สามารถเพิ่มแผนกได้",
        "error",
      );
    } finally {
      setIsAddingDept(false);
    }
  };

  const handleDeleteDepartment = async (deptId) => {
    if (!confirm("คุณต้องการลบแผนกนี้ใช่หรือไม่?")) return;
    try {
      await axiosCon.delete(`/auth/users/departments/${deptId}`);
      showToastNotification("ลบแผนกเรียบร้อยแล้ว", "success");
      fetchDepartments();
    } catch (error) {
      showToastNotification(
        error.response?.data?.message || "ไม่สามารถลบแผนกได้",
        "error",
      );
    }
  };

  // ฟังก์ชันส่งคำขอสิทธิ์ Superuser (ส่ง Payload เป็น { reason })
  const handleSubmitSuperuserRequest = async (e) => {
    e.preventDefault();
    if (!requestReason.trim()) {
      showToastNotification("กรุณาระบุเหตุผลในการขอสิทธิ์ Superuser", "error");
      return;
    }

    setSubmittingRequest(true);
    try {
      const payload = { reason: requestReason.trim() };
      const res = await axiosCon.post("/auth/users/request", payload);
      if (res.status === 200 || res.status === 201) {
        showToastNotification(
          "ส่งคำขอสิทธิ์ Superuser เรียบร้อยแล้ว รอการอนุมัติ",
          "success",
        );
        setRequestReason("");
      }
    } catch (error) {
      console.error("Request superuser error:", error);
      showToastNotification(
        error.response?.data?.message || "ไม่สามารถส่งคำขอได้",
        "error",
      );
    } finally {
      setSubmittingRequest(false);
    }
  };

  // ฟังก์ชันอนุมัติ / ปฏิเสธคำขอสิทธิ์ (สำหรับ Admin)
  const handleApproveRequest = async (requestId, status) => {
    try {
      await axiosCon.patch(`/auth/superuser/request/${requestId}`, { status });
      showToastNotification(
        status === "approved" ? "อนุมัติสิทธิ์สำเร็จ" : "ปฏิเสธคำขอสำเร็จ",
        "success",
      );
      fetchSuperuserRequests();
    } catch (error) {
      console.error("Approve request error:", error);
      showToastNotification("ไม่สามารถดำเนินการได้", "error");
    }
  };

  const isAdminOrSuper =
    user?.role === "admin" || user?.role === "superuser" || user?.isSuperuser;

  return (
    <div className="max-w-6xl mx-auto space-y-4 mt-15">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">ตั้งค่าระบบ</h1>
        <p className="text-sm text-slate-500">
          จัดการข้อมูลส่วนตัว การแจ้งเตือน และขอสิทธิ์การใช้งานระบบเพิ่มเติม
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
              onClick={() => setActiveTab("requestSuperuser")}
              className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === "requestSuperuser"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>🛡️</span> ขอสิทธิ์ผู้ใช้งาน
            </button>

            {/* แสดงเมนูจัดการคำขอเฉพาะ Admin / Superuser */}
            {isAdminOrSuper && (
              <button
                onClick={() => setActiveTab("manageRequests")}
                className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeTab === "manageRequests"
                    ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <span>📋</span> จัดการคำขอสิทธิ์
              </button>
            )}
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

          {activeTab === "requestSuperuser" && (
            <div className="space-y-6 max-w-xl">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  ร้องขอสิทธิ์จัดการระบบขั้นสูง
                </h2>
                <p className="text-xs text-slate-500">
                  กรอกเหตุผลเพื่อส่งคำขอสิทธิ์การจัดการระบบขั้นสูงให้ผู้ดูแลระบบพิจารณา
                </p>
              </div>
              <hr className="border-slate-100" />

              <form
                onSubmit={handleSubmitSuperuserRequest}
                className="space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    เหตุผลในการขอสิทธิ์ (Reason)
                  </label>
                  <textarea
                    rows={4}
                    value={requestReason}
                    onChange={(e) => setRequestReason(e.target.value)}
                    placeholder="ระบุเหตุผลความจำเป็นในการขอสิทธิ์ Superuser..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingRequest}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all disabled:bg-slate-300"
                  >
                    {submittingRequest ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    ส่งคำขอสิทธิ์
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === "manageRequests" && isAdminOrSuper && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  รายการคำขอสิทธิ์ Superuser
                </h2>
                <p className="text-xs text-slate-500">
                  ตรวจสอบและอนุมัติคำขอสิทธิ์ของผู้ใช้งานในระบบ
                </p>
              </div>
              <hr className="border-slate-100" />

              <div className="space-y-3">
                {isLoadingRequests ? (
                  <div className="text-center py-6 text-xs text-slate-400">
                    กำลังโหลดข้อมูล...
                  </div>
                ) : superuserRequests.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400">
                    ยังไม่มีรายการคำขอในขณะนี้
                  </div>
                ) : (
                  superuserRequests.map((req, i) => (
                    <div
                      key={req.id || i}
                      className="p-4 rounded-xl border border-slate-200/80 flex items-center justify-between bg-slate-50/50"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-800">
                          {req.username || req.user?.username || "ไม่ระบุชื่อ"}{" "}
                          ({req.email || req.user?.email || "-"})
                        </p>
                        <p className="text-xs text-slate-600 mt-1">
                          เหตุผล: {req.reason}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> สถานะ:{" "}
                          {req.status || "Pending"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() =>
                            handleApproveRequest(req.id, "approved")
                          }
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-all"
                        >
                          อนุมัติ
                        </button>
                        <button
                          onClick={() =>
                            handleApproveRequest(req.id, "rejected")
                          }
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition-all"
                        >
                          ปฏิเสธ
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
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
        } ${toast.type === "success" ? "bg-emerald-500/90 text-white border-emerald-400/30" : "bg-rose-500/90 text-white border-rose-400/30"}`}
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
