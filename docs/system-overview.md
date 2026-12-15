# ภาพรวมระบบ ONAKAE

## ขอบเขตและหลักฐาน

เอกสารนี้อธิบายพฤติกรรมที่พบใน `server.js`, `public/` และไฟล์ฐานข้อมูลของ workspace นี้เท่านั้น ไม่ยืนยันการทำงานของ HOSxP หรือระบบภายนอกที่ไม่ได้เข้าถึง

## สถาปัตยกรรมที่พบ

ระบบเป็น Node.js ES module ที่ใช้ Express ให้บริการทั้ง JSON API และ static web UI จาก `public/` ใน process เดียว (`server.js`). Backend ใช้ connection pool MySQL แยกกันสองชุด:

- HOSxP pool อ่านข้อมูลผู้ป่วย/ยา และมี route แก้ไขวิธีใช้ยาใน `opitemrece`
- Application pool เก็บการตั้งค่าจุดบริการ, คิวเรียก, เวลาจ่ายยา และ Med Error ใน schema แยก

`DEMO_MODE=true` จะปิดการสร้าง database pools และใช้ข้อมูลจำลองในหน่วยความจำ เมื่อ `NODE_ENV` ไม่ใช่ `production`.

```mermaid
flowchart LR
  Browser[Browser UI: public/] -->|HTTP JSON| Express[Express: server.js]
  TV[TV display: display.html] -->|SSE /api/display/stream; GET /api/display fallback ทุก 1 วินาที| Express
  Express -->|อ่านข้อมูลคลินิก และแก้ drug usage ใน route ที่กำหนด| HOSxP[(HOSxP database)]
  Express -->|อ่าน/เขียนข้อมูลคิวและการตั้งค่า| AppDB[(Application database)]
```

จอแสดงผลรับเหตุการณ์เรียกคิวผ่าน Server-Sent Events (`GET /api/display/stream`) ซึ่ง browser reconnect ให้อัตโนมัติ และคง `GET /api/display` polling ทุก 1 วินาทีเป็น fallback; ไม่พบ WebSocket หรือ Socket.IO. แต่ละการเรียก/เรียกซ้ำสำเร็จจะเพิ่ม `announcementSeq` หนึ่งครั้งภายใต้ `serverSessionId` ของ process ปัจจุบัน; polling, SSE reconnect และ heartbeat ส่ง sequence เดิมโดยไม่สร้าง event ใหม่. แท็บ TV ถือ Web Lock `onakae-tv-audio-playback` ขณะประกาศและบันทึกแท็บที่กำลังพูดไว้ชั่วคราว; หากมีคิวลำดับใหม่เข้ามาระหว่างเสียงเดิม ระบบจะสั่งหยุดเสียงเดิมก่อนรอ lock แล้วจึงเริ่มเสียงใหม่. เมื่อ Web Locks ไม่พร้อมใช้งาน ระบบใช้ `localStorage` ช่วยควบคุมและส่งสัญญาณหยุดแทน.

## เส้นทางการทำงานหลัก

