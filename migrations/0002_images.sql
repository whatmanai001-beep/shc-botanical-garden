-- รูปพรรณไม้: ต้นฉบับเก็บใน Google Drive และรูปย่อ WebP เก็บใน Cloudflare KV
ALTER TABLE plants ADD COLUMN drive_upload_seq INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS plant_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plant_pk INTEGER NOT NULL,
  drive_file_id TEXT NOT NULL DEFAULT '',
  drive_folder_id TEXT NOT NULL DEFAULT '',
  drive_url TEXT NOT NULL DEFAULT '',
  original_name TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  thumb_key TEXT NOT NULL DEFAULT '',
  full_key TEXT NOT NULL DEFAULT '',
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  is_cover INTEGER NOT NULL DEFAULT 0,
  uploaded_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (plant_pk) REFERENCES plants (pk) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_images_plant ON plant_images (plant_pk);
CREATE INDEX IF NOT EXISTS idx_images_cover ON plant_images (plant_pk, is_cover);
