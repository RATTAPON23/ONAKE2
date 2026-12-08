"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "primereact/button";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { InputText } from "primereact/inputtext";
import { TabView, TabPanel } from "primereact/tabview";
import axios from "@/app/config/axiosCon";
import { InputTextarea } from "primereact/inputtextarea";
import { Dropdown } from "primereact/dropdown";
import { FileUpload } from "primereact/fileupload";
import { Dialog } from "primereact/dialog";
import Swal from "sweetalert2";
import { useQuery } from "@tanstack/react-query";
import { decrypt } from "@/app/lib/crypto";

export default function Page() {
  const [globalFilter, setGlobalFilter] = useState("");
  const fileUploadRef = useRef(null);
  const [visibleAdd, setVisibleAdd] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [visibleDetail, setVisibleDetail] = useState(false);
  const [visibleEdit, setVisibleEdit] = useState(false);
  
  const [formData, setFormData] = useState({
    id: "",
    title: "",
    filename: "",
    extension: "",
    uploadedBy: "",
    typeMediaId: "",
    detail: "",
    status: "รออนุมัติ",
    typeMediaSecurityId: "",
  });

  // --- States สำหรับเก็บตัวเลือกที่ดึงและถอดรหัสมาจาก API ---
  const [mediaTypes, setMediaTypes] = useState([]);
  const [securityTypes, setSecurityTypes] = useState([]);
  const [statusOptions, setStatusOptions] = useState([]);

  // --- ดึงข้อมูล Dropdown จาก API พร้อมถอดรหัส ---
  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const response = await axios.get('/info/options');
        
        let decryptedData = response.data;
        if (response.data && response.data.data) {
          const decryptedStr = await decrypt(response.data.data);
          decryptedData = typeof decryptedStr === "string" ? JSON.parse(decryptedStr) : decryptedStr;
        }

        if (decryptedData.success || decryptedData.mediaTypes) {
          setMediaTypes(decryptedData.mediaTypes || []);
          setSecurityTypes(decryptedData.securityTypes || []);
          setStatusOptions(decryptedData.statusOptions || []);
        }
      } catch (error) {
        console.error('Failed to fetch and decrypt options:', error);
      }
    };

    fetchOptions();
  }, []);

  const handleRemoveFile = () => {
    setUploadFile(null);
    if (fileUploadRef.current) {
      fileUploadRef.current.clear();
    }
  };

  const fetchInfo = async () => {
    const res = await axios.get("/info");
    const decrypted = await decrypt(res.data.data);
    return typeof decrypted === "string" ? JSON.parse(decrypted) : decrypted;
  };

  const {
    data: info = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["info"],
    queryFn: fetchInfo,
  });

  const news = info.filter((item) => Number(item.typeMediaId) === 1);
  const jobs = info.filter((item) => Number(item.typeMediaId) === 2);
  const procurement = info.filter((item) => Number(item.typeMediaId) === 3);
  const securitypolicies = info.filter((item) => Number(item.typeMediaId) === 4);

  const totalCount = info.length;
  const procurementCount = procurement.length;
  const jobsCount = jobs.length;
  const newsCount = news.length;

  const statusBody = (row) => {
    const getStatusStyle = (status) => {
      switch (status) {
        case "เผยแพร่":
          return "bg-green-100 text-green-700 font-semibold";
        case "รออนุมัติ":
          return "bg-yellow-100 text-yellow-800 font-semibold";
        case "ไม่เผยแพร่":
        default:
          return "bg-red-100 text-red-700 font-semibold";
      }
    };

    return (
      <span className={`px-3 py-1 rounded-full text-xs ${getStatusStyle(row.status)}`}>
        {row.status || "รออนุมัติ"}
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

  const saveInfo = async () => {
    try {
      const form = new FormData();

      if (uploadFile) {
        form.append("file", uploadFile);
      }
      form.append("uploadedBy", "1");
      form.append("title", formData.title);
      form.append("typeMediaId", formData.typeMediaId);
      form.append("detail", formData.detail);
      form.append("status", "รออนุมัติ");
      form.append("typeMediaSecurityId", formData.typeMediaSecurityId || "");

      await axios.post("/info/upload", form);

      setFormData({
        id: "",
        title: "",
        filename: "",
        extension: "",
        uploadedBy: "",
        typeMediaId: "",
        detail: "",
        status: "รออนุมัติ",
        typeMediaSecurityId: "",
      });
      setUploadFile(null);
      setVisibleAdd(false);
      refetch();

      Swal.fire({
        icon: "success",
        title: "ส่งข้อมูลเรียบร้อยแล้ว",
        text: "รายการของคุณถูกบันทึกในสถานะรออนุมัติแล้ว",
        showConfirmButton: true,
      });
    } catch (err) {
      console.log(err);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถบันทึกข้อมูลได้",
      });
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
      console.error(err);
    }
  };

  const downloadBody = (row) => (
    <Button
      icon="pi pi-download"
      rounded
      text
      severity="success"
      onClick={() => handleDownload(row.id, row.filename)}
    />
  );

  const handleView = async (id) => {
    try {
      const res = await axios.get(`/info/view/${id}`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      window.open(url, "_blank");
    } catch (err) {
      console.error(err);
    }
  };

  const viewBody = (row) => (
    <Button
      icon="pi pi-eye"
      rounded
      text
      severity="info"
      onClick={() => handleView(row.id)}
    />
  );

  const viewDetail = (row) => {
    setFormData(row);
    setVisibleDetail(true);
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
        text: "ข้อมูลถูกลบเรียบร้อยแล้ว",
        timer: 1500,
        showConfirmButton: false,
      });
      refetch();
    } catch (err) {
      console.log(err);
    }
  };

  const handleEdit = (row) => {
    setFormData({
      id: row.id,
      title: row.title || "",
      detail: row.detail || "",
      status: row.status || "รออนุมัติ",
      typeMediaId: row.typeMediaId ? String(row.typeMediaId) : "",
      fileName: row.fileName || row.filename || "",
      typeMediaSecurityId: row.typeMediaSecurityId ? String(row.typeMediaSecurityId) : "",
    });

    setUploadFile(null);
    setVisibleEdit(true);
  };

  const updateInfo = async () => {
    try {
      const form = new FormData();

      form.append("title", formData.title);
      form.append("detail", formData.detail);
      form.append("status", formData.status || "รออนุมัติ");
      form.append("typeMediaId", formData.typeMediaId);
      form.append("typeMediaSecurityId", formData.typeMediaSecurityId || "");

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
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถแก้ไขบันทึกข้อมูลได้",
      });
    }
  };

  return (
    <div className="space-y-6 mt-14">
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
            setFormData({
              id: "",
              title: "",
              filename: "",
              extension: "",
              uploadedBy: "",
              typeMediaId: "",
              detail: "",
              status: "รออนุมัติ",
              typeMediaSecurityId: "",
            });
            setUploadFile(null);
            setVisibleAdd(true);
          }}
        />
      </div>

      {/* Summary */}
      <div className="grid md:grid-cols-4 gap-5">
        <div className="bg-sky-100 rounded-3xl p-6">
          <p className="text-slate-500">ทั้งหมด</p>
          <h1 className="text-4xl font-bold text-sky-600">{totalCount}</h1>
        </div>
        <div className="bg-green-100 rounded-3xl p-6">
          <p className="text-slate-500">จัดซื้อจัดจ้าง</p>
          <h1 className="text-4xl font-bold text-green-600">{procurementCount}</h1>
        </div>
        <div className="bg-pink-100 rounded-3xl p-6">
          <p className="text-slate-500">รับสมัครงาน</p>
          <h1 className="text-4xl font-bold text-pink-600">{jobsCount}</h1>
        </div>
        <div className="bg-yellow-100 rounded-3xl p-6">
          <p className="text-slate-500">ประชาสัมพันธ์</p>
          <h1 className="text-4xl font-bold text-yellow-600">{newsCount}</h1>
        </div>
      </div>

      {/* Search */}
      <div className="bg-white rounded-3xl shadow-sm p-4">
        <InputText
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          placeholder="🔍 ค้นหาข่าว..."
          className="w-full rounded-2xl"
        />
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-3xl shadow-sm p-3">
        <TabView>
          <TabPanel header="ทั้งหมด">
            <DataTable value={info} globalFilter={globalFilter} paginator rows={10}>
              <Column field="id" header="ID" />
              <Column field="title" header="รายละเอียด" />
              <Column field="username" header="สร้างโดย" />
              <Column body={statusBody} header="สถานะ" />
              <Column header="ดูไฟล์" body={viewBody} />
              <Column header="ดาวน์โหลด" body={downloadBody} />
              <Column header="จัดการ" body={actionBody} />
            </DataTable>
          </TabPanel>

          <TabPanel header="จัดซื้อจัดจ้าง">
            <DataTable value={procurement} globalFilter={globalFilter} paginator rows={10}>
              <Column field="id" header="ID" />
              <Column field="title" header="รายละเอียด" />
              <Column field="username" header="สร้างโดย" />
              <Column body={statusBody} header="สถานะ" />
              <Column header="ดูไฟล์" body={viewBody} />
              <Column header="ดาวน์โหลด" body={downloadBody} />
              <Column header="จัดการ" body={actionBody} />
            </DataTable>
          </TabPanel>

          <TabPanel header="รับสมัครงาน">
            <DataTable value={jobs} globalFilter={globalFilter} paginator rows={10}>
              <Column field="id" header="ID" />ฆฆ
              <Column field="title" header="รายละเอียด" />
              <Column field="username" header="สร้างโดย" />
              <Column body={statusBody} header="สถานะ" />
              <Column header="ดูไฟล์" body={viewBody} />
              <Column header="ดาวน์โหลด" body={downloadBody} />
              <Column header="จัดการ" body={actionBody} />
            </DataTable>
          </TabPanel>

          <TabPanel header="ข่าวประชาสัมพันธ์">
            <DataTable value={news} globalFilter={globalFilter} paginator rows={10}>
              <Column field="id" header="ID" />
              <Column field="title" header="รายละเอียด" />
              <Column field="username" header="สร้างโดย" />
              <Column body={statusBody} header="สถานะ" />
              <Column header="ดูไฟล์" body={viewBody} />
              <Column header="ดาวน์โหลด" body={downloadBody} />
              <Column header="จัดการ" body={actionBody} />
            </DataTable>
          </TabPanel>

          <TabPanel header="นโยบายและความปลอดภัย">
            <DataTable value={securitypolicies} globalFilter={globalFilter} paginator rows={10}>
              <Column field="id" header="ID" />
              <Column field="title" header="รายละเอียด" />
              <Column field="username" header="สร้างโดย" />
              <Column body={statusBody} header="สถานะ" />
              <Column header="ดูไฟล์" body={viewBody} />
              <Column header="ดาวน์โหลด" body={downloadBody} />
              <Column header="จัดการ" body={actionBody} />
            </DataTable>
          </TabPanel>
        </TabView>
      </div>

      {/* Dialog เพิ่มข่าวประกาศ */}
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
              onChange={(e) => {
                const selectedValue = e.value;
                setFormData((prev) => ({
                  ...prev,
                  typeMediaId: selectedValue,
                  typeMediaSecurityId:
                    String(selectedValue) === "4" ? prev.typeMediaSecurityId : "",
                }));
              }}
            />
          </div>

          {String(formData.typeMediaId) === "4" && (
            <div className="p-4 bg-blue-50/50 rounded-xl border border-blue-100 transition-all">
              <label className="font-bold text-blue-900 block">
                ประเภทนโยบายและความปลอดภัย <span className="text-red-500">*</span>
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

          {/* ล็อคสถานะหน้าเพิ่มข่าว */}
          <div>
            <label className="font-bold block">สถานะการเผยแพร่</label>
            <InputText
              className="w-full mt-2 bg-yellow-50 text-yellow-800 font-bold border-yellow-200 cursor-not-allowed"
              value="รออนุมัติ"
              disabled
            />
            <small className="text-gray-500 mt-1 block">
              * รายการใหม่จะเข้าสู่สถานะ "รออนุมัติ" จนกว่าผู้ดูแลระบบจะตรวจสอบและอนุมัติ
            </small>
          </div>

          {/* Upload File */}
          <div>
            <label className="font-bold">ไฟล์แนบ</label>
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

            {uploadFile && (
              <div className="border rounded-lg p-4 bg-gray-50 mt-2">
                <div className="flex justify-between items-center mb-3">
                  <span className="font-bold">ตัวอย่างไฟล์</span>
                  <button
                    type="button"
                    onClick={handleRemoveFile}
                    className="px-3 py-1 text-xs text-red-600 bg-red-100 hover:bg-red-200 rounded-md transition"
                  >
                    ✕ ลบไฟล์นี้
                  </button>
                </div>

                <div className="mb-3 text-sm">
                  <div><strong>ชื่อไฟล์:</strong> {uploadFile.name}</div>
                  <div><strong>ขนาด:</strong> {(uploadFile.size / 1024 / 1024).toFixed(2)} MB</div>
                </div>

                {uploadFile.type.startsWith("image/") && (
                  <img
                    src={URL.createObjectURL(uploadFile)}
                    alt="preview"
                    className="max-w-sm rounded border"
                  />
                )}

                {uploadFile.type === "application/pdf" && (
                  <iframe
                    src={URL.createObjectURL(uploadFile)}
                    title="PDF Preview"
                    className="w-full h-[500px] border rounded"
                  />
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <Button
            label="ยกเลิก"
            severity="secondary"
            onClick={() => {
              setVisibleAdd(false);
              setUploadFile(null);
            }}
          />
          <Button label="บันทึก" icon="pi pi-save" onClick={saveInfo} />
        </div>
      </Dialog>

      {/* Dialog รายละเอียดข่าว */}
      <Dialog
        header="รายละเอียดข่าว"
        visible={visibleDetail}
        style={{ width: "40rem" }}
        onHide={() => setVisibleDetail(false)}
      >
        <div className="space-y-3">
          <p><b>ประเภท :</b> {formData.typeMediaId}</p>
          <p><b>สถานะ :</b> {formData.status}</p>
          <p><b>รายละเอียด :</b> {formData.detail}</p>
          <p><b>ไฟล์ :</b> {formData.filename || formData.fileName}</p>
        </div>
      </Dialog>

      {/* Dialog แก้ไขข่าวประกาศ */}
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
              onChange={(e) => {
                const selectedValue = e.value;
                setFormData((prev) => ({
                  ...prev,
                  typeMediaId: selectedValue,
                  typeMediaSecurityId:
                    String(selectedValue) === "4" ? prev.typeMediaSecurityId : "",
                }));
              }}
            />
          </div>

          {String(formData.typeMediaId) === "4" && (
            <div className="p-4 bg-blue-50/50 rounded-xl border border-blue-100 transition-all">
              <label className="font-bold text-blue-900 block">
                ประเภทนโยบายและความปลอดภัย <span className="text-red-500">*</span>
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
            <label className="font-bold block">สถานะการเผยแพร่</label>
            <InputText
              className="w-full mt-2 bg-gray-100 text-gray-700 font-semibold cursor-not-allowed"
              value={formData.status || "รออนุมัติ"}
              disabled
            />
            <small className="text-gray-500 mt-1 block">
              * การแก้ไขสถานะสามารถทำได้โดยผู้ดูแลระบบ (Admin) เท่านั้น
            </small>
          </div>

          <div>
            <label className="font-bold">เปลี่ยนไฟล์แนบ (ถ้ามี)</label>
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

          {!uploadFile && formData.fileName && (
            <div className="border rounded-lg p-4 bg-gray-50">
              <strong>ไฟล์ปัจจุบัน:</strong>
              <div className="mt-2 text-sm text-gray-700">{formData.fileName}</div>
            </div>
          )}

          {uploadFile && (
            <div className="border rounded-lg p-4 bg-gray-50">
              <div className="mb-3 text-sm">
                <div><strong>ชื่อไฟล์:</strong> {uploadFile.name}</div>
                <div><strong>ขนาด:</strong> {(uploadFile.size / 1024 / 1024).toFixed(2)} MB</div>
              </div>

              {uploadFile.type.startsWith("image/") && (
                <img
                  src={URL.createObjectURL(uploadFile)}
                  alt="preview"
                  className="max-w-sm rounded border"
                />
              )}

              {uploadFile.type === "application/pdf" && (
                <iframe
                  src={URL.createObjectURL(uploadFile)}
                  title="PDF Preview"
                  className="w-full h-[500px] border rounded"
                />
              )}
            </div>
          )}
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