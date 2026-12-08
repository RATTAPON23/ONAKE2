"use client";

import { Search, User, LogIn, FilePlus2, Download, Shield } from "lucide-react";
import SecureImage from "@/app/components/SecureImage";
import axiosCon from "@/app/config/axiosCon";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { decrypt } from "@/app/lib/crypto";

export default function Page() {
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState(10);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [date, setDate] = useState("");
  const queryClient = useQueryClient();
  const fetchLogs = async () => {
    const res = await axiosCon.get("/log", {
      params: {
        page: page + 1,
        rows,
        search,
        action,
        date,
      },
    });
    // 🟢 ถอดรหัสข้อมูลก่อนส่งออก (กรณี res.data เป็น String ที่ถูกรหัส)
    try {
      const decryptedData = await decrypt(res.data.data);
      // ถ้าถอดออกมาแล้วเป็น JSON String ให้ JSON.parse ด้วย
      return typeof decryptedData === "string"
        ? JSON.parse(decryptedData)
        : decryptedData;
    } catch (error) {
      console.error("Decryption failed:", error);
      return { data: [], total: 0 };
    }
  };

  const { data: logData } = useQuery({
    queryKey: ["log", page, rows, search, action, date],
    queryFn: fetchLogs,
  });
  const logs = logData?.data ?? [];
  const totalRecords = logData?.total ?? 0;

  const fetchSummary = async () => {
    try {
      const res = await axiosCon.get("/log/summary");
      // 🟢 ถอดรหัสข้อมูลก้อนใหญ่
      const decryptedData = await decrypt(res.data.data);

      // ถ้าผลลัพธ์เป็น String ให้ parse เป็น JSON object
      return typeof decryptedData === "string"
        ? JSON.parse(decryptedData)
        : decryptedData;
    } catch (error) {
      console.error("Error decrypting summary:", error);
      return null; // หรือใส่ default object เช่น { totalLogs: 0 } เผื่อไว้
    }
  };
  const { data: summary } = useQuery({
    queryKey: ["log-summary"],
    queryFn: fetchSummary,
  });

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-800">
          ประวัติการใช้งานระบบ
        </h1>

        <p className="text-slate-500 mt-2">
          ตรวจสอบกิจกรรมและการเข้าใช้งานของผู้ใช้งาน
        </p>
      </div>

      {/* Summary */}
      <div className="grid md:grid-cols-4 gap-5 mb-8">
        <Card
          title="ผู้ใช้งาน"
          value={summary?.users ?? 0}
          icon={<User />}
          color="sky"
        />

        <Card
          title="Login"
          value={summary?.login ?? 0}
          icon={<LogIn />}
          color="emerald"
        />

        <Card
          title="เพิ่มข้อมูล"
          value={summary?.create ?? 0}
          icon={<FilePlus2 />}
          color="pink"
        />

        <Card
          title="ดาวน์โหลด"
          value={summary?.download ?? 0}
          icon={<Download />}
          color="amber"
        />
      </div>

      {/* Search */}
      <div className="bg-white rounded-2xl shadow p-5 mb-6">
        <div className="flex gap-4 flex-wrap">
          <div className="relative flex-1 min-w-[250px]">
            <Search
              className="absolute left-3 top-3 text-slate-400"
              size={18}
            />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-xl border"
              placeholder="ค้นหาผู้ใช้ หรือรายละเอียด..."
            />
          </div>

          <select
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className="border rounded-xl px-4"
          >
            <option value="">ทั้งหมด</option>
            <option value="LOGIN">Login</option>
            <option value="CREATE">เพิ่มข้อมูล</option>
            <option value="UPDATE">แก้ไข</option>
            <option value="DELETE">ลบ</option>
            <option value="DOWNLOAD">ดาวน์โหลด</option>
          </select>

          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="border rounded-xl px-4"
          />

          <button
            onClick={() => setPage(0)}
            className="px-6 rounded-xl bg-sky-500 text-white"
          >
            ค้นหา
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow overflow-hidden p-4">
        <DataTable
          value={logs}
          paginator
          lazy
          first={page * rows}
          rows={rows}
          totalRecords={totalRecords}
          rowsPerPageOptions={[10, 20, 50, 100]}
          onPage={(e) => {
            setPage(e.page);
            setRows(e.rows);
          }}
          stripedRows
          responsiveLayout="scroll"
          emptyMessage="ไม่พบข้อมูล"
        >
          <Column
            header="เวลา"
            body={(rowData) =>
              new Date(rowData.createdAt).toLocaleString("th-TH")
            }
          />

          <Column
            field="userId"
            header="รหัสผู้ใช้"
            body={(rowData) => (
              <span className="px-3 py-1 rounded bg-green-100 text-green-700 text-sm">
                {rowData.userId}
              </span>
            )}
          />

          <Column field="username" header="ผู้ใช้" />

          <Column
            header="การทำงาน"
            body={(rowData) => (
              <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-700 text-sm">
                {rowData.action}
              </span>
            )}
          />

          <Column field="detail" header="รายละเอียด" />

          <Column field="ipAddress" header="IP" />
        </DataTable>
      </div>
    </div>
  );
}

function Card({ title, value, icon, color }) {
  const colors = {
    sky: "bg-sky-100 text-sky-600",
    emerald: "bg-emerald-100 text-emerald-600",
    pink: "bg-pink-100 text-pink-600",
    amber: "bg-amber-100 text-amber-600",
  };

  return (
    <div className="bg-white rounded-2xl shadow p-6 flex justify-between items-center">
      <div>
        <p className="text-slate-500">{title}</p>
        <h2 className="text-3xl font-bold mt-2">{value}</h2>
      </div>

      <div
        className={`w-14 h-14 rounded-xl flex items-center justify-center ${
          colors[color]
        }`}
      >
        {icon}
      </div>
    </div>
  );
}
