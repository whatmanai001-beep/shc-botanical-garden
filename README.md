# สวนพฤกษศาสตร์โรงเรียนพระหฤทัยคอนแวนต์

เว็บไซต์แหล่งเรียนรู้พรรณไม้ของ **โรงเรียนพระหฤทัยคอนแวนต์ (Sacred Heart Convent School)** ใช้ HTML, CSS และ JavaScript ล้วนในหน้าบ้าน หลังบ้านใช้ Cloudflare Pages Functions และ Cloudflare D1 จึงทำงานได้ครบโดยไม่เสียค่าใช้จ่าย

- **เว็บไซต์จริง:** `https://shc-botanical-garden.pages.dev`
- **ฐานข้อมูลพรรณไม้:** `https://shc-botanical-garden.pages.dev/plants`
- **หลังบ้านสำหรับครู:** `https://shc-botanical-garden.pages.dev/admin/`
- **ซอร์สโค้ด:** `https://github.com/whatmanai001-beep/shc-botanical-garden`

## หน้าเว็บและไฟล์สำคัญ

| ไฟล์ | เนื้อหา |
| --- | --- |
| `index.html` (เผยแพร่ที่ `/`) | หน้าแรก: แนะนำสวน ตัวเลขสรุป กลุ่มพืช พรรณไม้แนะนำ แผนผัง เกียรติบัตร ภาพกิจกรรม และข้อมูลติดต่อ |
| `plants.html` (เผยแพร่ที่ `/plants`) | ฐานข้อมูลพรรณไม้: ค้นหา กรอง เรียงลำดับ หน้ารายละเอียด และคัดลอกลิงก์เฉพาะรายการ |
| `css/style.css`, `js/main.js`, `js/plants.js` | ระบบดีไซน์และพฤติกรรมของหน้าบ้าน |
| `admin/index.html`, `admin/admin.css`, `admin/admin.js` | หลังบ้านภาษาไทย: เข้าสู่ระบบ ภาพรวม รายการพรรณไม้ ฟอร์มเพิ่ม/แก้ไข ผู้ใช้งาน ประวัติการแก้ไข และเปลี่ยนรหัสผ่าน |
| `functions/api/[[path]].js` | API หลังบ้านบน Cloudflare Pages Functions (เส้นทาง `/api/*`) |
| `migrations/0001_init.sql`, `migrations/0002_images.sql` | โครงสร้างฐานข้อมูล Cloudflare D1 รวมถึงตารางรูปพรรณไม้ |
| `admin/vendor/heic2any.min.js` | ตัวแปลงรูป HEIC/HEIF จาก iPhone ให้เบราว์เซอร์ย่อรูปได้ (MIT License) |
| `wrangler.toml` | การตั้งค่า Pages Functions: D1 binding `DB` และ KV binding `IMAGES` |
| `js/registry-data.js`, `data/registry-2557.json` | ข้อมูลทะเบียนชุดเดิม ใช้เป็นข้อมูลสำรองของหน้าบ้านและข้อมูลตั้งต้นของฐานข้อมูล |

## หลังบ้านสำหรับครู

- เข้าสู่ระบบที่ `/admin/` ด้วยชื่อผู้ใช้และรหัสผ่านที่ผู้ดูแลเว็บแจ้งให้
- บัญชีเริ่มต้นมี 5 บัญชี คือ `admin`, `admin01`, `admin02`, `admin03`, `admin04` ทุกบัญชีเป็นผู้ดูแลระบบ และใช้รหัสผ่านเริ่มต้นร่วมกันซึ่งแจ้งไว้ทางช่องทางส่วนตัวเท่านั้น ไม่เก็บรหัสผ่านไว้ในไฟล์ซอร์สโค้ดหรือ GitHub
- **หนึ่งบัญชีใช้งานได้ทีละ 1 อุปกรณ์** หากเข้าสู่ระบบจากอุปกรณ์หรือเบราว์เซอร์อื่นอีกครั้ง ระบบจะออกจากระบบอุปกรณ์เดิมทันที และอุปกรณ์เดิมจะกลับไปหน้าเข้าสู่ระบบเมื่อมีการเรียกข้อมูลครั้งถัดไป
- เพิ่ม แก้ไข และลบพรรณไม้ได้ทันที ข้อมูลบนหน้าเว็บไซต์และตัวเลขสรุปบนหน้าแรกจะอัปเดตตามโดยไม่ต้อง deploy ใหม่
- หน้าผู้ใช้งานสร้างบัญชีเพิ่มได้ กำหนดสิทธิ์เป็น “ผู้ดูแลระบบ” หรือ “ผู้แก้ไขข้อมูล” ระงับบัญชีชั่วคราว และตั้งรหัสผ่านใหม่ให้ผู้ใช้ได้ (เฉพาะผู้ดูแลระบบ)
- ทุกการเพิ่ม แก้ไข และลบจะถูกบันทึกใน “ประวัติการแก้ไข” พร้อมชื่อผู้ทำรายการและเวลาที่แก้
- รหัสผ่านเก็บเป็นค่าแฮช PBKDF2-SHA256 ไม่เก็บข้อความจริง เซสชันอยู่ในคุกกี้ HttpOnly และมีวันหมดอายุ 7 วัน

