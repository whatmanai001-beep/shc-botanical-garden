-- สถานะการพบเห็นพรรณไม้: seen = พบเห็น, not_seen = ไม่พบเห็น, unknown = ไม่ทราบสถานะ
ALTER TABLE plants ADD COLUMN status TEXT NOT NULL DEFAULT 'unknown'
  CHECK (status IN ('seen', 'not_seen', 'unknown'));
