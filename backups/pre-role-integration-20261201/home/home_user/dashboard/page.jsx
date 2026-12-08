"use client";

import {
  Newspaper,
  CalendarDays,
  Image as ImageIcon,
  Users,
  Clock3,
  BarChart3,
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
import { getme } from "@/app/service/authService"; // ดึงข้อมูลผู้ใช้ปัจจุบัน

export default function UserDashboardpage() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);

  const [count, setCount] = useState({
    news: 0,
    media: 0,
    activity: 0,
    post: 0,
  });

  const [latestData, setLatestData] = useState({
    news: null,
    activity: null,
    media: null,
    post: null,
  });

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);

        // 1. ดึงข้อมูลผู้ใช้ปัจจุบัน เพื่อเอา userId มาใช้กรองเฉพาะของตัวเอง
        let currentUserId = undefined;
        try {
          const userDataRes = await getme();
          const userData = userDataRes?.data || userDataRes;
          setUser(userData);
          // ดึง userId (ปรับKeyให้ตรงกับ Backend เช่น userId หรือ id)
          currentUserId = userData?.userId || userData?.id;
        } catch (authErr) {
          console.error("ไม่สามารถดึงข้อมูลผู้ใช้ได้:", authErr);
        }

        // 2. ส่ง userId เข้าไปใน API เพื่อดึงเฉพาะสถิติและข้อมูลของตัวเอง
        const queryParam = currentUserId ? { userId: currentUserId } : undefined;

        const [countRes, latestRes] = await Promise.all([
          getDashboardCount(queryParam),
          getLatestData(queryParam),
        ]);

        if (countRes) {
          setCount({
            news: Number(countRes.news || 0),
            media: Number(countRes.media || 0),
            activity: Number(countRes.activity || 0),
            post: Number(countRes.post || 0),
          });
        }

        if (latestRes?.data) {
          setLatestData({
            news: latestRes.data.news || null,
            activity: latestRes.data.activity || null,
            media: latestRes.data.media || null,
            post: latestRes.data.post || null,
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

  // ข้อมูลสำหรับ Card
  const total =
    count.news +
    count.media +
    count.activity +
    count.post;

  const cards = [
    {
      title: "ข่าวประชาสัมพันธ์ของฉัน",
      value: count.news,
      icon: Newspaper,
      bg: "bg-sky-500",
      light: "bg-sky-50",
      text: "text-sky-600",
      percent: "ส่วนตัว",
    },
    {
      title: "ข่าวสารของฉัน",
      value: count.media,
      icon: ImageIcon,
      bg: "bg-emerald-500",
      light: "bg-emerald-50",
      text: "text-emerald-600",
      percent: "ส่วนตัว",
    },
    {
      title: "กิจกรรมของฉัน",
      value: count.activity,
      icon: CalendarDays,
      bg: "bg-orange-400",
      light: "bg-orange-50",
      text: "text-orange-500",
      percent: "ส่วนตัว",
    },
    {
      title: "โพสต์ทั้งหมดของฉัน",
      value: total,
      icon: Users,
      bg: "bg-purple-500",
      light: "bg-purple-50",
      text: "text-purple-600",
      percent: "รวม",
    },
  ];

  // รายการล่าสุดส่วนตัว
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
                  Dashboard ส่วนตัว
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 flex items-center gap-2">
                  <span>ระบบจัดการเว็บไซต์โรงพยาบาลอากาศอำนวย</span>
                  {loading ? (
                    <span className="text-sky-500 animate-pulse">(กำลังโหลดข้อมูลของคุณ...)</span>
                  ) : (
                    user?.username && (
                      <span className="font-semibold text-sky-600 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
                        ผู้ใช้งาน: {user.username}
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
                    <span className="text-[11px] text-slate-400">ข้อมูลของคุณเอง</span>
                  </div>
                </div>
                <div className={`absolute bottom-0 left-0 right-0 h-1 ${item.bg}`} />
              </div>
            );
          })}
        </div>

        {/* Donut Chart / Summary Section */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-5">
          <div className="xl:col-span-12 bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-5">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-sky-50 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-sky-500" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-800 text-sm sm:text-base">สัดส่วนผลงานที่คุณสร้าง</h2>
                  <p className="text-[11px] text-slate-400">เปรียบเทียบประเภทเนื้อหาที่คุณลงในระบบ</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              {[
                { name: "ข่าวประชาสัมพันธ์", value: count.news, color: "bg-sky-500" },
                { name: "ข่าวสาร", value: count.media, color: "bg-emerald-500" },
                { name: "กิจกรรม", value: count.activity, color: "bg-orange-400" },
                { name: "โพสต์", value: count.post, color: "bg-purple-500" },
              ].map((item) => {
                const percent = total > 0 ? ((item.value / total) * 100).toFixed(1) : "0.0";
                return (
                  <div key={item.name} className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex flex-col justify-between">
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`w-3 h-3 rounded-full ${item.color}`} />
                      <span className="text-xs font-medium text-slate-600">{item.name}</span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-bold text-slate-800">{item.value}</span>
                      <span className="text-xs text-slate-400">({percent}%)</span>
                    </div>
                  </div>
                );
              })}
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
                    รายการล่าสุดที่คุณสร้าง
                  </h2>
                  <p className="text-[11px] text-slate-400">ประวัติการสร้างเนื้อหาล่าสุดของคุณ</p>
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