### ความปลอดภัยของบัญชี

- เปลี่ยนรหัสผ่านเริ่มต้นเป็นรหัสผ่านเฉพาะบุคคลที่คาดเดายากและแข็งแรงทันทีหลังจากเข้าสู่ระบบครั้งแรก
- ไม่ส่งรหัสผ่านในกลุ่มแชตสาธารณะ และไม่เก็บรหัสผ่านไว้ในไฟล์ของโปรเจกต์
- หากลืมรหัสผ่าน ให้ผู้ดูแลระบบอีกท่านเข้าหน้า “ผู้ใช้งาน” แล้วตั้งรหัสผ่านใหม่ให้
- ระบบจำกัดการลองรหัสผ่านผิดไม่เกิน 10 ครั้งใน 15 นาทีต่อชื่อผู้ใช้หรือไอพี

### รูปพรรณไม้: Google Drive + Cloudflare KV (แผนฟรี)

- หลังสร้างหรือแก้ไขรายการพรรณไม้แล้ว ในหน้าแก้ไขจะมีส่วน **“รูปพรรณไม้”** ให้ลากรูปมาวางหรือเลือกจากอุปกรณ์ รองรับ JPG, PNG, WebP, GIF และ HEIC/HEIF ขนาดไม่เกิน 20 MB ต่อรูป และเลือกได้หลายรูปพร้อมกัน
- **ไฟล์ต้นฉบับ** ถูกส่งไปเก็บใน Google Drive โฟลเดอร์ `Gardenshc` (ID `1Ra9zMdnLGlqVvZpho-hW7sBbfbcXhyEK`) โดยแยกโฟลเดอร์ย่อยตามรหัสและชื่อพรรณไม้ เช่น `7-10110-003-153 พริกขี้หนู` และตั้งชื่อไฟล์เป็น `รหัส-ลำดับ ชื่อไฟล์เดิม` พร้อมคำอธิบายในไฟล์
- **รูปที่แสดงบนเว็บ** ถูกย่อในเบราว์เซอร์เป็น WebP 2 ขนาด (ปก 640×480 และภาพใหญ่ด้านยาวสุด 1,600 px) แล้วเก็บใน Cloudflare KV binding `IMAGES` เพื่อให้เว็บโหลดเร็วและเสถียร
- รูปแรกจะเป็นรูปปกอัตโนมัติ ตั้งรูปอื่นเป็นปกได้ และลบรูปออกจากเว็บได้ โดย **ไฟล์ต้นฉบับใน Google Drive จะยังคงอยู่เสมอ** แม้ลบรูปหรือลบรายการพรรณไม้
- รูปจะแสดงบนการ์ดในหน้าฐานข้อมูลพรรณไม้ และในหน้าต่างรายละเอียดเป็นแกลเลอรี กดรูปเพื่อเปิดภาพขนาดเต็มได้
- การเชื่อมต่อ Drive ใช้ Google Apps Script Web App (รันด้วยบัญชี `whatmanai001@gmail.com`) โดยเก็บ URL และโทเคนลับเป็น secrets ของ Cloudflare Pages ชื่อ `DRIVE_UPLOAD_URL` และ `DRIVE_UPLOAD_TOKEN` ไม่เก็บค่าเหล่านี้ใน GitHub
- ข้อจำกัดแผนฟรี: Cloudflare KV ให้พื้นที่ 1 GB, เขียนได้ 1,000 ครั้งต่อวัน, อ่านได้ 100,000 ครั้งต่อวัน และมีแคชที่ edge ช่วยลดการอ่าน (อัปโหลด 1 รูปใช้เขียน 2 ครั้ง) ส่วน Google Drive ของบัญชีนี้แสดงพื้นที่ 5 GB ร่วมกับบริการ Google อื่น ไฟล์ต้นฉบับจึงกินพื้นที่ตามขนาดจริง
- ถ้าต้องย้ายโฟลเดอร์ Drive หลัก ให้แก้ `ROOT_FOLDER_ID` ใน Apps Script แล้ว deploy Web App ใหม่ จากนั้นอัปเดต secret `DRIVE_UPLOAD_URL` และ `DRIVE_UPLOAD_TOKEN` ให้ตรงกัน