1. เจ้าหน้าที่เข้าสู่ระบบผ่าน `/api/auth/login`; บัญชีระบบ `admin`/`staff` เข้าผ่าน `/api/auth/app-login` และตรวจ hash จาก `users` ใน app database
2. หน้าภาพรวมโหลดคิว OPD/IPD และคิวเรียกถัดไป
3. การเปิดข้อมูลผู้ป่วยอ่านข้อมูลหลัก, allergy, visit, appointment และสถานะ IPD จาก HOSxP
4. การเรียกคิวเขียน `rx_call_ptname`, `rx_tv_display` และสถานะ workflow ลงฐานข้อมูลระบบเรียกคิวผ่าน App DB pool; การพัก/เสร็จสิ้นลบคิวออกจากจอแต่เก็บสถานะไว้ในฐานข้อมูลนี้. หน้าแสดงผลสาธารณะอ่าน `/api/display` ซึ่งคืน `{ serverSessionId, announcementSeq, current, recent, calls }`; `current` เป็นคิวล่าสุดและ `recent` มีคิวก่อนหน้าไม่เกิน 4 คิว โดยเลือกเฉพาะรายการที่เรียกในวันปัจจุบันตามเวลาไทยและปกปิดชื่อใน Backend. หากชื่อใน App DB เสียหาย ระบบพยายามอ่านชื่อที่ถูกต้องจาก HOSxP แล้วซ่อมเฉพาะข้อมูลชื่อใน App DB. เจ้าหน้าที่ใช้ `POST /api/display/clear` เพื่อล้างเฉพาะ `rx_tv_display` ใน App DB และแจ้งจอผ่าน SSE; ไม่ลบข้อมูลจาก HOSxP หรือประวัติการเรียกคิว
5. การยืนยันจ่ายยาเขียน `rx_disp_time` ใน app database; Med Error เขียน `rx_med_error_report`
6. การแก้ไขวิธีใช้ยาส่ง `UPDATE opitemrece` ไป HOSxP ผ่าน `/api/prescriptions/usage`

## API ที่พบ

| กลุ่ม | Endpoint | หน้าที่โดยสังเขป |
|---|---|---|
| Health / auth | `GET /api/health`, `POST /api/auth/login`, `POST /api/auth/app-login`, `GET /api/auth/me`, `POST /api/auth/logout` | สถานะฐานข้อมูลและ session |
| User management | `GET/POST /api/admin/users`, `PATCH /api/admin/users/:id` | จัดการบัญชี `admin`/`staff`; admin เท่านั้น |
| Settings | `GET/PUT /api/settings` | การตั้งค่า workstation, channel และ printer; admin เท่านั้น |
| Queue | `GET /api/queue/opd`, `GET /api/queue/ipd`, `PATCH /api/queue/status` | คิว OPD/IPD และสถานะ waiting/called/hold/completed |
| Patient | `GET /api/patients/search`, `GET /api/patients/:hn`, `GET /api/patients/:hn/prescriptions/:vn` | ค้นหาและอ่านข้อมูล/รายการยา |
| Calls/display | `GET/POST /api/calls`, `GET/POST /api/calls/next`, `DELETE /api/calls/:hn`, `GET /api/display`, `GET /api/display/stream`, `GET /api/display/settings`, `POST /api/display/clear`, `PUT /api/settings/voice-rate`, `PUT /api/settings` (audio toggle only for authenticated staff), `DELETE /api/display/:channel` | การเรียกคิว ประกาศเหตุการณ์ ล้างรายการบนจอ TV (ต้องเข้าสู่ระบบ) และส่งข้อมูลเสียงไปยังจอ โดยความเร็วเสียงพูดกำหนดคงที่ 1.20x |
| Dispensing / safety | `GET/POST /api/dispensing`, `POST /api/med-errors` | บันทึกและอ่านเวลาจ่ายยา, บันทึก Med Error |
| Drug data | `GET /api/drugs`, `GET /api/drug-usage`, `PUT /api/prescriptions/usage` | ค้นหายา/วิธีใช้และแก้ข้อมูลวิธีใช้ใน HOSxP |
| Other | `GET /api/youtube` | คืน video ID จาก app database หรือค่า fallback |

