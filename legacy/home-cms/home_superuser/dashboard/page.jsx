"use client";

import {
  Newspaper,
  CalendarDays,
  Image as ImageIcon,
  Users,
  CheckCircle2,
  Clock3,
  AlertTriangle,
  BarChart3,
  Megaphone,
  Eye,
  ExternalLink,
  ArrowUpRight,
  FileText,
} from "lucide-react";

import { useEffect, useState } from "react";
import {
  getDashboardCount,
  getLatestData,
} from "@/app/service/dashboardService";
import { getme } from "@/app/service/authService"; // 🟢 เพิ่มบริการดึงข้อมูลผู้ใช้

export default function Dashboardpage() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);

  const [count, setCount] = useState({
    news: 0,
    media: 0,
    activity: 0,
    post: 0,
    user: 0,
  });

  const [latestData, setLatestData] = useState({
    news: null,
    activity: null,
    media: null,
    post: null,
    user: null,
  });

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);

        // 1. ดึงข้อมูลผู้ใช้ปัจจุบันก่อน เพื่อเอารหัสแผนกมาใช้กรอง
        let deptId = undefined;
        try {
          const userDataRes = await getme();
          const userData = userDataRes?.data || userDataRes;
          setUser(userData);
          // ดึงไอดีกลุ่มงานหรือแผนก (ปรับKeyให้ตรงกับ Backend ของคุณ เช่น groupdepartment หรือ department_id)
          deptId = userData?.groupdepartment || userData?.department_id || userData?.group_department_id;
        } catch (authErr) {
          console.error("ไม่สามารถดึงข้อมูลผู้ใช้ได้:", authErr);
        }

        // 2. ส่ง deptId เข้าไปในฟังก์ชันดึงสถิติ เพื่อให้แสดงเฉพาะข้อมูลของแผนกตนเอง
        const [countRes, latestRes] = await Promise.all([
          getDashboardCount(deptId ? { group_department_id: deptId } : undefined),
          getLatestData(deptId ? { group_department_id: deptId } : undefined),
        ]);

        if (countRes) {
          setCount({
            news: Number(countRes.news || 0),
            media: Number(countRes.media || 0),
            activity: Number(countRes.activity || 0),
            post: Number(countRes.post || 0),
            user: Number(countRes.user || 0),
          });
        }

        if (latestRes?.data) {
          setLatestData({
            news: latestRes.data.news || null,
            activity: latestRes.data.activity || null,
            media: latestRes.data.media || null,
            post: latestRes.data.post || null,
            user: latestRes.data.user || null,
          });
        }
      } catch (err) {
        console.error("เกิดข้อผิดพลาดในการดึงข้อมูล Dashboard:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  // ==========================================
  // ข้อมูลสำหรับ Card
  // ==========================================
  const total =
    count.news +
    count.media +
    count.activity +
    count.post;
    count.user;

  const cards = [
    {
      title: "ข่าวประชาสัมพันธ์",
      value: count.news,
      icon: Newspaper,
      bg: "bg-sky-500",
      light: "bg-sky-50",
      text: "text-sky-600",
      percent: "+12%",
    },
    {
      title: "ข่าวสาร",
      value: count.media,
      icon: ImageIcon,
      bg: "bg-emerald-500",
      light: "bg-emerald-50",
      text: "text-emerald-600",
      percent: "+18%",
    },
    {
      title: "กิจกรรม",
      value: count.activity,
      icon: CalendarDays,
      bg: "bg-orange-400",
      light: "bg-orange-50",
      text: "text-orange-500",
      percent: "+5%",
    },
    {
      title: "บุคลากร",
      value: count.user,
      icon: Users,
      bg: "bg-red-500",
      light: "bg-red-50",
      text: "text-red-500",
      percent: "0%",
    },
  ];

  // ==========================================
  // ข้อมูลกราฟ (ตัวอย่างจำลอง)
  // ==========================================
  const chartData = [
    { month: "มี.ค. 69", news: 220, media: 180, activity: 82 },
    { month: "เม.ย. 69", news: 235, media: 185, activity: 70 },
    { month: "พ.ค. 69", news: 215, media: 165, activity: 68 },
    { month: "มิ.ย. 69", news: 210, media: 160, activity: 60 },
    { month: "ก.ค. 69", news: 205, media: 155, activity: 69 },
    { month: "ส.ค. 69", news: 210, media: 165, activity: 74 },
  ];

  // ==========================================
  // รายการล่าสุด
  // ==========================================
  const latestItems = [
    {
      id: latestData.news?.id,
      title: latestData.news?.title || latestData.news?.name || "ยังไม่มีข้อมูลข่าวประชาสัมพันธ์",
      type: "ข่าวประชาสัมพันธ์",
      date: latestData.news?.createdAt || latestData.news?.created_at || "-",
      status: "เผยแพร่",
      statusColor: "text-emerald-600 bg-emerald-50",
    },
    {
      id: latestData.activity?.id,
      title: latestData.activity?.title || latestData.activity?.name || "ยังไม่มีข้อมูลกิจกรรม",
      type: "กิจกรรม",
      date: latestData.activity?.createdAt || latestData.activity?.created_at || "-",
      status: "เผยแพร่",
      statusColor: "text-emerald-600 bg-emerald-50",
    },
    {
      id: latestData.media?.id,
      title: latestData.media?.title || latestData.media?.name || "ยังไม่มีข้อมูลข่าวสาร",
      type: "ข่าวสาร",
      date: latestData.media?.createdAt || latestData.media?.created_at || "-",
      status: "รอดำเนินการ",
      statusColor: "text-orange-600 bg-orange-50",
    },
    {
      id: latestData.post?.id,
      title: latestData.post?.title || latestData.post?.name || "ยังไม่มีข้อมูลโพสต์",
      type: "โพสต์",
      date: latestData.post?.createdAt || latestData.post?.created_at || "-",
      status: "เผยแพร่",
      statusColor: "text-emerald-600 bg-emerald-50",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50/80">
      <div className="max-w-[1500px] mx-auto px-3 sm:px-5 lg:px-7 pt-20 pb-8">

        {/* Header */}
        <div className="relative overflow-hidden rounded-3xl bg-white border border-slate-100 shadow-sm mb-5">
          <div className="absolute -right-20 -top-24 w-72 h-72 rounded-full bg-sky-100/60 blur-3xl" />
          <div className="absolute right-48 -bottom-28 w-72 h-72 rounded-full bg-pink-100/50 blur-3xl" />

          <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 p-5 sm:p-6 lg:p-7">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-sky-500 to-sky-600 flex items-center justify-center shadow-lg shadow-sky-200">
                <BarChart3 className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-800">
                  Dashboard
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 flex items-center gap-2">
                  <span>ระบบจัดการเว็บไซต์โรงพยาบาลอากาศอำนวย</span>
                  {loading ? (
                    <span className="text-sky-500 animate-pulse">(กำลังโหลดข้อมูลแผนก...)</span>
                  ) : (
                    user?.groupdepartmentName && (
                      <span className="font-semibold text-amber-600 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                        กลุ่มงาน: {user.groupdepartmentName}
                      </span>
                    )
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-100">
                <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow-sm">
                  <CalendarDays className="w-4 h-4 text-sky-500" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">วันนี้</p>
                  <p className="text-sm font-semibold text-slate-700">
                    {new Date().toLocaleDateString("th-TH", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-5">
          {cards.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="group relative bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        {item.title}
                      </p>
                      <h2 className="text-3xl sm:text-4xl font-bold text-slate-800 mt-1">
                        {item.value.toLocaleString()}
                      </h2>
                    </div>
                    <div className={`w-12 h-12 rounded-xl ${item.bg} flex items-center justify-center shadow-sm`}>
                      <Icon className="w-6 h-6 text-white" />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 mt-4">
                    <div className={`flex items-center gap-1 text-xs font-semibold ${item.text}`}>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      {item.percent}
                    </div>
                    <span className="text-[11px] text-slate-400">จากเดือนที่ผ่านมา</span>
                  </div>
                </div>
                <div className={`absolute bottom-0 left-0 right-0 h-1 ${item.bg}`} />
              </div>
            );
          })}
        </div>

        {/* Charts Section (คงรูปแบบดีไซน์เดิมของคุณไว้ทั้งหมด) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-5">
          {/* Bar Chart */}
          <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-sky-50 flex items-center justify-center">
                  <BarChart3 className="w-5 h-5 text-sky-500" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-800 text-sm sm:text-base">
                    สถิติข้อมูลเว็บไซต์ (แผนกของคุณ)
                  </h2>
                  <p className="text-[11px] text-slate-400">ข้อมูลย้อนหลัง 6 เดือน</p>
                </div>
              </div>
            </div>

            {/* Legend & Chart Graphic ตามโค้ดเดิมของคุณ */}
            <div className="flex flex-wrap items-center gap-4 mb-4 text-xs text-slate-500">
              <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-sky-500" />ข่าวประชาสัมพันธ์</div>
              <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-emerald-500" />ข่าวสาร</div>
              <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-orange-400" />กิจกรรม</div>
            </div>
            
            <div className="relative h-[280px]">
              <div className="absolute inset-0 flex flex-col justify-between">
                {[300, 250, 200, 150, 100, 50, 0].map((num) => (
                  <div key={num} className="flex items-center gap-2">
                    <span className="w-7 text-[9px] text-slate-400 text-right">{num}</span>
                    <div className="flex-1 border-t border-slate-100 border-dashed" />
                  </div>
                ))}
              </div>
              <div className="absolute left-9 right-2 bottom-6 top-2 flex items-end justify-between gap-2 sm:gap-4">
                {chartData.map((item) => (
                  <div key={item.month} className="flex-1 h-full flex items-end justify-center gap-0.5 sm:gap-1 relative">
                    <div className="w-2 sm:w-4 bg-sky-500 rounded-t-sm" style={{ height: `${(item.news / 300) * 100}%` }} />
                    <div className="w-2 sm:w-4 bg-emerald-500 rounded-t-sm" style={{ height: `${(item.media / 300) * 100}%` }} />
                    <div className="w-2 sm:w-4 bg-orange-400 rounded-t-sm" style={{ height: `${(item.activity / 300) * 100}%` }} />
                    <span className="absolute -bottom-5 text-[9px] sm:text-[10px] text-slate-400 whitespace-nowrap">{item.month}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Donut Chart */}
          <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-5">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-sky-50 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-sky-500" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-800 text-sm sm:text-base">ประเภทข้อมูลยอดนิยม</h2>
                  <p className="text-[11px] text-slate-400">สัดส่วนข้อมูลในแผนก</p>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row xl:flex-col 2xl:flex-row items-center justify-center gap-5">
              <div className="relative w-44 h-44 shrink-0">
                <div
                  className="absolute inset-0 rounded-full"
                  style={{
                    background: "conic-gradient(#3b82f6 0deg 92deg, #22c55e 92deg 173deg, #facc15 173deg 234deg, #f97316 234deg 280deg, #94a3b8 280deg 360deg)",
                  }}
                />
                <div className="absolute inset-[28px] bg-white rounded-full flex flex-col items-center justify-center shadow-inner">
                  <span className="text-2xl font-bold text-slate-800">{total.toLocaleString()}</span>
                  <span className="text-[11px] text-slate-400">รายการทั้งหมด</span>
                </div>
              </div>

              <div className="space-y-3 w-full">
                {[
                  { name: "ข่าวประชาสัมพันธ์", value: count.news, color: "bg-blue-500" },
                  { name: "ข่าวสาร", value: count.media, color: "bg-green-500" },
                  { name: "กิจกรรม", value: count.activity, color: "bg-yellow-400" },
                  { name: "โพสต์", value: count.post, color: "bg-orange-500" },
                ].map((item) => {
                  const percent = total > 0 ? ((item.value / total) * 100).toFixed(1) : "0.0";
                  return (
                    <div key={item.name} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-full ${item.color}`} />
                        <span className="text-xs text-slate-600 truncate">{item.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-slate-700">{item.value}</span>
                        <span className="text-[10px] text-slate-400">({percent}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Section (Latest Items) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-12 bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-sky-50 flex items-center justify-center">
                  <Clock3 className="w-5 h-5 text-sky-500" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-800 text-sm sm:text-base">
                    รายการล่าสุด (เฉพาะกลุ่มงานของคุณ)
                  </h2>
                  <p className="text-[11px] text-slate-400">ข้อมูลที่มีการเพิ่มหรือแก้ไขล่าสุดในแผนก</p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/80 text-slate-500 text-xs">
                    <th className="text-left px-4 py-3 font-semibold">#</th>
                    <th className="text-left px-4 py-3 font-semibold">วันที่</th>
                    <th className="text-left px-4 py-3 font-semibold">เรื่อง</th>
                    <th className="text-left px-4 py-3 font-semibold">ประเภท</th>
                    <th className="text-left px-4 py-3 font-semibold">สถานะ</th>
                    <th className="text-center px-4 py-3 font-semibold">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {latestItems.map((item, index) => (
                    <tr key={`${item.type}-${index}`} className="hover:bg-sky-50/40 transition-colors">
                      <td className="px-4 py-3 text-xs text-slate-400">{index + 1}</td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDate(item.date)}</td>
                      <td className="px-4 py-3">
                        <p className="text-xs sm:text-sm font-medium text-slate-700 max-w-[350px] truncate">
                          {item.title}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-[10px] px-2 py-1 rounded-full bg-slate-100 text-slate-600">
                          {item.type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-[10px] px-2 py-1 rounded-full font-medium ${item.statusColor}`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button className="w-7 h-7 rounded-lg bg-sky-50 hover:bg-sky-100 flex items-center justify-center">
                            <Eye className="w-3.5 h-3.5 text-sky-500" />
                          </button>
                          <button className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 flex items-center justify-center">
                            <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

// Format Date
function formatDate(date) {
  if (!date || date === "-") return "-";
  try {
    const d = new Date(date);
    if (isNaN(d.getTime())) return date;
    return d.toLocaleDateString("th-TH", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return date;
  }
}