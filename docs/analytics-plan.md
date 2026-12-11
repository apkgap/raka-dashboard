# แผนหน้าสถิติ (analytics workspace)

## 1. ข้อสรุปจากการดูข้อมูลจริง

ตัวเลขจาก DB ปัจจุบัน (2026-02 ถึง 2026-12, 217 ออเดอร์, 352,250.99 บาท)

| ข้อสังเกต | ตัวเลข | ผลต่อการออกแบบหน้าจอ |
| --- | --- | --- |
| ยอดกระจุกตัวต่ำ | Top 5 สินค้า = **18.1%** ของรายได้ | ไม่ต้องมี Pareto เป็นหน้าแรก แต่ควรมี ranking ให้เห็นหัวท้าย |
| ลูกค้าซื้อซ้ำน้อย | **28 จาก 159 คน** (17.6%) | ต้องมีกราฟ new vs repeat และ LTV แยกชัด |
| ช่องทางหลักคือพัสดุ | พัสดุ 110 ออเดอร์ / 168,891 บาท · แมส 66 / 115,250 | ช่องทางควรมีทั้งสัดส่วนและแนวโน้มรายเดือน |
| การจ่ายกระจาย 2 ธนาคาร | SCB 57 · KBank 57 · โอนเงิน 32 · กลางกลุ่ม 18 | ต้องมีกราฟวิธีจ่าย เพื่อวางบัญชีรับเงิน |
| เดือน 8/10 คือจุดสูง | ส.ค. 58,514 · ต.ค. 52,498 · ธ.ค. 3,480 (ยังไม่จบ) | ต้องมี cumulative + เทียบเดือนก่อน |
| เงื่อนไขลูกค้า 177 คน | มีเกรดครบ 159 คน | ทำ matrix เกรด × ช่องทาง และเกรด × รายได้ได้ |

**ข้อจำกัดของข้อมูลที่ต้องบอกบนหน้าจอ ไม่ใช่ซ่อน**

1. **เวลาเป็น 00:00 ทุกออเดอร์** เพราะ import จาก Excel เก็บแค่วัน → heatmap รายชั่วโมงยังไม่มีสัญญาณ
2. **`products.cost_satang = 0` 57 ตัว** → margin ระดับสินค้าในหน้า `/products` ไม่มีความหมายจนกว่าจะเติมต้นทุน ส่วน margin ระดับออเดอร์ใช้ `order_items.line_cost_satang` ซึ่งถูกต้อง
3. **ราคาตั้งขายมีแค่ 13 แถว** → กราฟ "ส่วนลดจากการต่อรอง" คำนวณได้เฉพาะ 13 ออเดอร์ ต้องแสดงจำนวนตัวอย่างกำกับ
4. **ผู้ขาย 4 รายการต้นทุน 0** (ของแถม/รีเซล) → กราฟ margin มี outlier ที่ต้อง clip หรือแยกสี

## 2. สิ่งที่ควรเพิ่ม (เรียงตามคุณค่าต่อการตัดสินใจ)

| # | สถิติใหม่ | ตอบคำถามอะไร | ข้อมูลที่ต้องมี |
| --- | --- | --- | --- |
| 1 | **เกรด × ช่องทาง** (matrix) | ลูกค้าเกรดต่อราคา E ใช้ช่องทางไหน และช่องทางนั้นทำกำไรไหม | `orders.price_grade_id` × `preferred_channel_id` (มีแล้ว) |
| 2 | **Cumulative revenue ตามวัน** | เดือนนี้ตามหลัง/นำหน้าเดือนก่อนแค่ไหน | `v_order_360.sale_day` (มีแล้ว) |
| 3 | **New vs repeat ต่อเดือน** | ลูกค้าใหม่ลดลงหรือไม่ | `orders.customer_id` + ซื้อครั้งแรก (คำนวณได้) |
| 4 | **LTV distribution** (ถัง 0–1k, 1–3k, 3–5k, 5k+) | ลูกค้าส่วนใหญ่มีมูลค่าเท่าไร | `v_customer_360.revenue_satang` (มีแล้ว) |
| 5 | **วิธีจ่าย** (สัดส่วน + ยอด) | เงินเข้าบัญชีไหน ควรโอนบัญชีไหนเป็นหลัก | `payment_methods` (มีแล้ว) |
| 6 | **เกรดคุยง่าย × กำไรต่อออเดอร์** | ลูกค้าที่คุยยากทำกำไรต่ำจริงไหม (คำถามที่sheet เดิมตอบไม่ได้) | `orders.talk_grade_id` + `profit_satang` (มีแล้ว) |
| 7 | **สินค้า: จำนวนชิ้น vs รายได้ vs ต้นทุน** (bar/ranking — ไม่มี scatter แล้ว) | ตัวไหนขายดีแต่กำไรบาง | `order_items` (มีแล้ว) |
| 8 | **อัตราปิดการขาย** = ออเดอร์ ÷ (ออเดอร์ + disposition) | แชทที่คุยแล้วปิดได้กี่ % | `order_dispositions` (มีแล้ว — `/reports/conversion`) |
| 9 | **ส่วนลดจากการต่อรอง** (เฉพาะ 13 แถวที่มีราคาตั้ง) | ต่อกันไปเท่าไร | `list_price_total_satang` (มี 13 แถว) |

## 3. สิ่งที่ควรปรับของเดิม