## สถาปัตยกรรมข้อมูล

1. เบราว์เซอร์เปิดหน้าบ้าน แล้ว `plants.js` และ `main.js` เรียก `/api/plants` และ `/api/stats`
2. Pages Functions อ่านข้อมูลจาก Cloudflare D1 (`shc-garden-db`) แล้วประกอบตัวเลขสรุปให้อัตโนมัติ
3. หลังบ้านเรียก `/api/admin/*` หลังตรวจสิทธิ์จากเซสชัน และส่งไฟล์ต้นฉบับรูปผ่าน Apps Script ไปเก็บใน Google Drive
4. รูปย่อ WebP ถูกเก็บใน Cloudflare KV และเสิร์ฟผ่าน `/api/images/plants/<pk>/<รหัสสุ่ม>-thumb.webp` หรือ `-full.webp` พร้อมแคชแบบเปลี่ยนไม่ได้
5. หากเรียก API ไม่ได้ หน้าฐานข้อมูลจะใช้ `js/registry-data.js` เป็นข้อมูลสำรอง และหน้าแรกจะคงตัวเลขเดิมใน HTML

ตารางใน D1: `plants` (ทะเบียนพรรณไม้), `plant_images` (รูปพรรณไม้และข้อมูลไฟล์ต้นฉบับใน Drive), `users` (บัญชีหลังบ้าน), `sessions` (เซสชันที่ใช้งาน), `login_attempts` (จำกัดการลองรหัสผ่าน), `plant_revisions` (ประวัติการแก้ไข รวมถึงการเพิ่ม ลบ และเปลี่ยนรูปปก)

### ข้อมูลตั้งต้น

ข้อมูลตั้งต้น 442 รายการมาจากทะเบียนปีการศึกษา 2557 ในโฟลเดอร์ `Desktop\HTML` โดยไม่แก้ไขไฟล์ต้นฉบับ:

- 442 รายการที่มีชื่อ, 136 วงศ์, ชื่อวิทยาศาสตร์ไม่ซ้ำ 433 ชื่อ, 148 รายการระบุว่า “มาจากต่างประเทศ”
- ตัดแถวว่าง 17 แถวท้ายตาราง (รหัส `-443` ถึง `-459`) ออก
- ฟิลด์: รหัสพรรณไม้ ชื่อพื้นเมือง ชื่อวิทยาศาสตร์ วงศ์ ลักษณะวิสัย ลักษณะเด่น บริเวณที่พบ ปีที่พบครั้งแรก และสถานะมาจากต่างประเทศ
- หลังนำเข้าแล้ว การแก้ไขผ่านหลังบ้านจะเก็บใน D1 ทันที ไฟล์ `build_data.py`, `registry-data.js` และ `registry-2557.json` ไม่ได้ถูกอัปเดตตามหลังบ้าน เพราะเป็นข้อมูลตั้งต้นและตัวสำรอง

### ข้อควรตรวจสอบก่อนนำข้อมูลไปอ้างอิง

- ชื่อวิทยาศาสตร์และข้อความต่าง ๆ **คงตามต้นฉบับในทะเบียน** พบข้อผิดพลาดการสะกดในต้นฉบับหลายแห่ง เช่น `Artabotrys siamesis`, `Cananga odorata ... var.` (ไม่ครบ), `Abelmochus esculentus`, `Sucumis sativas`, `Ophiopegon`, `Diffenbachia maculat a` ครูสามารถแก้ผ่านหลังบ้านได้เมื่อตรวจสอบแล้ว
- ข้อมูลติดต่อและชื่อผู้เขียนแบบแผนผังอ้างอิงจากเว็บไซต์เดิมของโรงเรียน ควรตรวจสอบข้อมูลล่าสุดก่อนใช้ติดต่อ

## การพัฒนาในเครื่อง

หน้าบ้านแบบไม่ใช้ API (ดูได้อย่างเดียว):

```powershell
python tools/serve_site.py
# เปิด http://127.0.0.1:8765/
```

ทดสอบหลังบ้านและ API ในเครื่อง ต้องมี Node.js และ Wrangler:

```powershell
cd site
npx wrangler pages dev --port 8788 --ip 127.0.0.1
# เปิด http://127.0.0.1:8788/admin/
```

ฐานข้อมูล Local ของ Wrangler ต้องสร้างตารางและนำเข้าข้อมูลก่อนครั้งแรก:

```powershell
npx wrangler d1 execute shc-garden-db --local --file=migrations\0001_init.sql
npx wrangler d1 execute shc-garden-db --local --file=migrations\0002_images.sql
```

