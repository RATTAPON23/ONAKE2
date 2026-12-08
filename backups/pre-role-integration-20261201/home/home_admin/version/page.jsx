"use client";

import { useState } from "react";
import axiosCon from "@/app/config/axiosCon";
import { useQuery } from "@tanstack/react-query";
import Swal from "sweetalert2";

import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { Button } from "primereact/button";
import { Tag } from "primereact/tag";
import { InputText } from "primereact/inputtext";

import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Dropdown } from "primereact/dropdown";

import { Plus } from "lucide-react";

export default function Page() {
  const [globalFilter, setGlobalFilter] = useState("");

  const [visibleAdd, setVisibleAdd] = useState(false);
  const [visibleEdit, setVisibleEdit] = useState(false);

  const [formData, setFormData] = useState({
    id: "",
    system: "",
    version: "",
    releaseNote: "",
    status: true,
  });

  const fetchVersion = async () => {
    const res = await axiosCon.get("/version");
    return res.data;
  };

  const {
    data: versions = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["version"],
    queryFn: fetchVersion,
  });

  const saveVersion = async () => {
    try {
      await axiosCon.post("/version", formData);
      Swal.fire({
        icon: "success",
        title: "บันทึกสำเร็จ",
        timer: 1500,
        showConfirmButton: false,
      });

      setVisibleAdd(false);

      refetch();
    } catch (err) {
      console.log(err);
    }
  };

  const updateVersion = async () => {
    await axiosCon.put(`/version/${formData.id}`, formData);

    Swal.fire({
      icon: "success",
      title: "แก้ไขสำเร็จ",
      timer: 1500,
      showConfirmButton: false,
    });

    setVisibleEdit(false);

    refetch();
  };

  const deleteVersion = async (id) => {
    const result = await Swal.fire({
      title: "ลบข้อมูล?",
      icon: "warning",
      showCancelButton: true,
    });

    if (!result.isConfirmed) return;

    await axiosCon.delete(`/version/${id}`);

    refetch();
  };

  const statusBody = (row) => (
    <Tag
      value={row.status ? "ใช้งาน" : "ปิดใช้งาน"}
      severity={row.status ? "success" : "danger"}
    />
  );

  const dateBody = (row) => new Date(row.createdAt).toLocaleDateString("th-TH");

  const actionBody = (row) => (
    <div className="flex gap-2">
      <Button
        icon="pi pi-pencil"
        rounded
        severity="warning"
        onClick={() => {
          setFormData(row);
          setVisibleEdit(true);
        }}
      />

      <Button
        icon="pi pi-trash"
        rounded
        severity="danger"
        onClick={() => deleteVersion(row.id)}
      />
    </div>
  );

  return (
    <div className="p-8 mt-20">
      <div className="flex justify-between items-center mb-5 mt-5">
        <h1 className="text-3xl font-bold">จัดการเวอร์ชันระบบ</h1>

        <Button
          icon="pi pi-plus"
          label="เพิ่มเวอร์ชัน"
          onClick={() => {
            setFormData({
              id: "",
              system: "",
              version: "",
              releaseNote: "",
              status: true,
            });

            setVisibleAdd(true);
          }}
        />
      </div>

      <div className="flex justify-end mb-3">
        <InputText
          placeholder="ค้นหา..."
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
        />
      </div>

      <DataTable
        value={versions}
        paginator
        rows={10}
        loading={isLoading}
        stripedRows
        responsiveLayout="scroll"
        globalFilter={globalFilter}
        emptyMessage="ไม่พบข้อมูล"
      >
        <Column field="system" header="ระบบ" sortable />

        <Column field="version" header="Version" sortable />

        <Column header="Release Date" body={dateBody} sortable />

        <Column field="releaseNote" header="Release Note" />

        <Column header="สถานะ" body={statusBody} />

        <Column header="จัดการ" body={actionBody} style={{ width: "150px" }} />
      </DataTable>

      {/* Dialog เพิ่ม */}
      <Dialog
        header="เพิ่มเวอร์ชัน"
        visible={visibleAdd}
        style={{ width: "40vw" }}
        onHide={() => setVisibleAdd(false)}
      >
        <div className="space-y-4 flex flex-col gap-2">
          <InputText
            className="w-full "
            placeholder="System"
            value={formData.system}
            onChange={(e) =>
              setFormData({
                ...formData,
                system: e.target.value,
              })
            }
          />
          <InputText
            className="w-full"
            placeholder="Version"
            value={formData.version}
            onChange={(e) =>
              setFormData({
                ...formData,
                version: e.target.value,
              })
            }
          />

          <InputTextarea
            rows={5}
            className="w-full"
            placeholder="Release Note"
            value={formData.releaseNote}
            onChange={(e) =>
              setFormData({
                ...formData,
                releaseNote: e.target.value,
              })
            }
          />

          <Dropdown
            className="w-full"
            value={formData.status}
            options={[
              { label: "ใช้งาน", value: true },
              { label: "ปิดใช้งาน", value: false },
            ]}
            onChange={(e) =>
              setFormData({
                ...formData,
                status: e.value,
              })
            }
          />

          <Button label="บันทึก" className="w-full" onClick={saveVersion} />
        </div>
      </Dialog>

      {/* Dialog แก้ไข */}
      <Dialog
        header="แก้ไขเวอร์ชัน"
        visible={visibleEdit}
        style={{ width: "40vw" }}
        onHide={() => setVisibleEdit(false)}
      >
        <div className="space-y-4 flex flex-col gap-2">
          <InputText
            className="w-full "
            value={formData.system}
            onChange={(e) =>
              setFormData({
                ...formData,
                system: e.target.value,
              })
            }
          />
          <InputText
            className="w-full my-10"
            value={formData.version}
            onChange={(e) =>
              setFormData({
                ...formData,
                version: e.target.value,
              })
            }
          />
          <InputTextarea
            rows={5}
            className="w-full "
            value={formData.releaseNote}
            onChange={(e) =>
              setFormData({
                ...formData,
                releaseNote: e.target.value,
              })
            }
          />

          <Dropdown
            className="w-full"
            value={formData.status}
            options={[
              { label: "ใช้งาน", value: true },
              { label: "ปิดใช้งาน", value: false },
            ]}
            onChange={(e) =>
              setFormData({
                ...formData,
                status: e.value,
              })
            }
          />

          <Button
            label="บันทึกการแก้ไข"
            className="w-full"
            severity="warning"
            onClick={updateVersion}
          />
        </div>
      </Dialog>
    </div>
  );
}
