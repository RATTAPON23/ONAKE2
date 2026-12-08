"use client";

import { useState, useRef, useMemo, useEffect } from "react";
import { Button } from "primereact/button";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { InputText } from "primereact/inputtext";
import { TabView, TabPanel } from "primereact/tabview";
import { InputTextarea } from "primereact/inputtextarea";
import { Dropdown } from "primereact/dropdown";
import { FileUpload } from "primereact/fileupload";
import { Dialog } from "primereact/dialog";
import { useQuery } from "@tanstack/react-query";
import Swal from "sweetalert2";

import axios from "@/app/config/axiosCon";
import { decrypt } from "@/app/lib/crypto";

const INITIAL_FORM_STATE = {
  id: "",
  title: "",
  filename: "",
  extension: "",
  uploadedBy: "",
  typeMediaId: "",
  detail: "",
  status: "",
  typeMediaSecurityId: "",
};

// --- SUB-COMPONENTS ---
function SummaryCard({ label, count, bgColor, textColor }) {
  return (
    <div className={`${bgColor} rounded-3xl p-6`}>
      <p className="text-slate-500">{label}</p>
      <h1 className={`text-4xl font-bold ${textColor}`}>{count}</h1>
    </div>
  );
}

function FilePreview({ file, onRemove }) {
  const objectUrl = useMemo(() => {
    if (!file) return null;
    return URL.createObjectURL(file);
  }, [file]);

  if (!file) return null;

  const fileSizeMB = (file.size / 1024 / 1024).toFixed(2);

  return (
    <div className="border rounded-lg p-4 bg-gray-50 mt-2">
      {onRemove && (
        <div className="flex justify-between items-center mb-3">
          <span className="font-bold">ตัวอย่างไฟล์</span>
          <button
            type="button"
            onClick={onRemove}
            className="px-3 py-1 text-xs text-red-600 bg-red-100 hover:bg-red-200 rounded-md transition"
          >
            ✕ ลบไฟล์นี้
          </button>
        </div>
      )}

      <div className="mb-3 text-sm">
        <div>
          <strong>ชื่อไฟล์:</strong> {file.name}
        </div>
        <div>
          <strong>ขนาด:</strong> {fileSizeMB} MB
        </div>
      </div>

      {file.type.startsWith("image/") && (
        <img
          src={objectUrl}
          alt="preview"
          className="max-w-sm rounded border"
        />
      )}

      {file.type === "application/pdf" && (
        <iframe
          src={objectUrl}
          title="PDF Preview"
          className="w-full h-[500px] border rounded"
        />
      )}

      {(file.name.endsWith(".doc") || file.name.endsWith(".docx")) && (
        <div className="p-4 bg-blue-50 rounded border text-blue-900">
          📄 Word Document
          <div className="text-xs text-gray-500 mt-1">
            ไม่สามารถ Preview เนื้อหา Word บน Browser ได้โดยตรง
          </div>
        </div>
      )}

      {(file.name.endsWith(".xls") || file.name.endsWith(".xlsx")) && (
        <div className="p-4 bg-green-50 rounded border text-green-900">
          📊 Excel Spreadsheet
          <div className="text-xs text-gray-500 mt-1">
            ไม่สามารถ Preview เนื้อหา Excel บน Browser ได้โดยตรง
          </div>
        </div>
      )}
    </div>
  );
}