สร้างไฟล์ SQL ตั้งต้นด้วย `python tools/seed_d1.py` (ข้อมูลพรรณไม้) และ `python tools/seed_d1.py users` (บัญชีทั้ง 5 ต้องมีตัวแปรสภาพแวดล้อม `GARDEN_ADMIN_PASSWORD`) แล้วจึงเรียก `wrangler d1 execute ... --local --file=..\tools\out\seed-plants.sql` และ `seed-users.sql`

ถ้าต้องการทดสอบอัปโหลดรูปในเครื่อง ให้สร้างไฟล์ `site\.dev.vars` (ไม่ commit) ตามตัวอย่าง `site\.dev.vars.example` โดยใส่ `DRIVE_UPLOAD_URL` และ `DRIVE_UPLOAD_TOKEN` เดียวกับ production ระบบจะเขียนไฟล์ต้นฉบับลง Google Drive จริง จึงควรลบโฟลเดอร์ทดสอบใน Drive หลังทดสอบเสร็จ

สคริปต์เตรียมข้อมูลและภาพจากต้นฉบับ (อ่านอย่างเดียว):

```powershell
python tools/build_data.py
python tools/build_assets.py
python tools/build_reports.py
```

## การเผยแพร่

### GitHub

```bash
cd site
git add -A
git commit -m "Describe the change"
git push origin main
```

### Cloudflare Pages (Direct Upload, แผนฟรี)

รันจากโฟลเดอร์ `site` และต้องเข้าสู่ระบบ Wrangler ไว้แล้ว:

```bash
npx wrangler pages deploy --project-name=shc-botanical-garden --branch=main
```

`wrangler.toml` ผูกฐานข้อมูล `shc-garden-db` (D1) และ KV namespace `garden-images` (binding `IMAGES`) ให้อัตโนมัติ ไม่ต้องตั้งค่า binding ในแดชบอร์ดซ้ำ ส่วน secrets ที่ตั้งไว้ในโปรเจกต์ Cloudflare Pages แล้วคือ `DRIVE_UPLOAD_URL` และ `DRIVE_UPLOAD_TOKEN`

อัปเดตโครงสร้างฐานข้อมูล (ทำครั้งเดียวหรือเมื่อมีไฟล์ migration ใหม่):

```powershell
npx wrangler d1 execute shc-garden-db --remote --file=migrations\0001_init.sql
npx wrangler d1 execute shc-garden-db --remote --file=migrations\0002_images.sql
```

ตั้งค่า secrets ของโปรเจกต์ (อ่านค่าจาก Vault หรือไฟล์ส่วนตัวในเครื่อง ไม่พิมพ์ค่าในแชต):

```powershell
Get-Content -Raw <ไฟล์-url> | npx wrangler pages secret put DRIVE_UPLOAD_URL --project-name=shc-botanical-garden
Get-Content -Raw <ไฟล์-token> | npx wrangler pages secret put DRIVE_UPLOAD_TOKEN --project-name=shc-botanical-garden
```

สำรองข้อมูลจาก D1 ก่อนแก้ไขสำคัญ:

```powershell
npx wrangler d1 export shc-garden-db --remote --output=backup-garden.sql
```

ข้อจำกัดแผนฟรีที่เกี่ยวข้อง: D1 มีพื้นที่ 5 GB และอ่านได้ประมาณ 5 ล้านแถวต่อวัน, Cloudflare KV มีพื้นที่ 1 GB เขียนได้ 1,000 ครั้งต่อวันและอ่านได้ 100,000 ครั้งต่อวัน, Google Drive ของบัญชีนี้แสดงพื้นที่ 5 GB และ Google Apps Script ใช้งานได้ในโควตาฟรีของผู้ใช้ทั่วไป ไม่มีการเปิดใช้ R2 หรือบริการที่ต้องผูกวิธีชำระเงิน

## เครดิต

- ข้อมูลและภาพต้นฉบับ: โรงเรียนพระหฤทัยคอนแวนต์
- แผนผังสวน: Graphic Design by Miss Areerat Katekaew (ตามที่ปรากฏบนแผนผัง)
- ฟอนต์: Trirong และ IBM Plex Sans Thai จาก Google Fonts (มีฟอนต์ไทยในเครื่องเป็นตัวสำรอง)
- ตัวแปลงรูป HEIC/HEIF: `heic2any` (MIT License) ผ่าน jsDelivr
- เว็บไซต์นี้จัดทำเพื่อการเรียนรู้และเผยแพร่ข้อมูลสวนพฤกษศาสตร์ของโรงเรียน
