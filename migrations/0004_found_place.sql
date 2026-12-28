-- สถานที่ที่พบ: พื้นที่ 1-5 หรือกำลังสืบค้นข้อมูลสถานที่ (ค่าเริ่มต้น)
ALTER TABLE plants ADD COLUMN found_place TEXT NOT NULL DEFAULT 'searching'
  CHECK (found_place IN ('area_1', 'area_2', 'area_3', 'area_4', 'area_5', 'searching'));