รายละเอียด route อยู่ใน `server.js`; route คิวและผู้ป่วยจำกัดด้วย session login ส่วน settings และ user management จำกัด role `admin` ยกเว้น `PUT /api/settings` ที่รับเฉพาะ `{ voiceEnabled }` สำหรับผู้ใช้ที่ login แล้ว. `POST /api/display/clear` ต้องมี session login และลบเฉพาะแถวใน `rx_tv_display` ผ่าน App DB pool. `PUT /api/settings/voice-rate` คงไว้เพื่อรองรับโปรแกรมรุ่นเดิม แต่ค่าความเร็วที่ส่งมาจะไม่เปลี่ยนค่าคงที่ 1.20x. `GET /api/display`, `GET /api/display/stream` และ `GET /api/display/settings` เปิดให้จอโดยไม่ต้อง login; display payload ผ่าน `services/nameMasker.js` และไม่คืน HN, VN, เบอร์โทร หรือข้อมูลยา/วินิจฉัย. ID ประกาศถูกสร้างใหม่ต่อการเรียกและเก็บใน app database เพื่อให้ SSE กับ polling อ้างถึงเหตุการณ์เดียวกัน; `serverSessionId` และ `announcementSeq` เพิ่ม sequence gate สำหรับ dedupe ระหว่าง transport และข้ามแท็บ โดยไม่เพิ่มลำดับจาก GET หรือ SSE heartbeat.

## โครงสร้างฐานข้อมูล

`schema.sql` ใช้เฉพาะกับฐานข้อมูลระบบเรียกคิวที่กำหนดด้วย `APP_DB_NAME` และสร้างตารางของระบบนี้:

- `rx_call_disp_pcsetchanel`, `rx_chanel_call`: workstation และ channel
- `rx_display_settings`: ความเร็วและสถานะเสียงประกาศร่วม; ID เหตุการณ์เรียกคิวคำนวณจากเวลาที่เรียก หมายเลขคิว ช่องบริการ และลำดับการเรียกซ้ำ จึงไม่ต้องเพิ่มคอลัมน์ใน `rx_call_ptname`
- `rx_call_ptname`, `rx_tv_display`: รายการคิวเรียกและรายการแสดงบนจอ
- `rx_queue_workflow`: สถานะคิว OPD (`waiting`, `called`, `hold`, `completed`); migration สำหรับฐานข้อมูลเดิมอยู่ที่ `migrations/002_create_queue_workflow.sql`
- `rx_disp_time`, `rx_disp_report`: เวลาจ่ายยาและรายงาน
- `rx_med_error_report`: รายงาน Med Error
- `rx_youtube_video`: video ID
- `users`: บัญชีระบบ, hash รหัสผ่าน, role (`admin`/`staff`) และสถานะใช้งาน; มี migration เพิ่มเติมที่ `migrations/001_create_users.sql`

ฐานข้อมูลหลัก HOSxP ใช้ `HOSXP_DB_*` สำหรับข้อมูลผู้ป่วยและข้อมูลการรักษา ส่วนตาราง workstation, queue และจอ TV ของระบบนี้อยู่ในฐานข้อมูลระบบเรียกคิวที่กำหนดด้วย `APP_DB_*`; Auto-Schema Initialization ตรวจและสร้างเฉพาะตารางในฐานระบบเรียกคิว และไม่เปลี่ยนแปลง HOSxP.

`create_app_database.sql` สร้าง database แยกชื่อ `onakae_app` โดยปริยาย ทั้งสองไฟล์มีคำเตือนห้ามใช้ `schema.sql` กับ HOSxP `hos`. ฝั่ง HOSxP อ้างอิงตาราง legacy เช่น `opduser`, `ovst`, `patient`, `ipt`, `opitemrece`, `drugitems`, `drugusage` และฟังก์ชัน `DoctorName`; schema/version จริงของระบบเหล่านี้ไม่ได้อยู่ใน workspace.

## UI และโค้ด legacy

UI ที่ Express serve คือ `public/index.html`, `public/app.js` (module bootstrap), `public/display.html`/`public/display.js`, workflow/API modules ใน `frontend/` และ design tokens, CSS รายชั้น, component scripts ใน `home/`. โค้ด CMS React/Next เดิมถูกเก็บไว้ใน `legacy/home-cms/` และไม่ใช่ส่วนที่ Express serve.

## แหล่งหลักฐาน

- `server.js`
- `package.json`
- `README.md`
- `schema.sql`
- `create_app_database.sql`
- `public/index.html`, `public/app.js`, `public/display.html`, `public/display.js`