1. **`/reports` แยกเป็น 7 ส่วนแล้ว** — `/reports/overview`, `/reports/sales`, `/reports/channels`, `/reports/conditions`, `/reports/customers`, `/reports/products`, `/reports/time` โดย sub-tab ใช้ `?view=` (ไม่ใช่หน้าเดียวยาวอีกต่อไป)
2. **กราฟช่องทางควรแปลงเป็นสัดส่วน (donut) คู่กับ bar** เพราะคำถามคือ "สัดส่วน" ไม่ใช่ "จำนวน"
3. **ตารางรายเดือนควรมีคอลัมน์เทียบเดือนก่อน** (Δ% และ Δ บาท) ไม่ใช่ยอดดิบ
4. **`v_grade_summary` นับลูกค้าจากตาราง customers ทั้งหมด ไม่ได้กรองตามช่วงวันที่** — แก้แล้วโดยบอก caveat ตรงหน้าจอ (ส่วนเงื่อนไขลูกค้า) ว่า "จำนวนลูกค้าต่อเกรดนับจากตารางลูกค้าทั้งหมด ไม่ได้กรองตามช่วงวันที่" และให้ matrix ใช้รายได้จากออเดอร์ในช่วงที่เลือก
5. **หน้า `/` (overview) ใช้ `/reports/overview` ซึ่งคนละ semantics กับ `/reports/*`** (นับเฉพาะ paid+shipped) ต้องรวมเป็นชุดเดียวหรือติดป้ายกำกับ

## 4. โครงเมนู (แท็บด้านบน)

```
ภาพรวม | ยอดขาย | ช่องทาง | เงื่อนไขลูกค้า | ลูกค้า | สินค้า | เวลา
```

| แท็บ | กราฟที่แสดง |
| --- | --- |
| **ภาพรวม** | การ์ดสรุป 8 ใบ · area รายได้+กำไร · donut ช่องทาง · bar วิธีจ่าย · heatmap สินค้า×เดือน |
| **ยอดขาย** | line cumulative · bar รายเดือน + Δ% · bar top 10 สินค้า · histogram ยอดออเดอร์ |
| **ช่องทาง** | bar ออเดอร์ · donut รายได้ · heatmap ช่องทาง×เดือน · bar วิธีจ่าย |
| **เงื่อนไขลูกค้า** | bar เกรด 3 มิติ · heatmap เกรด×ช่องทาง · bar กำไรเฉลี่ยต่อเกรดคุยง่าย |
| **ลูกค้า** | bar top 10 · donut new vs repeat · histogram LTV · bar จำนวนลูกค้าต่อเดือน |
| **สินค้า** | bar รายได้ต่อหมวด · bar หมวด×กำไร · ตาราง ranking |
| **เวลา** | ปฏิทินยอดขาย · heatmap วัน×ชั่วโมง (แสดงเมื่อมีเวลา) · bar ออเดอร์ตามวันในสัปดาห์ |

แต่ละแท็บเป็น route ของตัวเอง (`/reports/<section>`) และ sub-tab เก็บใน `?view=` เพื่อกด refresh หรือแชร์ลิงก์แล้วอยู่แท็บเดิม (ลิงก์เก่า `/reports?tab=` ยัง redirect ให้)

## 5. Endpoint สถิติ

มีแล้ว: `/reports/summary`, `/monthly`, `/products`, `/channels`, `/grades`, `/top-customers`, `/activity`

มีแล้วทั้งหมดด้านล่างนี้ (รับ `from`/`to` และกรองสถานะเดียวกับรายงานเดิม):

| endpoint | คืนอะไร |
| --- | --- |
| `GET /reports/matrix?rows=price_grade\|talk_grade\|urgency_grade\|channel\|customer_type\|payment_method\|product_category` | `{dimension, unit, rows:[{key,label}], cols:[{key,label}], cells:[{row,col,orders_count,revenue_satang}]}` |
| `GET /reports/customers` | `{ltv_buckets:[{label,count,revenue_satang}], new_vs_repeat:[{month,new,repeat,customers}], repeat_customers, one_time_customers}` |
| `GET /reports/payment-methods` | `{items:[{code,label,orders_count,revenue_satang}]}` |
| `GET /reports/products/scatter` | `{items:[{product_id,name,category,units,revenue_satang,cost_satang,profit_satang,orders_count,margin_bp}]}` |
| `GET /reports/conversion` | `{orders, dispositions, conversion_bp, by_disposition:[{code,label,count}]}` |

`/reports/grades` ยังไม่มี `scope=all\|range` — หน้าจอจึงแสดง caveat ว่านับลูกค้าทั้งหมด (แก้ข้อ 4 ของส่วนที่ 3 แล้ว)

## 6. ลำดับงาน

1. เพิ่ม endpoint ครบแล้ว (matrix, customers, payment-methods, scatter, conversion)
2. แตก `/reports` เป็น section ตาม route + sub-tab `?view=` แล้ว
3. เพิ่มกราฟใหม่ตามตารางแท็บ
4. เติมข้อความกำกับข้อจำกัดข้อมูล (เวลา/ต้นทุน/ราคาตั้ง) ในแท็บที่เกี่ยวข้อง
5. ตรวจ: `tsc`, `lint`, `next build`, และยิงทุก endpoint ด้วยช่วงวันที่จริงเทียบกับ SQL ตรง ๆ 3 ตัวเลข