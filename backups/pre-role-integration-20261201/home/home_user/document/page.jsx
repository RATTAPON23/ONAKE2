"use client";

import React, { useState, useEffect } from "react";
import {
  Plus,
  Search,
  FileText,
  Eye,
  Edit2,
  Trash2,
  X,
  Upload,
  Calendar,
  AlertCircle,
  User,
  Loader2,
  Milestone,
  Lock,
} from "lucide-react";
import axiosCon from "@/app/config/axiosCon";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Swal from "sweetalert2";
import { decrypt } from "@/app/lib/crypto";

export default function EthicsManagementPage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState("");
  const [isPdfLoading, setIsPdfLoading] = useState(false);

  const [formData, setFormData] = useState({
    id: null,
    title: "",
    recoder_name: "",
    file: null,
    status: "ไม่เผยแพร่", // ล็อคสถานะเริ่มต้นเป็น ไม่เผยแพร่
  });

  // 1. Fetch ข้อมูลแบบ Decrypted
  const fetchEthicsClubs = async () => {
    const res = await axiosCon.get("/ethics/findallE");
    const decrypted = await decrypt(res.data.data);
    const parsed =
      typeof decrypted === "string" ? JSON.parse(decrypted) : decrypted;

    if (Array.isArray(parsed)) {
      return parsed;
    }

    if (parsed && typeof parsed === "object") {
      if (Array.isArray(parsed.data)) return parsed.data;
      if (Array.isArray(parsed.result)) return parsed.result;
      if (Array.isArray(parsed.rows)) return parsed.rows;

      return [parsed];
    }

    return [];
  };

  const { data: ethicsList = [], isLoading } = useQuery({
    queryKey: ["ethicsclub"],
    queryFn: fetchEthicsClubs,
  });

  // 2. Mutations
  const createMutation = useMutation({
    mutationFn: async (data) => {
      const form = new FormData();
      form.append("title", data.title || "");
      form.append("recoder_name", data.recoder_name || "");
      // 💡 ส่งสถานะเป็น "ไม่เผยแพร่" เสมอสำหรับการสร้างใหม่โดย User
      form.append("status", "ไม่เผยแพร่");

      if (data.file) form.append("image", data.file);

      return await axiosCon.post("/ethics", form);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ethicsclub"] });
      setIsFormModalOpen(false);
      Swal.fire({
        title: "ส่งอนุมัติเรียบร้อยแล้ว",
        text: "เอกสารของคุณถูกบันทึกและอยู่ระหว่างรอผู้ดูแลระบบอนุมัติ",
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });
    },
    onError: (err) => {
      Swal.fire({
        title: "เกิดข้อผิดพลาด",
        text: err.response?.data?.message || "ไม่สามารถเพิ่มข้อมูลได้",
        icon: "error",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data) => {
      const form = new FormData();
      form.append("title", data.title || "");
      form.append("recoder_name", data.recoder_name || "");
      // 💡 ล็อคสถานะไว้ที่ "ไม่เผยแพร่" เมื่อมีการปรับเปลี่ยนแก้ไขโดย User
      form.append("status", "ไม่เผยแพร่");

      if (data.file) form.append("image", data.file);

      return await axiosCon.put(`/ethics/${data.id}`, form);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ethicsclub"] });
      setIsFormModalOpen(false);
      Swal.fire({
        title: "แก้ไขสำเร็จ",
        text: "ข้อมูลถูกอัปเดตและส่งเข้าสู่ระบบรออนุมัติอีกครั้ง",
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });
    },
    onError: (err) => {
      Swal.fire({
        title: "เกิดข้อผิดพลาด",
        text: err.response?.data?.message || "ไม่สามารถแก้ไขข้อมูลได้",
        icon: "error",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      return await axiosCon.delete(`/ethics/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ethicsclub"] });
      Swal.fire({
        title: "ลบสำเร็จ",
        text: "ลบรายการเรียบร้อยแล้ว",
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    },
    onError: (err) => {
      Swal.fire({
        title: "เกิดข้อผิดพลาด",
        text: err.response?.data?.message || "ไม่สามารถลบข้อมูลได้",
        icon: "error",
      });
    },
  });

  // Handlers
  const filteredItems = Array.isArray(ethicsList)
    ? ethicsList.filter((item) => {
        const title = item.title || "";
        const recoder = item.recoder_name || item.recoderName || "";
        return (
          title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          recoder.toLowerCase().includes(searchTerm.toLowerCase())
        );
      })
    : [];

  const handleOpenCreate = () => {
    setFormData({
      id: null,
      title: "",
      recoder_name: "",
      file: null,
      status: "ไม่เผยแพร่",
    });
    setIsFormModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setFormData({
      id: item.id,
      title: item.title,
      recoder_name: item.recoder_name || item.recoderName || "",
      file: null,
      status: item.status || "ไม่เผยแพร่",
    });
    setIsFormModalOpen(true);
  };

  const handleOpenPreview = (item) => {
    setSelectedItem(item);
    setIsPreviewModalOpen(true);
  };

  const handleDelete = (id) => {
    Swal.fire({
      title: "ยืนยันการลบ?",
      text: "คุณแน่ใจหรือไม่ว่าต้องการลบเอกสารนี้?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "ลบ",
      cancelButtonText: "ยกเลิก",
    }).then((result) => {
      if (result.isConfirmed) {
        deleteMutation.mutate(id);
      }
    });
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (formData.id) {
      updateMutation.mutate(formData);
    } else {
      createMutation.mutate(formData);
    }
  };

  useEffect(() => {
    let currentUrl = "";

    const fetchPdfBlob = async () => {
      if (!selectedItem?.id || !isPreviewModalOpen) return;

      try {
        setIsPdfLoading(true);
        const res = await axiosCon.get(`/ethics/view/${selectedItem.id}`, {
          responseType: "blob",
        });

        const blob = new Blob([res.data], {
          type: res.headers["content-type"] || "application/pdf",
        });
        currentUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(currentUrl);
      } catch (error) {
        console.error("Error loading file blob:", error);
      } finally {
        setIsPdfLoading(false);
      }
    };

    fetchPdfBlob();

    return () => {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
      setPdfBlobUrl("");
    };
  }, [selectedItem, isPreviewModalOpen]);

  return (
    <div className="min-h-screen bg-slate-50 p-6 sm:p-10 mt-4">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
              <FileText className="text-sky-600" />
              จัดการข้อมูลกลุ่มงานจริยธรรม (Ethics Club)
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              เพิ่ม ลบ แก้ไข และจัดการเอกสารไฟล์ PDF เกี่ยวกับชมรมจริยธรรม
            </p>
          </div>

          <button
            onClick={handleOpenCreate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-medium text-sm rounded-xl transition shadow-sm"
          >
            <Plus size={18} />
            <span>เพิ่มเอกสารใหม่</span>
          </button>
        </div>

        {/* Search Bar */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={18}
            />
            <input
              type="text"
              placeholder="ค้นหาชื่อเรื่อง หรือชื่อผู้บันทึก..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition"
            />
          </div>
        </div>

        {/* Data Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          {isLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="animate-spin text-sky-600" size={36} />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase font-semibold">
                    <th className="py-4 px-6">ชื่อเรื่อง / ชื่อไฟล์</th>
                    <th className="py-4 px-4">ผู้บันทึก</th>
                    <th className="py-4 px-4">วันที่บันทึก</th>
                    <th className="py-4 px-4 text-center">สถานะ</th>
                    <th className="py-4 px-6 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredItems && filteredItems.length > 0 ? (
                    filteredItems.map((item, index) => {
                      const rawDate =
                        item.createdAt || item.created_at || item.created_date;
                      const recoderName =
                        item.recoder_name || item.recoderName || "ไม่ระบุ";
                      const currentStatus = item.status || "ไม่เผยแพร่";

                      return (
                        <tr
                          key={item.id || index}
                          className="hover:bg-slate-50/80 transition"
                        >
                          <td className="py-4 px-6">
                            <div className="flex items-start gap-3">
                              <div className="p-2 bg-rose-50 text-rose-600 rounded-lg mt-0.5 shrink-0">
                                <FileText size={20} />
                              </div>
                              <div>
                                <div className="font-semibold text-slate-800">
                                  {item.title || "ไม่มีชื่อเรื่อง"}
                                </div>
                                <div className="text-xs text-slate-400 mt-0.5">
                                  {item.file_name || item.fileName || "-"}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 text-slate-700 text-xs font-medium rounded-full">
                              <User size={13} className="text-slate-500" />
                              {recoderName}
                            </span>
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap text-slate-500 text-xs">
                            <div className="flex items-center gap-1">
                              <Calendar size={14} />
                              {rawDate
                                ? new Date(rawDate).toLocaleDateString(
                                    "th-TH",
                                    {
                                      year: "numeric",
                                      month: "short",
                                      day: "numeric",
                                    }
                                  )
                                : "-"}
                            </div>
                          </td>
                          {/* 🟢 คอลัมน์แสดงสถานะ */}
                          <td className="py-4 px-4 whitespace-nowrap text-center">
                            {currentStatus === "เผยแพร่" ||
                            currentStatus === "published" ? (
                              <span className="px-3 py-1 bg-emerald-100 text-emerald-700 text-xs font-semibold rounded-full">
                                เผยแพร่แล้ว
                              </span>
                            ) : (
                              <span className="px-3 py-1 bg-amber-100 text-amber-700 text-xs font-semibold rounded-full">
                                ไม่เผยแพร่ (รออนุมัติ)
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-6 whitespace-nowrap text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => handleOpenPreview(item)}
                                title="ดูเอกสาร PDF"
                                className="p-2 text-slate-600 hover:text-sky-600 hover:bg-sky-50 rounded-lg transition"
                              >
                                <Eye size={18} />
                              </button>
                              <button
                                onClick={() => handleOpenEdit(item)}
                                title="แก้ไข"
                                className="p-2 text-slate-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition"
                              >
                                <Edit2 size={18} />
                              </button>
                              <button
                                onClick={() => handleDelete(item.id)}
                                title="ลบ"
                                className="p-2 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                              >
                                <Trash2 size={18} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-12 text-center text-slate-400"
                      >
                        <AlertCircle className="mx-auto mb-2" size={32} />
                        ไม่พบข้อมูลเอกสาร
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 🟢 MODAL 1: ฟอร์ม เพิ่ม / แก้ไข เอกสาร */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="font-bold text-slate-800 text-lg">
                {formData.id
                  ? "แก้ไขเอกสารจริยธรรม"
                  : "เพิ่มเอกสารจริยธรรมใหม่"}
              </h3>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  หัวข้อ / ชื่อเรื่อง *
                </label>
                <input
                  type="text"
                  required
                  placeholder="เช่น รายงานผลการดำเนินงานชมรมจริยธรรม..."
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ชื่อผู้บันทึกข้อมูล *
                </label>
                <input
                  type="text"
                  required
                  placeholder="เช่น นายสมชาย ใจดี"
                  value={formData.recoder_name}
                  onChange={(e) =>
                    setFormData({ ...formData, recoder_name: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
                />
              </div>

              {/* 🟢 สถานะแบบ Read-Only */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  สถานะเอกสาร
                </label>
                <div className="flex items-center justify-between px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800 font-medium">
                  <span className="flex items-center gap-1.5">
                    <Lock size={15} className="text-amber-600" />
                    ไม่เผยแพร่ (รอการตรวจสอบและอนุมัติ)
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  * เอกสารจะถูกปรับเป็นสถานะ "เผยแพร่" โดยผู้ดูแลระบบ (Admin)
                  หลังจากการตรวจสอบ
                </span>
              </div>

              {/* Upload PDF */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {formData.id ? "เปลี่ยนไฟล์ PDF (ถ้ามี)" : "แนบไฟล์ PDF *"}
                </label>
                <div className="relative border-2 border-dashed border-slate-200 hover:border-sky-400 rounded-xl p-4 text-center cursor-pointer transition bg-slate-50 hover:bg-sky-50/50">
                  <Upload className="mx-auto text-slate-400 mb-1" size={24} />
                  <span className="text-xs text-slate-600 block">
                    คลิกเพื่อเลือกไฟล์ PDF หรือลากไฟล์มาวาง
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-1">
                    รองรับไฟล์ .pdf เท่านั้น
                  </span>
                  <input
                    type="file"
                    accept=".pdf"
                    required={!formData.id}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    onChange={(e) =>
                      setFormData({ ...formData, file: e.target.files[0] })
                    }
                  />
                </div>
                {formData.file && (
                  <p className="text-xs text-emerald-600 mt-2 font-medium">
                    ✓ เลือกไฟล์แล้ว: {formData.file.name}
                  </p>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs rounded-xl transition"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={
                    createMutation.isPending || updateMutation.isPending
                  }
                  className="px-5 py-2 bg-sky-600 hover:bg-sky-700 text-white font-medium text-xs rounded-xl transition shadow-sm flex items-center gap-1.5"
                >
                  {(createMutation.isPending || updateMutation.isPending) && (
                    <Loader2 className="animate-spin" size={14} />
                  )}
                  <span>บันทึกข้อมูล</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 🟢 MODAL 2: ดูรายละเอียด & PDF Previewer */}
      {isPreviewModalOpen && selectedItem && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-lg w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">{selectedItem.title}</h3>
              <button
                onClick={() => setIsPreviewModalOpen(false)}
                className="p-1 hover:bg-slate-100 rounded-full"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body: iframe ส่วนพรีวิว */}
            <div className="flex-1 bg-slate-200 relative">
              {isPdfLoading ? (
                <div className="flex items-center justify-center h-full text-slate-600 gap-2">
                  <Loader2 className="w-6 h-6 animate-spin" />
                  <span>กำลังโหลดเอกสาร...</span>
                </div>
              ) : pdfBlobUrl ? (
                <iframe
                  src={`${pdfBlobUrl}#toolbar=1`}
                  className="w-full h-full border-none"
                  title={selectedItem.title}
                />
              ) : (
                <div className="flex items-center justify-center h-full text-red-500">
                  ไม่สามารถโหลดเอกสารได้
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}