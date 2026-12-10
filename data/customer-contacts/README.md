# ข้อมูลติดต่อลูกค้า (private)

ไฟล์ในโฟลเดอร์นี้มีข้อมูลส่วนตัวของลูกค้า (ชื่อ เบอร์โทร ที่อยู่) ห้าม commit

- `contacts-merged.xlsx` — ผลรวมจาก chat export สองชุด หลังตรวจไขว้กันแล้ว
  - ชีต `contacts`: 106 คน (เบอร์ 104, ที่อยู่ 82)
  - ชีต `sources`: หลักฐานที่มา + ระดับความมั่นใจ
  - ชีต `summary`: ตัวเลขที่นับจาก DB จริง

ที่มา: `messages/` (216 เธรด) + `facebook-gaponly26-*/your_facebook_activity/messages` (76 เธรด)
ตัวสร้าง: `backend/imports/apply_customer_contacts.py` (dry-run เป็นค่าเริ่มต้น, `--apply` จึงเขียน DB)