// --- MAIN PAGE COMPONENT ---
export default function Page() {
  const [globalFilter, setGlobalFilter] = useState("");
  const [uploadFile, setUploadFile] = useState(null);
  const fileUploadRef = useRef(null);

  // States สำหรับเก็บตัวเลือกที่ดึงมาจาก API
  const [mediaTypes, setMediaTypes] = useState([]);
  const [securityTypes, setSecurityTypes] = useState([]);
  const [statusOptions, setStatusOptions] = useState([]);

  // Dialog States
  const [visibleAdd, setVisibleAdd] = useState(false);
  const [visibleDetail, setVisibleDetail] = useState(false);
  const [visibleEdit, setVisibleEdit] = useState(false);
  const [formData, setFormData] = useState(INITIAL_FORM_STATE);

  // --- API FETCHING ---
  const fetchInfo = async () => {
    const res = await axios.get("/info");
    const decrypted = await decrypt(res.data.data);
    return typeof decrypted === "string" ? JSON.parse(decrypted) : decrypted;
  };

  const { data: info = [], refetch } = useQuery({
    queryKey: ["info"],
    queryFn: fetchInfo,
  });

  // --- FILTERED DATA ---
  const news = useMemo(
    () => info.filter((item) => Number(item.typeMediaId) === 1),
    [info],
  );
  const jobs = useMemo(
    () => info.filter((item) => Number(item.typeMediaId) === 2),
    [info],
  );
  const procurement = useMemo(
    () => info.filter((item) => Number(item.typeMediaId) === 3),
    [info],
  );
  const securitypolicies = useMemo(
    () => info.filter((item) => Number(item.typeMediaId) === 4),
    [info],
  );

  // ดึงข้อมูลตัวเลือก Dropdown จาก API เมื่อโหลดหน้าเว็บ
  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const response = await axios.get("/info/options"); // ปรับ Endpoint ตาม Backend ของคุณ

        // 🟢 ตรวจสอบและถอดรหัสข้อมูล (กรณีที่ Backend ห่อข้อมูลมาในรูปแบบ Encrypted เช่นเดียวกับ /info)
        let decryptedData = response.data;
        if (response.data && response.data.data) {
          const decryptedStr = await decrypt(response.data.data);
          decryptedData =
            typeof decryptedStr === "string"
              ? JSON.parse(decryptedStr)
              : decryptedStr;
        }

        if (decryptedData.success || decryptedData.mediaTypes) {
          setMediaTypes(decryptedData.mediaTypes || []);
          setSecurityTypes(decryptedData.securityTypes || []);
          setStatusOptions(decryptedData.statusOptions || []);
        }
      } catch (error) {
        console.error("Failed to fetch and decrypt options:", error);
      }
    };

    fetchOptions();
  }, []);

  // --- HANDLERS ---
  const resetForm = () => {
    setFormData(INITIAL_FORM_STATE);
    setUploadFile(null);
    if (fileUploadRef.current) {
      fileUploadRef.current.clear();
    }
  };

  const handleRemoveFile = () => {
    setUploadFile(null);
    if (fileUploadRef.current) {
      fileUploadRef.current.clear();
    }
  };

  const handleDownload = async (id, filename = "download") => {
    try {
      const res = await axios.get(`/info/download/${id}`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Download Error:", err);
    }
  };

  const handleView = async (id) => {
    try {
      const res = await axios.get(`/info/view/${id}`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      window.open(url, "_blank");
    } catch (err) {
      console.error("View File Error:", err);
    }
  };

  const viewDetail = (row) => {
    setFormData(row);
    setVisibleDetail(true);
  };

  const handleEdit = (row) => {
    setFormData({
      id: row.id,
      title: row.title || "",
      detail: row.detail || "",
      status: row.status || "",
      typeMediaId: String(row.typeMediaId),
      filename: row.filename || row.fileName || "",
      typeMediaSecurityId: row.typeMediaSecurityId
        ? String(row.typeMediaSecurityId)
        : "",
    });
    setUploadFile(null);
    setVisibleEdit(true);
  };

  const saveInfo = async () => {
    try {
      const form = new FormData();
      if (uploadFile) form.append("file", uploadFile);
      form.append("uploadedBy", "1");
      form.append("title", formData.title);
      form.append("typeMediaId", formData.typeMediaId);
      form.append("detail", formData.detail);
      form.append("status", formData.status);
      form.append("typeMediaSecurityId", formData.typeMediaSecurityId);

      await axios.post("/info/upload", form);

      resetForm();
      setVisibleAdd(false);
      refetch();

      Swal.fire({
        icon: "success",
        title: "บันทึกข้อมูลแล้ว",
        showConfirmButton: false,
        timer: 1500,
      });
    } catch (err) {
      console.error("Save Error:", err);
    }
  };

  const updateInfo = async () => {
    try {
      const form = new FormData();
      form.append("title", formData.title);
      form.append("detail", formData.detail);
      form.append("status", formData.status);
      form.append("typeMediaId", formData.typeMediaId);
      if (formData.typeMediaSecurityId) {
        form.append("typeMediaSecurityId", formData.typeMediaSecurityId);
      }
      if (uploadFile) {
        form.append("file", uploadFile);
      }

      await axios.put(`/info/${formData.id}`, form);

      Swal.fire({
        icon: "success",
        title: "แก้ไขข้อมูลสำเร็จ",
        timer: 1500,
        showConfirmButton: false,
      });

      refetch();
      setVisibleEdit(false);
      setUploadFile(null);
    } catch (err) {
      console.error("Update Error:", err);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถแก้ไขบันทึกข้อมูลได้",
      });
    }
  };

  const deleteInfo = async (row) => {
    const result = await Swal.fire({
      title: "ยืนยันการลบ",
      text: "เมื่อลบแล้วจะไม่สามารถกู้คืนข้อมูลได้",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "🗑️ ลบ",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#dc3545",
      cancelButtonColor: "#6c757d",
      reverseButtons: true,
    });

    if (!result.isConfirmed) return;

    try {
      await axios.delete(`/info/${row.id}`);
      Swal.fire({
        icon: "success",
        title: "ลบข้อมูลสำเร็จ",
        timer: 1500,
        showConfirmButton: false,
      });
      refetch();
    } catch (err) {
      console.error("Delete Error:", err);
    }
  };

  // --- TABLE COLUMNS ---
  const statusBody = (row) => {
    // สมมติ 1 คือ เผยแพร่, 2 คือ ไม่เผยแพร่ (หรือเช็คตามค่าจริงที่ได้จาก DB)
    const isPublished = String(row.status) === "1" || row.status === "เผยแพร่";

    return (
      <span
        className={`px-3 py-1 rounded-full text-sm font-medium ${
          isPublished
            ? "bg-green-100 text-green-600"
            : "bg-yellow-100 text-yellow-600"
        }`}
      >
        {isPublished ? "เผยแพร่" : "ไม่เผยแพร่"}
      </span>
    );
  };

  const actionBody = (row) => (
    <div className="flex gap-2">
      <Button
        icon="pi pi-eye"
        rounded
        text
        severity="info"
        onClick={() => viewDetail(row)}
      />
      <Button
        icon="pi pi-pencil"
        rounded
        text
        severity="warning"
        onClick={() => handleEdit(row)}
      />
      <Button
        icon="pi pi-trash"
        rounded
        text
        severity="danger"
        onClick={() => deleteInfo(row)}
      />
    </div>
  );

  const downloadBody = (row) => (
    <Button
      icon="pi pi-download"
      rounded
      text
      severity="success"
      onClick={() => handleDownload(row.id, row.filename)}
    />
  );

  const viewBody = (row) => (
    <Button
      icon="pi pi-eye"
      rounded
      text
      severity="info"
      onClick={() => handleView(row.id)}
    />
  );

  const renderDataTable = (data) => (
    <DataTable
      value={data}
      paginator
      rows={10}
      rowsPerPageOptions={[5, 10, 20, 50]}
      stripedRows
      scrollable
      scrollHeight="450px"
      globalFilter={globalFilter}
      emptyMessage="ไม่พบข้อมูล"
      className="p-datatable-sm"
    >
      <Column field="id" header="ID" />
      <Column field="title" header="รายละเอียด" />
      <Column field="username" header="สร้างโดย" />
      <Column header="สถานะ" body={statusBody} />
      <Column header="ดูไฟล์" body={viewBody} />
      <Column header="ดาวน์โหลด" body={downloadBody} />
      <Column header="จัดการ" body={actionBody} />
    </DataTable>
  );

  return (
    <div className="space-y-6 mt-25">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">จัดการข่าวสาร</h1>
          <p className="text-slate-500">
            จัดการข่าวประชาสัมพันธ์ รับสมัครงาน และจัดซื้อจัดจ้าง
          </p>
        </div>
        <Button
          label="เพิ่มข่าว"
          icon="pi pi-plus"
          className="border-0 rounded-2xl bg-gradient-to-r from-sky-500 to-pink-500"
          onClick={() => {
            resetForm();
            setVisibleAdd(true);
          }}
        />
      </div>

      {/* Summary Cards */}
      <div className="grid md:grid-cols-4 gap-5">
        <SummaryCard
          label="ทั้งหมด"
          count={info.length}
          bgColor="bg-sky-100"
          textColor="text-sky-600"
        />
        <SummaryCard
          label="จัดซื้อจัดจ้าง"
          count={procurement.length}
          bgColor="bg-green-100"
          textColor="text-green-600"
        />
        <SummaryCard
          label="รับสมัครงาน"
          count={jobs.length}
          bgColor="bg-pink-100"
          textColor="text-pink-600"
        />
        <SummaryCard
          label="ประชาสัมพันธ์"
          count={news.length}
          bgColor="bg-yellow-100"
          textColor="text-yellow-600"
        />
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-3xl shadow-sm p-4">
        <InputText
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          placeholder="🔍 ค้นหาข่าว..."
          className="w-full rounded-2xl"
        />
      </div>

      {/* Tabs Data Tables */}
      <div className="bg-white rounded-3xl shadow-sm p-3">
        <TabView>
          <TabPanel header="ทั้งหมด">{renderDataTable(info)}</TabPanel>
          <TabPanel header="จัดซื้อจัดจ้าง">
            {renderDataTable(procurement)}
          </TabPanel>
          <TabPanel header="รับสมัครงาน">{renderDataTable(jobs)}</TabPanel>
          <TabPanel header="ข่าวประชาสัมพันธ์">
            {renderDataTable(news)}
          </TabPanel>
          <TabPanel header="นโยบายและความปลอดภัย">
            {renderDataTable(securitypolicies)}
          </TabPanel>
        </TabView>
      </div>

      {/* Dialog: เพิ่มข่าวประกาศ */}
      <Dialog
        header="เพิ่มข่าวประกาศ"
        visible={visibleAdd}
        style={{ width: "60rem" }}
        onHide={() => setVisibleAdd(false)}
      >
        <div className="flex flex-col gap-4">
          <div>
            <label className="font-bold block">หัวข้อข่าว</label>
            <InputText
              className="w-full mt-2"
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, title: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">ประเภทข่าว</label>
            <Dropdown
              className="w-full mt-2"
              value={formData.typeMediaId}
              options={mediaTypes}
              optionLabel="label"
              optionValue="value"
              placeholder="เลือกประเภทข่าว"
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  typeMediaId: e.value,
                  typeMediaSecurityId:
                    String(e.value) === "4" ? prev.typeMediaSecurityId : "",
                }))
              }
            />
          </div>

          {String(formData.typeMediaId) === "4" && (
            <div className="p-4 bg-blue-50/50 rounded-xl border border-blue-100">
              <label className="font-bold text-blue-900 block">
                ประเภทนโยบายและความปลอดภัย{" "}
                <span className="text-red-500">*</span>
              </label>
              <Dropdown
                className="w-full mt-2"
                value={formData.typeMediaSecurityId}
                options={securityTypes}
                optionLabel="label"
                optionValue="value"
                placeholder="-- เลือกประเภทนโยบายและความปลอดภัย --"
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    typeMediaSecurityId: e.value,
                  }))
                }
              />
            </div>
          )}

          <div>
            <label className="font-bold">รายละเอียดข่าวสาร</label>
            <InputTextarea
              rows={6}
              className="w-full mt-2"
              value={formData.detail}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, detail: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">สถานะ</label>
            <Dropdown
              className="w-full mt-2"
              value={formData.status}
              options={statusOptions}
              optionLabel="label"
              optionValue="label" // 🟢 เปลี่ยนจาก "value" เป็น "label" เพื่อส่งข้อความไปตรงๆ
              placeholder="เลือกสถานะ"
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, status: e.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold block mb-2">ไฟล์แนบ</label>
            <FileUpload
              ref={fileUploadRef}
              mode="basic"
              chooseLabel="เลือกไฟล์"
              customUpload
              auto={false}
              onSelect={(e) => {
                const file = e.files?.[0];
                if (file) setUploadFile(file);
              }}
            />
            <FilePreview file={uploadFile} onRemove={handleRemoveFile} />
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <Button
            label="ยกเลิก"
            severity="secondary"
            onClick={() => setVisibleAdd(false)}
          />
          <Button label="บันทึก" icon="pi pi-save" onClick={saveInfo} />
        </div>
      </Dialog>

      {/* Dialog: รายละเอียดข่าว */}
      <Dialog
        header="รายละเอียดข่าว"
        visible={visibleDetail}
        style={{ width: "40rem" }}
        onHide={() => setVisibleDetail(false)}
      >
        <div className="space-y-3">
          <p>
            <b>หัวข้อ :</b> {formData.title}
          </p>
          <p>
            <b>ประเภท :</b> {formData.typeMediaId}
          </p>
          <p>
            <b>สถานะ :</b> {formData.status}
          </p>
          <p>
            <b>รายละเอียด :</b> {formData.detail}
          </p>
          <p>
            <b>ไฟล์ :</b> {formData.filename}
          </p>
        </div>
      </Dialog>

      {/* Dialog: แก้ไขข่าวประกาศ */}
      <Dialog
        header="แก้ไขข่าวประกาศ"
        visible={visibleEdit}
        style={{ width: "60rem" }}
        onHide={() => {
          setVisibleEdit(false);
          setUploadFile(null);
        }}
      >
        <div className="flex flex-col gap-4">
          <div>
            <label className="font-bold">หัวข้อข่าว</label>
            <InputText
              className="w-full mt-2"
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, title: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">ประเภทข่าว</label>
            <Dropdown
              className="w-full mt-2"
              value={formData.typeMediaId}
              options={mediaTypes}
              optionLabel="label"
              optionValue="value"
              placeholder="เลือกประเภทข่าว"
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  typeMediaId: e.value,
                  typeMediaSecurityId:
                    String(e.value) === "4" ? prev.typeMediaSecurityId : "",
                }))
              }
            />
          </div>

          {String(formData.typeMediaId) === "4" && (
            <div className="p-4 bg-blue-50/50 rounded-xl border border-blue-100">
              <label className="font-bold text-blue-900 block">
                ประเภทนโยบายและความปลอดภัย{" "}
                <span className="text-red-500">*</span>
              </label>
              <Dropdown
                className="w-full mt-2"
                value={formData.typeMediaSecurityId}
                options={securityTypes}
                optionLabel="label"
                optionValue="value"
                placeholder="-- เลือกประเภทนโยบายและความปลอดภัย --"
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    typeMediaSecurityId: e.value,
                  }))
                }
              />
            </div>
          )}

          <div>
            <label className="font-bold">รายละเอียดข่าวสาร</label>
            <InputTextarea
              rows={6}
              className="w-full mt-2"
              value={formData.detail}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, detail: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">สถานะ</label>
            <Dropdown
              className="w-full mt-2"
              value={formData.status}
              options={statusOptions}
              optionLabel="label"
              optionValue="label" // 🟢 เปลี่ยนจาก "value" เป็น "label" เพื่อส่งข้อความไปตรงๆ
              placeholder="เลือกสถานะ"
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, status: e.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold block mb-2">
              เปลี่ยนไฟล์แนบ (ถ้ามี)
            </label>
            <FileUpload
              mode="basic"
              chooseLabel="เลือกไฟล์"
              customUpload
              auto={false}
              onSelect={(e) => {
                const file = e.files?.[0];
                if (file) setUploadFile(file);
              }}
            />
          </div>

          {!uploadFile && formData.filename && (
            <div className="border rounded-lg p-4 bg-gray-50">
              <strong>ไฟล์ปัจจุบัน:</strong>
              <div className="mt-1 text-sm text-gray-700">
                {formData.filename}
              </div>
            </div>
          )}

          <FilePreview file={uploadFile} onRemove={handleRemoveFile} />
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <Button
            label="ยกเลิก"
            severity="secondary"
            onClick={() => {
              setVisibleEdit(false);
              setUploadFile(null);
            }}
          />
          <Button
            label="บันทึกการแก้ไข"
            icon="pi pi-save"
            onClick={updateInfo}
          />
        </div>
      </Dialog>
    </div>
  );
}
