"use client";

import React, { useState, useEffect } from "react";
import axiosCon from "@/app/config/axiosCon";
import { 
  ShieldCheck, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  UserCheck, 
  XCircle,
  Inbox,
  History
} from "lucide-react";

export default function Page() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("pending"); // "pending" หรือ "completed"
  const [toast, setToast] = useState({ show: false, message: "", type: "success" });
  const showToast = (message, type = "success") => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast({ show: false, message: "", type: "success" });
    }, 3000);
  };

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const res = await axiosCon.get("/auth/users/requestall");
      
      setRequests(res.data || []);
    } catch (error) {
      console.error("Error fetching requests:", error);
      showToast("ไม่สามารถโหลดข้อมูลคำขอได้", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleApproveRequest = async (notificationId, actionStatus) => {
    try {
      await axiosCon.patch(`/auth/users/notification/${notificationId}/read`, {
        status: actionStatus
      });
      
      showToast(
        actionStatus === "approved" ? "ยืนยันและอนุมัติคำขอเรียบร้อยแล้ว" : "ปฏิเสธคำขอเรียบร้อยแล้ว", 
        "success"
      );
      fetchRequests();
    } catch (error) {
      console.error("Error updating status:", error);
      showToast("ไม่สามารถอัปเดตสถานะได้", "error");
    }
  };

  // 🟢 กรองข้อมูลแยกตาม isRead
  // Tab 1 (pending): isRead === 0 (ยังไม่ยืนยัน)
  // Tab 2 (completed): isRead === 1 (ยืนยันแล้ว)
 const filteredRequests = requests.filter((item) => {
    const isReadVal = Number(item.isRead); // แปลงเป็นตัวเลขเผื่อมาจาก DB เป็น String
    
    if (activeTab === "pending") {
      return isReadVal === 0 || item.isRead === null || item.isRead === undefined;
    } else {
      return isReadVal === 1;
    }
  });

  return (
    <div className="max-w-5xl mx-auto space-y-6 mt-25 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-blue-600" />
            จัดการคำขอสิทธิ์ Superadmin / Superuser
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            ตรวจสอบเหตุผลและอนุมัติสิทธิ์การใช้งานระบบขั้นสูงให้กับผู้ใช้งาน
          </p>
        </div>
        <button
          onClick={fetchRequests}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-all"
        >
          รีเฟรชข้อมูล
        </button>
      </div>

      {/* 🟢 ปุ่มสลับ Tab (Tabs Navigation) */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          onClick={() => setActiveTab("pending")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === "pending"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          <Inbox className="w-4 h-4" />
          รอดำเนินการ ({requests.filter(i => i.isRead === 0 || i.isRead === null).length})
        </button>

        <button
          onClick={() => setActiveTab("completed")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === "completed"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          <History className="w-4 h-4" />
          ดำเนินการแล้ว / อ่านแล้ว ({requests.filter(i => i.isRead === 1).length})
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <p className="text-xs">กำลังโหลดข้อมูล...</p>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="text-center py-12 text-slate-400 text-xs">
            {activeTab === "pending" ? "ไม่มีรายการคำขอสิทธิ์ที่รอดำเนินการ" : "ยังไม่มีประวัติการดำเนินการ"}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredRequests.map((item, index) => (
              <div 
                key={item.id || index} 
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/60 transition-all"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-800">
                     {item.username || item.user?.username || `User ID: ${item.userId}`}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      ({item.email || item.user?.email || "-"})
                    </span>
                  </div>
                  
                  <p className="text-xs text-slate-600 bg-slate-100/80 p-2.5 rounded-xl border border-slate-200/60 mt-1">
                    <span className="font-semibold text-slate-700">รายละเอียด:</span> {item.message || item.reason || "-"}
                  </p>

                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> ส่งเมื่อ: {item.createdAt ? new Date(item.createdAt).toLocaleString("th-TH") : "-"}
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase ${
                      item.status === 'approved' ? 'bg-emerald-100 text-emerald-700' :
                      item.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
                    }`}>
                      {item.status || (item.isRead === 0 ? "Pending" : "Read")}
                    </span>
                  </div>
                </div>

                {/* 🟢 แสดงปุ่มอนุมัติ/ปฏิเสธ เฉพาะในแท็บรอดำเนินการ (isRead === 0) */}
                {activeTab === "pending" && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleApproveRequest(item.id, "approved")}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
                    >
                      <UserCheck className="w-4 h-4" /> อนุมัติ
                    </button>
                    <button
                      onClick={() => handleApproveRequest(item.id, "rejected")}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
                    >
                      <XCircle className="w-4 h-4" /> ปฏิเสธ
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div
        className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border backdrop-blur-md transition-all duration-300 ${
          toast.show ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-4 scale-95 pointer-events-none"
        } ${toast.type === "success" ? "bg-emerald-500/90 text-white border-emerald-400/30" : "bg-rose-500/90 text-white border-rose-400/30"}`}
      >
        {toast.type === "success" ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertCircle className="w-5 h-5 shrink-0" />}
        <span className="text-xs sm:text-sm font-medium">{toast.message}</span>
      </div>
    </div>
  );
}