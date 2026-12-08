# คู่มือพัฒนาและตรวจสอบ

## Runtime ที่ประกาศและตรวจพบ

- โครงการกำหนด Node.js `>=20` ใน `package.json`; ตอนสำรวจเครื่องพบ Node.js `26.13.0` และ npm `11.20.0`
- โครงการใช้ JavaScript ES modules (`"type": "module"`)
- `package.json` มี scripts `npm start`, `npm run dev`, `npm test` และ `npm run seed:admin`
- Unit tests อยู่ใน `tests/`; ไม่มี build/lint script

## ขั้นตอนตามเอกสารเดิม

README ระบุให้ติดตั้ง dependencies ใน workspace, เตรียม `.env` จาก `.env.example` และสร้าง app database แยก จากนั้น `npm start` จะเตรียมตารางใน app database จาก `schema.sql` ก่อนเริ่มรับคำขอ; `npm run dev` ใช้ Node watch mode

การตั้งค่าต้องมี connection ของ HOSxP และ app database แยกกัน ชื่อตัวแปรที่พบ:

- `PORT`, `NODE_ENV`, `DEMO_MODE`, `SESSION_SECRET`
- `HOSXP_DB_HOST`, `HOSXP_DB_PORT`, `HOSXP_DB_NAME`, `HOSXP_DB_USER`, `HOSXP_DB_PASSWORD`, `HOSXP_DB_CONNECTION_LIMIT`
- `APP_DB_HOST`, `APP_DB_PORT`, `APP_DB_NAME`, `APP_DB_USER`, `APP_DB_PASSWORD`, `APP_DB_CONNECTION_LIMIT`
- `ADMIN_USER`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME` (ใช้สร้าง admin แรกเมื่อยังไม่มีบัญชี active)

ไม่บันทึกค่าของ `.env` ในเอกสารนี้ และไม่ได้อ่านค่าจริงของไฟล์นั้น. Production code กำหนดให้ `SESSION_SECRET` ยาวอย่างน้อย 32 ตัวอักษร. README ระบุว่า session store ปัจจุบันเป็น in-memory และเหมาะกับการประเมินแบบ local/single process เท่านั้น.

## โหมดสาธิต

`DEMO_MODE=true` เปิดข้อมูลจำลองและปิด database pools เฉพาะเมื่อ `NODE_ENV` ไม่ใช่ `production`. ใช้เพื่อทดลอง UI โดยไม่เชื่อมต่อฐานข้อมูลจริง; รายการเรียก/จ่ายยาใน demo อยู่ในหน่วยความจำและหายเมื่อ process ปิด. ห้ามใช้ข้อมูลผู้ป่วยจริงใน demo.

## บัญชีระบบและการตรวจสอบ

- ตาราง `users`, `rx_queue_workflow`, `rx_display_settings`, `rx_call_ptname`, `rx_call_disp_pcsetchanel`, `rx_tv_display` และ state การประกาศคิวอยู่ในฐานข้อมูลระบบเรียกคิวที่กำหนดด้วย `APP_DB_*`; ตอนเริ่มระบบจะตรวจตารางในฐานนี้และสร้างเฉพาะรายการที่ขาด พร้อมเพิ่มคอลัมน์ที่จำเป็นแบบไม่ทับข้อมูลเดิม.
- ข้อมูลหลักทางคลินิกอ่านจาก HOSxP ผ่าน `HOSXP_DB_*`; ตารางระบบเรียกคิวที่อยู่บนเครื่องฐานแยกต้องใช้ App DB pool ไม่ใช่ HOSxP pool.
- `rx_display_settings.audio_enabled` เก็บสถานะเสียงประกาศ TV; หน้าหลักที่เข้าสู่ระบบแล้วอัปเดตผ่าน `PUT /api/settings`, ส่วนจอสาธารณะอ่านค่าผ่าน `/api/display/settings` และรับการเปลี่ยนแปลงผ่าน SSE.
- เมื่อตั้ง `ADMIN_USER` และ `ADMIN_PASSWORD` (12-128 ตัวอักษร) ระบบจะสร้างบัญชี admin แรกระหว่างเริ่มระบบเมื่อยังไม่มี admin ที่เปิดใช้งาน; ไม่เขียนทับบัญชีเดิม หากไม่ได้ตั้งค่าดังกล่าวให้ใช้ `npm run seed:admin` โดยเจตนา.
- `admin` ใช้ได้กับการจัดการผู้ใช้และ settings; `staff` ใช้ workflow คิว/ผู้ป่วย. บัญชี HOSxP เดิมยังเข้าสู่ระบบผ่าน `/api/auth/login` และถูกกำหนดเป็น `staff`.
- รัน `npm test` เพื่อทดสอบ password hash, auth middleware และ page-role policy. ยังไม่มี E2E test และไม่ได้ยืนยันการทำงานกับฐานข้อมูลจริง.

## ข้อจำกัดการตรวจสอบ

- ห้ามใช้ `schema.sql` กับ HOSxP; การเริ่มระบบปกติใช้ `APP_DB_NAME` และรันเฉพาะ app database
- การเปิด app ในโหมดปกติอาจเชื่อมต่อฐานข้อมูลตาม environment; อย่ารันโดยไม่ทราบ config/สิทธิ์
- การตรวจสอบที่ไม่ต้องใช้ฐานข้อมูลไม่เท่ากับการยืนยัน migration, seed หรือการทำงานกับ HOSxP/app database จริง

## หลักฐาน

- `package.json`
- `README.md`
- `.env.example` (อ่านเฉพาะชื่อและค่า placeholder)
- `server.js`
- `migrations/001_create_users.sql`
- `scripts/seed-admin.js`
- `tests/auth.test.js`
