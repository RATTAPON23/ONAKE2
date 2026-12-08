"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import axios from "../../../config/axiosCon";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Dropdown } from "primereact/dropdown";
import { FileUpload } from "primereact/fileupload";
import Swal from "sweetalert2";
import { useQuery } from "@tanstack/react-query";
import { decrypt } from "@/app/lib/crypto";

// --- SUB-COMPONENT: พรีวิวรูปภาพเพื่อป้องกัน Memory Leak & Error ---
function SingleImagePreview({ fileOrUrl, onRemove }) {
  const previewUrl = useMemo(() => {
    if (!fileOrUrl) return null;
    // ถ้าเป็น File/Blob ให้สร้าง URL
    if (fileOrUrl instanceof File || fileOrUrl instanceof Blob) {
      return URL.createObjectURL(fileOrUrl);
    }
    // ถ้าเป็น String URL อยู่แล้วให้ใช้ได้เลย
    return fileOrUrl;
  }, [fileOrUrl]);

  // Clean up ObjectURL คืนค่า Memory
  useEffect(() => {
    return () => {
      if (
        previewUrl &&
        (fileOrUrl instanceof File || fileOrUrl instanceof Blob)
      ) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl, fileOrUrl]);

  if (!previewUrl) return null;

  return (
    <div className="mt-3 relative inline-block">
      <img
        src={previewUrl}
        alt="preview"
        className="w-52 h-36 object-cover rounded-lg border shadow-sm"
      />
      <button
        type="button"
        onClick={onRemove}
        className="mt-2 text-xs text-red-500 hover:text-red-700 font-medium block"
      >
        ✕ ลบรูปนี้ / เลือกใหม่
      </button>
    </div>
  );
}

const INITIAL_FORM_STATE = {
  id: "",
  title: "",
  detail: "",
  type: "",
  status: "published",
  image: "",
};

export default function PostManagementPage() {
  const [globalFilter, setGlobalFilter] = useState("");

  // Dialog Visibility States
  const [visibleView, setVisibleView] = useState(false);
  const [visibleEdit, setVisibleEdit] = useState(false);
  const [visibleAdd, setVisibleAdd] = useState(false);

  // Selection & Image States
  const [selectedPost, setSelectedPost] = useState(null);
  const [imageFile, setImageFile] = useState(null); // เก็บเฉพาะ File วัตถุจริง
  const [existingImageUrl, setExistingImageUrl] = useState(""); // เก็บเฉพาะ String URL เดิม

  const fileUploadRef = useRef(null);
  const [statusOptions, setStatusOptions] = useState([]);
  const [typeOptions, setTypeOptions] = useState([]);

  const [formData, setFormData] = useState(INITIAL_FORM_STATE);

  // Fetch Options
  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const res = await axios.get("/web/option");
        if (res.data?.status) {
          const rawTypes = res.data.data.types || [];
          const normalizedTypes = rawTypes.map((item) => {
            if (typeof item === "string") return { label: item, value: item };
            return {
              label: item.label || item.name || item.title || item.value || "",
              value: item.value ?? item.id ?? item.name ?? "",
            };
          });

          const rawStatuses = res.data.data.statuses || [];
          const normalizedStatuses = rawStatuses.map((item) => {
            if (typeof item === "string") return { label: item, value: item };
            return {
              label: item.label || item.name || item.title || item.value || "",
              value: item.value ?? item.id ?? item.name ?? "",
            };
          });

          setTypeOptions(normalizedTypes);
          setStatusOptions(normalizedStatuses);
        }
      } catch (err) {
        console.error("Error fetching options:", err);
      }
    };
    fetchOptions();
  }, []);

  const handleRemoveImage = () => {
    setImageFile(null);
    setExistingImageUrl("");
    if (fileUploadRef.current) {
      fileUploadRef.current.clear();
    }
  };

  const resetForm = () => {
    setFormData(INITIAL_FORM_STATE);
    setImageFile(null);
    setExistingImageUrl("");
    if (fileUploadRef.current) {
      fileUploadRef.current.clear();
    }
  };

  // ดึงข้อมูล Posts ทั้งหมด
  const fetchPosts = async () => {
    const res = await axios.get("/post");
    const decrypted = await decrypt(res.data.data);
    return typeof decrypted === "string" ? JSON.parse(decrypted) : decrypted;
  };

  const {
    data: posts = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["posts"],
    queryFn: fetchPosts,
  });

  // Action Handlers
  const handleSavePost = async () => {
    try {
      const missing = [];
      if (!formData.title.trim()) missing.push("หัวข้อโพสต์");
      if (!formData.detail.trim()) missing.push("รายละเอียด");
      if (!formData.type) missing.push("ประเภทโพสต์");
      if (!formData.status) missing.push("สถานะ");

      if (missing.length > 0) {
        Swal.fire({
          icon: "warning",
          title: "กรอกข้อมูลไม่ครบถ้วน",
          html: `กรุณากรอก:<br><b>${missing.join("<br>")}</b>`,
        });
        return;
      }

      const form = new FormData();
      form.append("title", formData.title);
      form.append("detail", formData.detail);
      form.append("type", formData.type);
      form.append("status", formData.status);

      if (imageFile) {
        form.append("image", imageFile);
      }

      await axios.post("/post", form);

      Swal.fire({
        icon: "success",
        title: "สร้างโพสต์สำเร็จ",
        timer: 1500,
        showConfirmButton: false,
      });

      refetch();
      setVisibleAdd(false);
      resetForm();
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถบันทึกโพสต์ได้",
      });
    }
  };

  const handleUpdatePost = async () => {
    try {
      const form = new FormData();
      form.append("id", formData.id);
      form.append("title", formData.title);
      form.append("detail", formData.detail);
      form.append("type", formData.type);
      form.append("status", formData.status);

      if (imageFile) {
        form.append("image", imageFile);
      }

      await axios.put(`/post/${formData.id}`, form);

      refetch();
      setVisibleEdit(false);
      resetForm();

      Swal.fire({
        icon: "success",
        title: "แก้ไขโพสต์สำเร็จ",
        text: "ข้อมูลโพสต์ได้รับการอัปเดตเรียบร้อยแล้ว",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "แก้ไขไม่สำเร็จ",
        text: "เกิดข้อผิดพลาดในการอัปเดตข้อมูล",
      });
    }
  };

  const handleDeletePost = async (id) => {
    const result = await Swal.fire({
      title: "ยืนยันการลบโพสต์?",
      text: "หากลบแล้ว จะไม่สามารถกู้คืนโพสต์นี้ได้อีก",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "🗑️ ลบข้อมูล",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#6b7280",
      reverseButtons: true,
    });

    if (!result.isConfirmed) return;

    try {
      await axios.delete(`/post/${id}`);
      Swal.fire({
        icon: "success",
        title: "ลบโพสต์สำเร็จ",
        timer: 1500,
        showConfirmButton: false,
      });
      refetch();
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถลบโพสต์ได้",
      });
    }
  };

  // Render Table Columns & Templates
  const titleBody = (row) => (
    <div className="max-w-[240px] truncate font-medium" title={row.title}>
      {row.title}
    </div>
  );

  const actionBody = (rowData) => (
    <div className="flex gap-2">
      <Button
        icon="pi pi-eye"
        rounded
        text
        severity="info"
        onClick={() => {
          setSelectedPost(rowData);
          setVisibleView(true);
        }}
      />
      <Button
        icon="pi pi-pencil"
        rounded
        text
        severity="warning"
        onClick={() => {
          setSelectedPost(rowData);
          setFormData({
            id: rowData.id,
            title: rowData.title || "",
            detail: rowData.detail || "",
            type: rowData.type || "",
            status: rowData.status || "published",
            image: rowData.image || "",
          });
          setImageFile(null);
          setExistingImageUrl(rowData.image || "");
          setVisibleEdit(true);
        }}
      />
      <Button
        icon="pi pi-trash"
        rounded
        text
        severity="danger"
        onClick={() => handleDeletePost(rowData.id)}
      />
    </div>
  );

  return (
    <div className="space-y-6 mt-25">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-800">
            จัดการโพสต์ (Post Management)
          </h1>
          <p className="text-slate-500 mt-1">
            จัดการโพสต์และข่าวสารทั้งหมดบนระบบ
          </p>
        </div>
        <Button
          label="สร้างโพสต์ใหม่"
          icon="pi pi-plus"
          className="border-0 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-500 hover:opacity-90"
          onClick={() => {
            resetForm();
            setVisibleAdd(true);
          }}
        />
      </div>

      {/* Filter / Search Bar */}
      <div className="bg-white rounded-md p-2 shadow-sm flex gap-3">
        <div className="flex-1">
          <InputText
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="🔍 ค้นหาโพสต์ (หัวข้อ, ประเภท)..."
            className="w-full h-12 rounded-xl"
          />
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-md shadow-sm overflow-hidden">
        <DataTable
          value={posts}
          paginator
          rows={10}
          rowsPerPageOptions={[5, 10, 20, 50]}
          stripedRows
          scrollable
          removableSort
          loading={isLoading}
          globalFilter={globalFilter}
          globalFilterFields={["title", "type", "status", "username"]}
          emptyMessage="ไม่พบข้อมูลโพสต์"
        >
          <Column
            field="title"
            header="หัวข้อโพสต์"
            body={titleBody}
            sortable
            style={{ minWidth: "240px" }}
          />
          <Column
            header="รูปภาพ"
            style={{ minWidth: "100px" }}
            body={(rowData) =>
              rowData.image ? (
                <img
                  src={rowData.image}
                  alt="Post Cover"
                  className="w-16 h-12 object-cover rounded border shrink-0"
                />
              ) : (
                <span className="text-slate-400 text-sm whitespace-nowrap">
                  ไม่มีรูปภาพ
                </span>
              )
            }
          />
          <Column
            field="type"
            header="ประเภท"
            sortable
            style={{ minWidth: "140px" }}
          />
          <Column
            field="status"
            header="สถานะ"
            sortable
            style={{ minWidth: "130px" }}
            body={(rowData) => {
              const statusMap = {
                published: "bg-emerald-100 text-emerald-700",
                draft: "bg-amber-100 text-amber-700",
                archived: "bg-slate-100 text-slate-700",
              };
              return (
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${
                    statusMap[rowData.status] || "bg-gray-100 text-gray-700"
                  }`}
                >
                  {rowData.status}
                </span>
              );
            }}
          />
          <Column
            field="username"
            header="สร้างโดย"
            sortable
            style={{ minWidth: "140px" }}
          />
          <Column
            header="จัดการ"
            body={actionBody}
            style={{ minWidth: "140px" }}
          />
        </DataTable>
      </div>

      {/* Dialog 1: View Dialog */}
      <Dialog
        header="รายละเอียดโพสต์"
        visible={visibleView}
        style={{ width: "45rem" }}
        onHide={() => setVisibleView(false)}
      >
        <div className="space-y-4">
          {selectedPost?.image && (
            <div>
              <label className="font-bold block mb-1">รูปภาพ</label>
              <img
                src={selectedPost?.image}
                alt="Cover"
                className="w-full max-h-64 object-cover rounded border"
              />
            </div>
          )}
          <div>
            <label className="font-bold text-slate-600">หัวข้อโพสต์:</label>
            <p className="text-lg font-semibold text-slate-800">
              {selectedPost?.title}
            </p>
          </div>
          <div>
            <label className="font-bold text-slate-600">ประเภท:</label>
            <p>{selectedPost?.type}</p>
          </div>
          <div>
            <label className="font-bold text-slate-600">รายละเอียด:</label>
            <div className="p-3 bg-slate-50 border rounded-md whitespace-pre-wrap text-slate-700">
              {selectedPost?.detail}
            </div>
          </div>
          <div>
            <label className="font-bold text-slate-600">สถานะ:</label>
            <p>{selectedPost?.status}</p>
          </div>
        </div>
      </Dialog>

      {/* Dialog 2: Edit Dialog */}
      <Dialog
        header="แก้ไขข้อมูลโพสต์"
        visible={visibleEdit}
        style={{ width: "55rem" }}
        onHide={() => {
          setVisibleEdit(false);
          resetForm();
        }}
      >
        <div className="flex flex-col gap-4">
          <div>
            <label className="font-bold">หัวข้อโพสต์ *</label>
            <InputText
              className="w-full mt-2"
              value={formData.title}
              onChange={(e) =>
                setFormData({ ...formData, title: e.target.value })
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="font-bold">ประเภท *</label>
              <Dropdown
                className="w-full mt-2"
                value={formData.type}
                options={typeOptions}
                optionLabel="label"
                optionValue="value"
                placeholder="เลือกประเภท"
                onChange={(e) => setFormData({ ...formData, type: e.value })}
              />
            </div>
            <div>
              <label className="font-bold">สถานะ *</label>
              <Dropdown
                className="w-full mt-2"
                value={formData.status}
                options={statusOptions}
                optionLabel="label"
                optionValue="value"
                onChange={(e) => setFormData({ ...formData, status: e.value })}
              />
            </div>
          </div>

          <div>
            <label className="font-bold">รายละเอียด *</label>
            <InputTextarea
              rows={7}
              className="w-full mt-2"
              value={formData.detail}
              onChange={(e) =>
                setFormData({ ...formData, detail: e.target.value })
              }
            />
          </div>

          {/* Upload & Preview Image */}
          <div className="space-y-3">
            <label className="font-bold block">รูปภาพ</label>
            <FileUpload
              ref={fileUploadRef}
              mode="basic"
              chooseLabel={
                imageFile || existingImageUrl
                  ? "เปลี่ยนรูปภาพใหม่"
                  : "เลือกรูปภาพ"
              }
              accept="image/*"
              auto={false}
              customUpload
              maxFileSize={5000000}
              onSelect={(e) => {
                if (e.files && e.files[0]) {
                  setImageFile(e.files[0]);
                }
              }}
            />

            <SingleImagePreview
              fileOrUrl={imageFile || existingImageUrl}
              onRemove={handleRemoveImage}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <Button
            label="ยกเลิก"
            severity="secondary"
            onClick={() => {
              setVisibleEdit(false);
              resetForm();
            }}
          />
          <Button
            label="อัปเดตโพสต์"
            icon="pi pi-save"
            onClick={handleUpdatePost}
          />
        </div>
      </Dialog>

      {/* Dialog 3: Add Dialog */}
      <Dialog
        header="สร้างโพสต์ใหม่"
        visible={visibleAdd}
        style={{ width: "55rem" }}
        onHide={() => {
          setVisibleAdd(false);
          resetForm();
        }}
      >
        <div className="flex flex-col gap-4">
          <div>
            <label className="font-bold">หัวข้อโพสต์ *</label>
            <InputText
              className="w-full mt-2"
              placeholder="ระบุหัวข้อโพสต์..."
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, title: e.target.value }))
              }
            />
            {!formData.title.trim() && (
              <small className="text-red-500 block mt-1">
                กรุณาระบุหัวข้อโพสต์
              </small>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="font-bold">ประเภท *</label>
              <Dropdown
                className="w-full mt-2"
                value={formData.type}
                options={typeOptions}
                optionLabel="label"
                optionValue="value"
                placeholder="เลือกประเภท"
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, type: e.value }))
                }
              />
            </div>

            <div>
              <label className="font-bold">สถานะ *</label>
              <Dropdown
                className="w-full mt-2"
                value={formData.status}
                options={statusOptions}
                optionLabel="label"
                optionValue="value"
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, status: e.value }))
                }
              />
            </div>
          </div>

          <div>
            <label className="font-bold">รายละเอียด *</label>
            <InputTextarea
              rows={7}
              className="w-full mt-2"
              placeholder="เขียนรายละเอียดเนื้อหาที่นี่..."
              value={formData.detail}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, detail: e.target.value }))
              }
            />
            {!formData.detail.trim() && (
              <small className="text-red-500 block mt-1">
                กรุณาระบุรายละเอียด
              </small>
            )}
          </div>

          {/* Upload Image */}
          <div className="space-y-3">
            <label className="font-bold block">รูปภาพ</label>
            <FileUpload
              ref={fileUploadRef}
              mode="basic"
              chooseLabel={imageFile ? "เปลี่ยนรูปภาพใหม่" : "เลือกรูปภาพ"}
              accept="image/*"
              auto={false}
              customUpload
              maxFileSize={5000000}
              onSelect={(e) => {
                if (e.files && e.files[0]) {
                  setImageFile(e.files[0]);
                }
              }}
            />
            <SingleImagePreview
              fileOrUrl={imageFile}
              onRemove={handleRemoveImage}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <Button
            label="ยกเลิก"
            severity="secondary"
            onClick={() => {
              setVisibleAdd(false);
              resetForm();
            }}
          />
          <Button
            label="บันทึกโพสต์"
            icon="pi pi-save"
            onClick={handleSavePost}
            disabled={
              !formData.title.trim() ||
              !formData.detail.trim() ||
              !formData.type
            }
          />
        </div>
      </Dialog>
    </div>
  );
}
