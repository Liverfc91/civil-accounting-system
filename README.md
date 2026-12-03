# ระบบบัญชีแผนกวิชาช่างโยธา (Civil Department Accounting System)

ระบบบริหารจัดการบัญชี รายรับ-รายจ่าย งบประมาณ และการกระทบยอดธนาคาร สำหรับแผนกวิชาช่างโยธา (รองรับทั้งคอมพิวเตอร์และมือถือ/PWA โดยคงโครงสร้าง Google Sheets Schema v2 เดิมไว้ 100%)

## โครงสร้างโปรเจกต์
- `index.html`: เว็บแอปพลิเคชัน Frontend **ไฟล์หลักไฟล์เดียว — แก้ไขที่ไฟล์นี้เท่านั้น** (Optimistic UI, Sync Queue, Inline Calculator `+ - × ÷ =`, Quick Edit, Mobile Bottom Nav, PWA)
- `index_บัญชีแผนก_Dev..html`: หน้าพาไป `index.html` อัตโนมัติ (เก็บไว้ให้ลิงก์/บุ๊กมาร์กเดิมยังใช้ได้)
- `archive/`: ไฟล์เวอร์ชันเก่า เก็บไว้อ้างอิง ไม่ได้ใช้งาน
- `manifest.webmanifest` และ `sw.js`: ไฟล์ตั้งค่า PWA สำหรับปักหมุดลงหน้าจอมือถือ
- `google_apps_script_v2.gs`: Google Apps Script Backend (API เชื่อมต่อกับ Google Sheets Schema v2)
- `LOGO-web.png`: โลโก้แผนก/ระบบ
- `docs/superpowers/specs/`: เอกสารออกแบบระบบ
- `instructions_*.txt`: เอกสารคำแนะนำและสเปกระบบแต่ละเฟส

## วิธีเปิดใช้งานบนมือถือ (GitHub Pages ฟรี)
1. Push โค้ดในโฟลเดอร์นี้ขึ้น GitHub Repository
2. ไปที่ **Settings > Pages > Build and deployment** เลือก Source เป็น `Deploy from a branch` และเลือก Branch `main` / `/ (root)` แล้วกด Save
3. เปิดลิงก์ `https://<username>.github.io/<repo>/` บนคอมพิวเตอร์แล้วเข้าสู่ระบบ
4. ไปที่ **ตั้งค่าระบบ > ส่งการตั้งค่าไปมือถือ (QR Code / ลิงก์)** แล้วใช้มือถือสแกน QR Code เพื่อเปิดใช้งานพร้อมเชื่อมต่อ Google Sheets ทันที (สามารถกด "เพิ่มลงหน้าจอหลัก" เพื่อใช้เหมือนแอปได้)
