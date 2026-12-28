/* ==========================================================================
   หลังบ้านสวนพฤกษศาสตร์โรงเรียนพระหฤทัยคอนแวนต์ · Cloudflare Pages Functions
   API เดียวสำหรับข้อมูลสาธารณะ เข้าสู่ระบบ จัดการพรรณไม้ และผู้ใช้งาน
   ฐานข้อมูล: Cloudflare D1 (binding DB)
   ========================================================================== */

const GROUPS = [
  'ไม้ต้น',
  'ไม้พุ่ม',
  'ไม้ล้มลุก',
  'ไม้เถา/ไม้เลื้อย',
  'หมาก/ปาล์ม',
  'ไม้คลุมดิน/ทอดเลื้อย',
  'ไม้ล้มลุกในน้ำ',
  'อื่น ๆ'
];

const PLANT_STATUSES = ['seen', 'not_seen', 'unknown'];
const DEFAULT_PLANT_STATUS = 'unknown';

function normalizePlantStatus(value) {
  const key = String(value == null ? '' : value).trim();
  return PLANT_STATUSES.indexOf(key) !== -1 ? key : DEFAULT_PLANT_STATUS;
}

const FOUND_PLACES = ['area_1', 'area_2', 'area_3', 'area_4', 'area_5', 'searching'];
const DEFAULT_FOUND_PLACE = 'searching';

function normalizeFoundPlace(value) {
  const key = String(value == null ? '' : value).trim();
  return FOUND_PLACES.indexOf(key) !== -1 ? key : DEFAULT_FOUND_PLACE;
}

const COOKIE_NAME = '__Host-shc_admin';
const SESSION_DAYS = 7;
const PBKDF2_ITERATIONS = 100000;
const LOGIN_WINDOW_MINUTES = 15;
const LOGIN_MAX_FAILURES = 10;
const DUMMY_SALT = '000102030405060708090a0b0c0d0e0f';

const PLANT_FIELDS = [
  ['code', 'รหัสพรรณไม้', 80, true],
  ['name', 'ชื่อไทย', 160, true],
  ['localNames', 'ชื่อพื้นเมือง', 2000, false],
  ['scientificName', 'ชื่อวิทยาศาสตร์', 300, false],
  ['family', 'วงศ์', 120, false],
  ['habit', 'ลักษณะวิสัย', 240, false],
  ['traits', 'ลักษณะเด่น', 5000, false],
  ['location', 'บริเวณที่พบ', 600, false]
];

const FIELD_LABELS = {
  code: 'รหัสพรรณไม้',
  name: 'ชื่อไทย',
  localNames: 'ชื่อพื้นเมือง',
  scientificName: 'ชื่อวิทยาศาสตร์',
  family: 'วงศ์',
  habit: 'ลักษณะวิสัย',
  habitGroup: 'กลุ่มพืช',
  traits: 'ลักษณะเด่น',
  location: 'บริเวณที่พบ',
  firstYear: 'ปีที่พบครั้งแรก',
  introduced: 'มาจากต่างประเทศ',
  status: 'สถานะการพบเห็น',
  foundPlace: 'สถานที่ที่พบ',
  photos: 'รูปพรรณไม้'
};

class HttpError extends Error {
  constructor(status, message, field) {
    super(message);
    this.status = status;
    this.field = field || null;
  }
}

/* ---------- responses ---------- */

function json(data, status, headers) {
  const out = new Headers(headers || {});
  out.set('Content-Type', 'application/json; charset=utf-8');
  out.set('Cache-Control', 'no-store');
  out.set('X-Content-Type-Options', 'nosniff');
  return new Response(JSON.stringify(data), { status: status || 200, headers: out });
}

function fail(message, status, field) {
  return json({ error: message, field: field || null }, status || 400);
}

/* ---------- utilities ---------- */

function nowIso() {
  return new Date().toISOString();
}

function isoDaysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function toHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function randomToken(byteCount) {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return toHex(new Uint8Array(digest));
}

async function derivePassword(password, saltBytes, iterations) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    key,
    256
  );
  return new Uint8Array(bits);
}

async function hashPassword(password) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const hash = await derivePassword(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(hash)}`;
}

function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = parseInt(parts[1], 10);
  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);
  if (!iterations || !salt || !expected) return false;
  const actual = await derivePassword(password, salt, iterations);
  return timingSafeEqual(actual, expected);
}

function validatePassword(password, field, label) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new HttpError(400, 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร', field || 'password');
  }
  if (password.length > 200) {
    throw new HttpError(400, 'รหัสผ่านยาวเกินไป', field || 'password');
  }
  return password;
}

function normalizeUsername(value) {
  return String(value == null ? '' : value).trim().toLowerCase();
}

function parseCookies(request) {
  const out = {};
  const header = request.headers.get('Cookie') || '';
  header.split(';').forEach((part) => {
    const index = part.indexOf('=');
    if (index === -1) return;
    const key = part.slice(0, index).trim();
    if (!key) return;
    out[key] = part.slice(index + 1).trim();
  });
  return out;
}

function sessionCookie(token, maxAgeSeconds) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function sameOrigin(request, url) {
  const origin = request.headers.get('Origin');
  if (origin) {
    try {
      if (new URL(origin).origin !== url.origin) return false;
    } catch (error) {
      return false;
    }
  }
  const site = request.headers.get('Sec-Fetch-Site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  return true;
}

async function readJson(request) {
  let body;
  try {
    body = await request.json();
  } catch (error) {
    throw new HttpError(400, 'ข้อมูลที่ส่งมาไม่ถูกต้อง');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'ข้อมูลที่ส่งมาไม่ถูกต้อง');
  }
  return body;
}

function parsePk(value) {
  const pk = Number(value);
  if (!Number.isInteger(pk) || pk <= 0) throw new HttpError(404, 'ไม่พบข้อมูลที่ต้องการ');
  return pk;
}

/* ---------- authentication ---------- */

function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    active: !!row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at || null
  };
}

async function createSession(db, userId, request) {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const now = nowIso();
  await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
  await db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(
    tokenHash,
    userId,
    now,
    isoDaysFromNow(SESSION_DAYS),
    request.headers.get('CF-Connecting-IP') || '',
    (request.headers.get('User-Agent') || '').slice(0, 250)
  ).run();
  return token;
}

async function requireUser(context, roles) {
  const { request, env } = context;
  const token = parseCookies(request)[COOKIE_NAME];
  if (!token) throw new HttpError(401, 'กรุณาเข้าสู่ระบบก่อนใช้งาน');
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT s.token_hash, s.expires_at, u.id, u.username, u.display_name, u.role, u.active,
            u.created_at, u.updated_at, u.last_login_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?`
  ).bind(tokenHash).first();
  if (!row) throw new HttpError(401, 'กรุณาเข้าสู่ระบบก่อนใช้งาน');
  if (new Date(row.expires_at).getTime() <= Date.now() || !row.active) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    throw new HttpError(401, 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง');
  }
  if (roles && roles.indexOf(row.role) === -1) {
    throw new HttpError(403, 'บัญชีนี้ไม่มีสิทธิ์ทำรายการดังกล่าว');
  }
  return { tokenHash, user: publicUser(row) };
}

async function handleLogin(context) {
  const { request, env } = context;
  const db = env.DB;
  const body = await readJson(request);
  const username = normalizeUsername(body.username);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password) {
    throw new HttpError(400, 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
  }
  if (username.length > 64 || password.length > 200) {
    throw new HttpError(400, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  }

  const ip = request.headers.get('CF-Connecting-IP') || '';
  const since = new Date(Date.now() - LOGIN_WINDOW_MINUTES * 60 * 1000).toISOString();
  const attempts = await db.prepare(
    'SELECT COUNT(*) AS n FROM login_attempts WHERE attempted_at > ? AND (username = ? OR ip = ?)'
  ).bind(since, username, ip).first();
  if (attempts && attempts.n >= LOGIN_MAX_FAILURES) {
    throw new HttpError(429, 'ลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอประมาณ 15 นาทีแล้วลองใหม่');
  }

  const user = await db.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
  let valid = false;
  if (user) {
    valid = await verifyPassword(password, user.password_hash);
  } else {
    // คำนวณรหัสผ่านหลอกเพื่อให้เวลาตอบกลับใกล้เคียงกัน ไม่เปิดเผยว่ามีชื่อผู้ใช้นี้หรือไม่
    await derivePassword(password, fromHex(DUMMY_SALT), PBKDF2_ITERATIONS);
  }

  if (!user || !valid || !user.active) {
    await db.prepare('INSERT INTO login_attempts (username, ip, attempted_at) VALUES (?, ?, ?)')
      .bind(username, ip, nowIso()).run();
    await db.prepare('DELETE FROM login_attempts WHERE attempted_at < ?')
      .bind(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()).run();
    throw new HttpError(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  }

  const now = nowIso();
  await db.prepare('DELETE FROM login_attempts WHERE username = ? OR ip = ?').bind(username, ip).run();
  await db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(now, user.id).run();
  user.last_login_at = now;
  // หนึ่งบัญชีใช้งานได้ทีละหนึ่งอุปกรณ์: การเข้าสู่ระบบครั้งใหม่จะตัดเซสชันเดิมทั้งหมด
  await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
  const token = await createSession(db, user.id, request);
  const headers = new Headers();
  headers.append('Set-Cookie', sessionCookie(token, SESSION_DAYS * 24 * 60 * 60));
  return json({ user: publicUser(user) }, 200, headers);
}

async function handleLogout(context) {
  const { request, env } = context;
  const token = parseCookies(request)[COOKIE_NAME];
  if (token) {
    const tokenHash = await sha256Hex(token);
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  }
  const headers = new Headers();
  headers.append('Set-Cookie', sessionCookie('', 0));
  return json({ ok: true }, 200, headers);
}

async function handleChangePassword(context) {
  const { request, env } = context;
  const auth = await requireUser(context);
  const body = await readJson(request);
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = validatePassword(body.newPassword, 'newPassword');
  if (!currentPassword) throw new HttpError(400, 'กรุณากรอกรหัสผ่านปัจจุบัน', 'currentPassword');
  if (currentPassword === newPassword) {
    throw new HttpError(400, 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านปัจจุบัน', 'newPassword');
  }
  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(auth.user.id).first();
  if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
    throw new HttpError(400, 'รหัสผ่านปัจจุบันไม่ถูกต้อง', 'currentPassword');
  }
  const passwordHash = await hashPassword(newPassword);
  await env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
    .bind(passwordHash, nowIso(), auth.user.id).run();
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
    .bind(auth.user.id, auth.tokenHash).run();
  return json({ ok: true, message: 'เปลี่ยนรหัสผ่านแล้ว' });
}

/* ---------- plant data ---------- */

function publicImage(row) {
  return {
    id: row.id,
    thumbUrl: '/api/images/' + row.thumb_key,
    fullUrl: '/api/images/' + row.full_key,
    width: Number(row.width) || 0,
    height: Number(row.height) || 0,
    isCover: !!row.is_cover
  };
}

function adminImage(row) {
  return Object.assign(publicImage(row), {
    originalName: row.original_name || '',
    fileName: row.file_name || '',
    driveUrl: row.drive_url || '',
    uploadedBy: row.uploaded_by || '',
    sizeBytes: Number(row.size_bytes) || 0,
    createdAt: row.created_at || ''
  });
}

function publicPlant(row, images) {
  return {
    id: row.code,
    code: row.code,
    name: row.name,
    localNames: row.local_names || '',
    scientificName: row.scientific_name || '',
    family: row.family || '',
    habit: row.habit || '',
    habitGroup: row.habit_group || 'อื่น ๆ',
    traits: row.traits || '',
    location: row.location || '',
    foundPlace: normalizeFoundPlace(row.found_place),
    firstYear: Number(row.first_year),
    introduced: !!row.introduced,
    status: normalizePlantStatus(row.status),
    hasTraits: !!row.traits,
    hasLocation: !!row.location,
    sciMissing: !row.scientific_name,
    images: (images || []).map(publicImage)
  };
}

function adminPlant(row, images) {
  return Object.assign(publicPlant(row), {
    pk: row.pk,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by || '',
    images: (images || []).map(adminImage)
  });
}

function groupImages(rows) {
  const map = new Map();
  (rows || []).forEach((row) => {
    if (!map.has(row.plant_pk)) map.set(row.plant_pk, []);
    map.get(row.plant_pk).push(row);
  });
  return map;
}

async function loadImagesByPlant(db) {
  const result = await db.prepare('SELECT * FROM plant_images ORDER BY plant_pk, is_cover DESC, id ASC').all();
  return groupImages(result.results || []);
}

async function getPlantImages(db, pk) {
  const result = await db.prepare(
    'SELECT * FROM plant_images WHERE plant_pk = ? ORDER BY is_cover DESC, id ASC'
  ).bind(pk).all();
  return result.results || [];
}

function topCounts(map, limit) {
  const collator = new Intl.Collator('th');
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => (b.count - a.count) || collator.compare(a.name, b.name))
    .slice(0, limit);
}

function buildMeta(rows) {
  const familyCounts = new Map();
  const locationCounts = new Map();
  const groupCounts = new Map();
  const firstYearCounts = {};
  const statusCounts = { seen: 0, not_seen: 0, unknown: 0 };
  const foundPlaceCounts = { area_1: 0, area_2: 0, area_3: 0, area_4: 0, area_5: 0, searching: 0 };
  const scientific = new Set();
  let introducedRecords = 0;

  rows.forEach((row) => {
    const family = (row.family || '').trim();
    const location = (row.location || '').trim();
    const group = GROUPS.indexOf(row.habit_group) !== -1 ? row.habit_group : 'อื่น ๆ';
    const year = String(Number(row.first_year));
    const status = normalizePlantStatus(row.status);
    const foundPlace = normalizeFoundPlace(row.found_place);
    if (family) familyCounts.set(family, (familyCounts.get(family) || 0) + 1);
    if (location) locationCounts.set(location, (locationCounts.get(location) || 0) + 1);
    groupCounts.set(group, (groupCounts.get(group) || 0) + 1);
    firstYearCounts[year] = (firstYearCounts[year] || 0) + 1;
    statusCounts[status] += 1;
    foundPlaceCounts[foundPlace] += 1;
    if (row.introduced) introducedRecords += 1;
    const sci = (row.scientific_name || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (sci) scientific.add(sci);
  });

  const years = Object.keys(firstYearCounts).sort((a, b) => Number(a) - Number(b));
  let yearRange = '';
  if (years.length === 1) yearRange = `พ.ศ. ${years[0]}`;
  if (years.length > 1) yearRange = `พ.ศ. ${years[0]}–${years[years.length - 1]}`;

  return {
    school: 'โรงเรียนพระหฤทัยคอนแวนต์',
    schoolEn: 'Sacred Heart Convent School',
    garden: 'สวนพฤกษศาสตร์โรงเรียนพระหฤทัยคอนแวนต์',
    memberCode: '7-10110-003',
    latestYear: 2557,
    latestYearLabel: 'พ.ศ. 2557',
    records: rows.length,
    uniqueScientificNames: scientific.size,
    families: familyCounts.size,
    introducedRecords,
    yearsTracked: years.length,
    yearRange,
    habitGroups: GROUPS.filter((group) => (groupCounts.get(group) || 0) > 0)
      .map((group) => ({ key: group, label: group, count: groupCounts.get(group) })),
    statusCounts,
    foundPlaceCounts,
    topFamilies: topCounts(familyCounts, 12),
    topLocations: topCounts(locationCounts, 10),
    firstYearCounts
  };
}

function normalizePlantInput(body, fallbackStatus, fallbackFoundPlace) {
  const data = {};

  PLANT_FIELDS.forEach(([key, label, max, required]) => {
    let value = body[key];
    if (value == null) value = '';
    if (typeof value !== 'string') throw new HttpError(400, `${label}ต้องเป็นข้อความ`, key);
    value = value.replace(/\r\n?/g, '\n');
    value = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
    if (key !== 'traits') value = value.replace(/[ \t\u00a0]+/g, ' ');
    value = value.trim();
    if (required && !value) throw new HttpError(400, `กรุณากรอก${label}`, key);
    if (value.length > max) throw new HttpError(400, `${label}ยาวเกินไป (สูงสุด ${max} ตัวอักษร)`, key);
    data[key] = value;
  });

  const group = body.habitGroup == null ? '' : String(body.habitGroup).trim();
  if (!group) throw new HttpError(400, 'กรุณาเลือกกลุ่มพืช', 'habitGroup');
  if (GROUPS.indexOf(group) === -1) throw new HttpError(400, 'กรุณาเลือกกลุ่มพืชจากรายการ', 'habitGroup');
  data.habitGroup = group;

  const year = Number(body.firstYear);
  if (!Number.isInteger(year) || year < 2475 || year > 2600) {
    throw new HttpError(400, 'ปีที่พบครั้งแรกต้องเป็นปี พ.ศ. ระหว่าง 2475 ถึง 2600', 'firstYear');
  }
  data.firstYear = year;

  const introduced = body.introduced;
  data.introduced = (introduced === true || introduced === 1 || introduced === '1' || introduced === 'true' || introduced === 'on') ? 1 : 0;

  const rawStatus = body.status == null ? '' : String(body.status).trim();
  if (!rawStatus) {
    data.status = normalizePlantStatus(fallbackStatus);
  } else if (PLANT_STATUSES.indexOf(rawStatus) === -1) {
    throw new HttpError(400, 'กรุณาเลือกสถานะการพบเห็นจากรายการ', 'status');
  } else {
    data.status = rawStatus;
  }

  const rawFoundPlace = body.foundPlace == null ? '' : String(body.foundPlace).trim();
  if (!rawFoundPlace) {
    data.foundPlace = normalizeFoundPlace(fallbackFoundPlace);
  } else if (FOUND_PLACES.indexOf(rawFoundPlace) === -1) {
    throw new HttpError(400, 'กรุณาเลือกสถานที่ที่พบจากรายการ', 'foundPlace');
  } else {
    data.foundPlace = rawFoundPlace;
  }
  return data;
}

async function logRevision(db, entry) {
  await db.prepare(
    `INSERT INTO plant_revisions
       (plant_pk, action, plant_code, plant_name, user_id, username, changed_at, before_json, after_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    entry.plantPk,
    entry.action,
    entry.plant.code,
    entry.plant.name,
    entry.user.id,
    entry.user.username,
    entry.changedAt,
    entry.before ? JSON.stringify(entry.before) : null,
    entry.after ? JSON.stringify(entry.after) : null
  ).run();
}

/* ---------- plants CRUD ---------- */

async function handlePublicPlants(context) {
  const rows = await context.env.DB.prepare('SELECT * FROM plants ORDER BY pk').all();
  const list = rows.results || [];
  const imageMap = await loadImagesByPlant(context.env.DB);
  return json({ meta: buildMeta(list), plants: list.map((row) => publicPlant(row, imageMap.get(row.pk) || [])) });
}

async function handlePublicStats(context) {
  const rows = await context.env.DB.prepare(
    'SELECT family, location, habit_group, first_year, introduced, scientific_name, status, found_place FROM plants'
  ).all();
  return json({ meta: buildMeta(rows.results || []) });
}

async function handleAdminPlants(context) {
  await requireUser(context, ['admin', 'editor']);
  const rows = await context.env.DB.prepare('SELECT * FROM plants ORDER BY pk').all();
  const imageMap = await loadImagesByPlant(context.env.DB);
  return json({ plants: (rows.results || []).map((row) => adminPlant(row, imageMap.get(row.pk) || [])) });
}

async function handleCreatePlant(context) {
  const { request, env } = context;
  const auth = await requireUser(context, ['admin', 'editor']);
  const data = normalizePlantInput(await readJson(request), DEFAULT_PLANT_STATUS, DEFAULT_FOUND_PLACE);
  const existing = await env.DB.prepare('SELECT pk FROM plants WHERE code = ?').bind(data.code).first();
  if (existing) throw new HttpError(409, 'รหัสพรรณไม้นี้มีอยู่ในทะเบียนแล้ว กรุณาตรวจสอบหรือใช้รหัสอื่น', 'code');

  const now = nowIso();
  const result = await env.DB.prepare(
    `INSERT INTO plants
       (code, name, local_names, scientific_name, family, habit, habit_group, traits, location,
        first_year, introduced, status, found_place, created_at, updated_at, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    data.code, data.name, data.localNames, data.scientificName, data.family, data.habit,
    data.habitGroup, data.traits, data.location, data.firstYear, data.introduced, data.status, data.foundPlace,
    now, now, auth.user.username
  ).run();
  const pk = result.meta.last_row_id;
  const row = await env.DB.prepare('SELECT * FROM plants WHERE pk = ?').bind(pk).first();
  const after = publicPlant(row);
  await logRevision(env.DB, {
    plantPk: pk, action: 'create', plant: after, user: auth.user, changedAt: now, before: null, after
  });
  return json({ plant: adminPlant(row) }, 201);
}

async function handleUpdatePlant(context, pkValue) {
  const { request, env } = context;
  const auth = await requireUser(context, ['admin', 'editor']);
  const pk = parsePk(pkValue);
  const beforeRow = await env.DB.prepare('SELECT * FROM plants WHERE pk = ?').bind(pk).first();
  if (!beforeRow) throw new HttpError(404, 'ไม่พบพรรณไม้รายการนี้ อาจถูกลบไปแล้ว');
  const data = normalizePlantInput(await readJson(request), beforeRow.status || DEFAULT_PLANT_STATUS, beforeRow.found_place || DEFAULT_FOUND_PLACE);

  if (data.code !== beforeRow.code) {
    const duplicate = await env.DB.prepare('SELECT pk FROM plants WHERE code = ? AND pk != ?').bind(data.code, pk).first();
    if (duplicate) throw new HttpError(409, 'รหัสพรรณไม้นี้มีอยู่ในทะเบียนแล้ว กรุณาใช้รหัสอื่น', 'code');
  }

  const now = nowIso();
  await env.DB.prepare(
    `UPDATE plants SET
       code = ?, name = ?, local_names = ?, scientific_name = ?, family = ?, habit = ?,
       habit_group = ?, traits = ?, location = ?, first_year = ?, introduced = ?, status = ?, found_place = ?,
       updated_at = ?, updated_by = ?
     WHERE pk = ?`
  ).bind(
    data.code, data.name, data.localNames, data.scientificName, data.family, data.habit,
    data.habitGroup, data.traits, data.location, data.firstYear, data.introduced, data.status, data.foundPlace,
    now, auth.user.username, pk
  ).run();
  const row = await env.DB.prepare('SELECT * FROM plants WHERE pk = ?').bind(pk).first();
  const before = publicPlant(beforeRow);
  const after = publicPlant(row);
  await logRevision(env.DB, {
    plantPk: pk, action: 'update', plant: after, user: auth.user, changedAt: now, before, after
  });
  if (data.name !== beforeRow.name || data.code !== beforeRow.code) {
    await renameDriveFolders(env, pk, data.code, data.name);
  }
  return json({ plant: adminPlant(row) });
}

async function handleDeletePlant(context, pkValue) {
  const { env } = context;
  const auth = await requireUser(context, ['admin', 'editor']);
  const pk = parsePk(pkValue);
  const beforeRow = await env.DB.prepare('SELECT * FROM plants WHERE pk = ?').bind(pk).first();
  if (!beforeRow) throw new HttpError(404, 'ไม่พบพรรณไม้รายการนี้ อาจถูกลบไปแล้ว');
  const before = publicPlant(beforeRow);
  const imageRows = await getPlantImages(env.DB, pk);
  const now = nowIso();
  await env.DB.prepare('DELETE FROM plant_images WHERE plant_pk = ?').bind(pk).run();
  await env.DB.prepare('DELETE FROM plants WHERE pk = ?').bind(pk).run();
  if (env.IMAGES) {
    const keys = [];
    imageRows.forEach((image) => { keys.push(image.thumb_key, image.full_key); });
    const validKeys = keys.filter(Boolean);
    await Promise.allSettled(validKeys.map((key) => env.IMAGES.delete(key)));
    await purgeImageCache(context, validKeys);
  }
  // ไฟล์ต้นฉบับใน Google Drive ยังคงเก็บไว้เป็นคลังภาพของโรงเรียน
  await logRevision(env.DB, {
    plantPk: null, action: 'delete', plant: before, user: auth.user, changedAt: now, before, after: null
  });
  return json({ ok: true, code: before.code, name: before.name });
}

function summarizeRevision(action, beforeJson, afterJson) {
  if (action === 'create') return 'เพิ่มพรรณไม้รายการใหม่';
  if (action === 'delete') return 'ลบรายการพรรณไม้ออกจากทะเบียน';
  let before = {};
  let after = {};
  try { before = JSON.parse(beforeJson || '{}'); } catch (error) { before = {}; }
  try { after = JSON.parse(afterJson || '{}'); } catch (error) { after = {}; }
  const changed = Object.keys(FIELD_LABELS).filter(
    (key) => JSON.stringify(before[key] == null ? '' : before[key]) !== JSON.stringify(after[key] == null ? '' : after[key])
  );
  if (!changed.length) return 'บันทึกโดยไม่มีการเปลี่ยนแปลงข้อมูล';
  return 'แก้ไข: ' + changed.map((key) => FIELD_LABELS[key]).join(', ');
}

async function handleActivity(context) {
  await requireUser(context, ['admin', 'editor']);
  const url = new URL(context.request.url);
  const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '40', 10) || 40, 1), 100);
  const rows = await context.env.DB.prepare(
    `SELECT r.id, r.action, r.plant_code, r.plant_name, r.username, r.changed_at,
            r.before_json, r.after_json, u.display_name
       FROM plant_revisions r LEFT JOIN users u ON u.id = r.user_id
      ORDER BY r.id DESC LIMIT ?`
  ).bind(limit).all();
  const items = (rows.results || []).map((row) => ({
    id: row.id,
    action: row.action,
    plantCode: row.plant_code,
    plantName: row.plant_name,
    username: row.username,
    displayName: row.display_name || row.username,
    changedAt: row.changed_at,
    summary: summarizeRevision(row.action, row.before_json, row.after_json)
  }));
  return json({ items });
}

/* ---------- plant images: Google Drive originals + Cloudflare KV web sizes ---------- */

const IMAGE_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif'
};
const IMAGE_KEY_PATTERN = /^plants\/\d+\/[A-Za-z0-9_-]+-(?:thumb|full)\.webp$/;
const MAX_ORIGINAL_BYTES = 20 * 1024 * 1024;
const MAX_THUMB_BYTES = 1.5 * 1024 * 1024;
const MAX_FULL_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 12000;

function isFileLike(value) {
  return !!value && typeof value === 'object' && typeof value.arrayBuffer === 'function' && typeof value.name === 'string';
}

function safeOriginalName(name) {
  const cleaned = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim();
  return cleaned.slice(-140) || 'photo.jpg';
}

function bytesToBase64(bytes) {
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return btoa(binary);
}

function driveErrorMessage(code) {
  const text = String(code || '');
  if (/unauthorized/i.test(text)) return 'การเชื่อมต่อ Google Drive ไม่ผ่าน กรุณาแจ้งผู้ดูแลเว็บ';
  if (/too large/i.test(text)) return 'ไฟล์ต้นฉบับมีขนาดใหญ่เกินไปสำหรับ Google Drive';
  if (/empty file/i.test(text)) return 'ไฟล์ต้นฉบับว่างเปล่า กรุณาเลือกไฟล์ใหม่';
  return 'บันทึกไฟล์ต้นฉบับลง Google Drive ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}

async function callDrive(env, payload) {
  if (!env.DRIVE_UPLOAD_URL || !env.DRIVE_UPLOAD_TOKEN) {
    throw new HttpError(503, 'ยังไม่ได้ตั้งค่าการเก็บไฟล์ต้นฉบับใน Google Drive กรุณาแจ้งผู้ดูแลเว็บ');
  }
  let response;
  try {
    response = await fetch(env.DRIVE_UPLOAD_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ token: env.DRIVE_UPLOAD_TOKEN }, payload)),
      redirect: 'follow'
    });
  } catch (error) {
    console.error('Drive bridge network error:', error && error.message);
    throw new HttpError(502, 'เชื่อมต่อ Google Drive ไม่ได้ กรุณาลองใหม่อีกครั้ง');
  }
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text); } catch (error) { data = null; }
  if (!response.ok || !data || !data.ok) {
    console.error('Drive bridge failed:', response.status, data && data.error, text.slice(0, 160));
    throw new HttpError(502, driveErrorMessage(data && data.error));
  }
  return data;
}

function photoSummary(images) {
  const cover = (images || []).find((image) => image.is_cover);
  return `${(images || []).length} รูป${cover ? ' (ปก #' + cover.id + ')' : ''}`;
}

async function touchPlantForPhoto(env, plantRow, beforeImages, afterImages, auth) {
  const now = nowIso();
  await env.DB.prepare('UPDATE plants SET updated_at = ?, updated_by = ? WHERE pk = ?')
    .bind(now, auth.user.username, plantRow.pk).run();
  const before = Object.assign(publicPlant(plantRow), { photos: photoSummary(beforeImages) });
  const after = Object.assign(publicPlant(plantRow), { photos: photoSummary(afterImages) });
  await logRevision(env.DB, {
    plantPk: plantRow.pk,
    action: 'update',
    plant: after,
    user: auth.user,
    changedAt: now,
    before,
    after
  });
}

async function renameDriveFolders(env, pk, code, name) {
  if (!env.DRIVE_UPLOAD_URL || !env.DRIVE_UPLOAD_TOKEN) return;
  try {
    const result = await env.DB.prepare(
      "SELECT DISTINCT drive_folder_id FROM plant_images WHERE plant_pk = ? AND drive_folder_id != ''"
    ).bind(pk).all();
    const folderIds = (result.results || []).map((row) => row.drive_folder_id);
    for (const folderId of folderIds) {
      try {
        await callDrive(env, { action: 'renameFolder', folderId, code, plantName: name });
      } catch (error) {
        console.error('Drive folder rename skipped:', folderId, error && error.message);
      }
    }
  } catch (error) {
    console.error('Drive folder lookup failed:', error && error.message);
  }
}

async function handleUploadImage(context, pkValue) {
  const { request, env } = context;
  const auth = await requireUser(context, ['admin', 'editor']);
  const pk = parsePk(pkValue);
  const plant = await env.DB.prepare('SELECT * FROM plants WHERE pk = ?').bind(pk).first();
  if (!plant) throw new HttpError(404, 'ไม่พบพรรณไม้รายการนี้ อาจถูกลบไปแล้ว');
  if (!env.IMAGES) throw new HttpError(503, 'ยังไม่ได้ตั้งค่าที่เก็บรูปย่อ กรุณาแจ้งผู้ดูแลเว็บ');

  let form;
  try { form = await request.formData(); } catch (error) { throw new HttpError(400, 'ข้อมูลไฟล์ที่ส่งมาไม่ถูกต้อง'); }
  const original = form.get('original');
  const thumb = form.get('thumb');
  const full = form.get('full');
  if (!isFileLike(original) || !isFileLike(thumb) || !isFileLike(full)) {
    throw new HttpError(400, 'กรุณาเลือกไฟล์รูปและรอให้ระบบย่อรูปเสร็จก่อนบันทึก');
  }
  if (!original.size || original.size > MAX_ORIGINAL_BYTES) {
    throw new HttpError(413, 'ไฟล์ต้นฉบับต้องมีขนาดไม่เกิน 20 MB ต่อรูป');
  }
  if (thumb.type !== 'image/webp' || full.type !== 'image/webp') {
    throw new HttpError(400, 'ไฟล์รูปย่อไม่ถูกต้อง กรุณาลองเลือกไฟล์ใหม่อีกครั้ง');
  }
  if (!thumb.size || thumb.size > MAX_THUMB_BYTES || !full.size || full.size > MAX_FULL_BYTES) {
    throw new HttpError(413, 'รูปย่อมีขนาดใหญ่เกินไป กรุณาลองเลือกไฟล์ใหม่อีกครั้ง');
  }
  const width = Number(form.get('width'));
  const height = Number(form.get('height'));
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
    throw new HttpError(400, 'ขนาดรูปไม่ถูกต้อง กรุณาลองเลือกไฟล์ใหม่อีกครั้ง');
  }

  const originalName = safeOriginalName(original.name);
  const mime = String(original.type || '').toLowerCase();
  let extension = IMAGE_EXTENSIONS[mime] || '';
  if (!extension) {
    const match = /\.([A-Za-z0-9]{1,5})$/.exec(originalName);
    const candidate = match ? match[1].toLowerCase().replace(/^jpeg$/, 'jpg') : '';
    if (['jpg', 'png', 'webp', 'gif', 'heic', 'heif'].includes(candidate)) extension = candidate;
  }
  if (!extension) throw new HttpError(400, 'รองรับไฟล์รูป JPG, PNG, WebP, GIF หรือ HEIC เท่านั้น');

  await env.DB.prepare('UPDATE plants SET drive_upload_seq = drive_upload_seq + 1 WHERE pk = ?').bind(pk).run();
  const sequenceRow = await env.DB.prepare('SELECT drive_upload_seq FROM plants WHERE pk = ?').bind(pk).first();
  const sequence = Number(sequenceRow && sequenceRow.drive_upload_seq) || 1;

  const originalBytes = new Uint8Array(await original.arrayBuffer());
  const drive = await callDrive(env, {
    action: 'upload',
    code: plant.code,
    plantName: plant.name,
    seq: sequence,
    originalName,
    mimeType: mime || ('image/' + extension),
    base64: bytesToBase64(originalBytes),
    uploadedBy: auth.user.displayName || auth.user.username
  });
  if (!drive.fileId) throw new HttpError(502, 'Google Drive ไม่ได้ส่งรหัสไฟล์กลับมา กรุณาลองใหม่อีกครั้ง');

  const stamp = randomToken(10);
  const thumbKey = `plants/${pk}/${stamp}-thumb.webp`;
  const fullKey = `plants/${pk}/${stamp}-full.webp`;
  try {
    await env.IMAGES.put(thumbKey, await thumb.arrayBuffer());
    await env.IMAGES.put(fullKey, await full.arrayBuffer());
  } catch (error) {
    console.error('KV image put failed:', error && error.message);
    await Promise.allSettled([env.IMAGES.delete(thumbKey), env.IMAGES.delete(fullKey)]);
    throw new HttpError(500, 'บันทึกรูปย่อสำหรับเว็บไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
  }

  const beforeRows = await getPlantImages(env.DB, pk);
  const isCover = beforeRows.length === 0 ? 1 : 0;
  const now = nowIso();
  let insertResult;
  try {
    insertResult = await env.DB.prepare(
      `INSERT INTO plant_images
         (plant_pk, drive_file_id, drive_folder_id, drive_url, original_name, file_name, mime_type,
          size_bytes, thumb_key, full_key, width, height, is_cover, uploaded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      pk, drive.fileId, drive.folderId || '', drive.url || '', originalName, drive.fileName || '',
      mime || ('image/' + extension), original.size, thumbKey, fullKey, width, height, isCover,
      auth.user.username, now
    ).run();
  } catch (error) {
    console.error('Image row insert failed:', error && error.message);
    await Promise.allSettled([env.IMAGES.delete(thumbKey), env.IMAGES.delete(fullKey)]);
    throw error;
  }
  const newId = insertResult.meta.last_row_id;
  const afterRows = await getPlantImages(env.DB, pk);
  await touchPlantForPhoto(env, plant, beforeRows, afterRows, auth);
  const created = afterRows.find((row) => row.id === newId);
  return json({ image: adminImage(created) }, 201);
}

async function handleUpdateImage(context, pkValue, imageIdValue) {
  const { env } = context;
  const auth = await requireUser(context, ['admin', 'editor']);
  const pk = parsePk(pkValue);
  const imageId = parsePk(imageIdValue);
  const body = await readJson(context.request);
  if (body.isCover !== true) throw new HttpError(400, 'คำขอตั้งรูปปกไม่ถูกต้อง');
  const plant = await env.DB.prepare('SELECT * FROM plants WHERE pk = ?').bind(pk).first();
  if (!plant) throw new HttpError(404, 'ไม่พบพรรณไม้รายการนี้');
  const image = await env.DB.prepare('SELECT * FROM plant_images WHERE id = ? AND plant_pk = ?').bind(imageId, pk).first();
  if (!image) throw new HttpError(404, 'ไม่พบรูปนี้ในรายการพรรณไม้');
  const beforeRows = await getPlantImages(env.DB, pk);
  await env.DB.prepare('UPDATE plant_images SET is_cover = 0 WHERE plant_pk = ?').bind(pk).run();
  await env.DB.prepare('UPDATE plant_images SET is_cover = 1 WHERE id = ? AND plant_pk = ?').bind(imageId, pk).run();
  const afterRows = await getPlantImages(env.DB, pk);
  await touchPlantForPhoto(env, plant, beforeRows, afterRows, auth);
  return json({ ok: true });
}

async function handleDeleteImage(context, pkValue, imageIdValue) {
  const { env } = context;
  const auth = await requireUser(context, ['admin', 'editor']);
  const pk = parsePk(pkValue);
  const imageId = parsePk(imageIdValue);
  const plant = await env.DB.prepare('SELECT * FROM plants WHERE pk = ?').bind(pk).first();
  if (!plant) throw new HttpError(404, 'ไม่พบพรรณไม้รายการนี้');
  const image = await env.DB.prepare('SELECT * FROM plant_images WHERE id = ? AND plant_pk = ?').bind(imageId, pk).first();
  if (!image) throw new HttpError(404, 'ไม่พบรูปนี้ในรายการพรรณไม้');
  const beforeRows = await getPlantImages(env.DB, pk);
  await env.DB.prepare('DELETE FROM plant_images WHERE id = ? AND plant_pk = ?').bind(imageId, pk).run();
  let afterRows = await getPlantImages(env.DB, pk);
  if (image.is_cover && afterRows.length) {
    await env.DB.prepare('UPDATE plant_images SET is_cover = 1 WHERE id = ?').bind(afterRows[0].id).run();
    afterRows = await getPlantImages(env.DB, pk);
  }
  if (env.IMAGES) {
    await Promise.allSettled([env.IMAGES.delete(image.thumb_key), env.IMAGES.delete(image.full_key)]);
    await purgeImageCache(context, [image.thumb_key, image.full_key]);
  }
  // ไฟล์ต้นฉบับยังคงอยู่ใน Google Drive ตามนโยบายคลังภาพของโรงเรียน
  await touchPlantForPhoto(env, plant, beforeRows, afterRows, auth);
  return json({ ok: true, originalKept: true });
}

async function purgeImageCache(context, keys) {
  const valid = (keys || []).filter(Boolean);
  if (!valid.length || typeof caches === 'undefined' || !caches.default) return;
  const origin = new URL(context.request.url).origin;
  await Promise.allSettled(valid.map((key) => caches.default.delete(new Request(origin + '/api/images/' + key))));
}

async function handleImage(context, key) {
  if (!IMAGE_KEY_PATTERN.test(key)) throw new HttpError(404, 'ไม่พบรูปภาพ');
  const etag = '"' + key.split('/').pop().replace(/[^A-Za-z0-9_-]/g, '') + '"';
  const baseHeaders = {
    'Content-Type': 'image/webp',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'ETag': etag
  };
  if (context.request.headers.get('If-None-Match') === etag) {
    return new Response(null, { status: 304, headers: baseHeaders });
  }
  const cacheKey = new Request(new URL(context.request.url).origin + '/api/images/' + key, { method: 'GET' });
  const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }
  if (!context.env.IMAGES) throw new HttpError(500, 'ยังไม่ได้ตั้งค่าที่เก็บรูปภาพ');
  const buffer = await context.env.IMAGES.get(key, { type: 'arrayBuffer' });
  if (!buffer) throw new HttpError(404, 'ไม่พบรูปภาพ');
  const headers = new Headers(baseHeaders);
  const response = new Response(buffer, { status: 200, headers });
  if (cache) {
    const put = cache.put(cacheKey, response.clone()).catch(() => {});
    if (typeof context.waitUntil === 'function') context.waitUntil(put);
    else await put;
  }
  return response;
}

/* ---------- users (admin only) ---------- */

async function handleListUsers(context) {
  await requireUser(context, ['admin']);
  const rows = await context.env.DB.prepare(
    `SELECT id, username, display_name, role, active, created_at, updated_at, last_login_at
       FROM users ORDER BY active DESC, role DESC, display_name COLLATE NOCASE`
  ).all();
  return json({ users: (rows.results || []).map(publicUser) });
}

function validateUsername(value) {
  const username = normalizeUsername(value);
  if (!/^[\p{L}\p{N}._-]{3,32}$/u.test(username)) {
    throw new HttpError(400, 'ชื่อผู้ใช้ต้องยาว 3 ถึง 32 ตัว ใช้ได้ทั้งตัวอักษรไทย อังกฤษ ตัวเลข จุด ขีดกลาง และขีดล่าง', 'username');
  }
  return username;
}

function validateDisplayName(value) {
  const displayName = String(value == null ? '' : value).trim().replace(/\s+/g, ' ');
  if (!displayName) throw new HttpError(400, 'กรุณากรอกชื่อที่แสดง', 'displayName');
  if (displayName.length > 60) throw new HttpError(400, 'ชื่อที่แสดงยาวเกินไป (สูงสุด 60 ตัวอักษร)', 'displayName');
  return displayName;
}

function validateRole(value) {
  if (value !== 'admin' && value !== 'editor') throw new HttpError(400, 'สิทธิ์การใช้งานไม่ถูกต้อง', 'role');
  return value;
}

async function handleCreateUser(context) {
  const { request, env } = context;
  await requireUser(context, ['admin']);
  const body = await readJson(request);
  const username = validateUsername(body.username);
  const displayName = validateDisplayName(body.displayName);
  const role = validateRole(body.role || 'editor');
  const password = validatePassword(body.password, 'password');
  const existing = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
  if (existing) throw new HttpError(409, 'ชื่อผู้ใช้นี้มีอยู่แล้ว กรุณาใช้ชื่ออื่น', 'username');
  const now = nowIso();
  const passwordHash = await hashPassword(password);
  const result = await env.DB.prepare(
    `INSERT INTO users (username, display_name, role, password_hash, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`
  ).bind(username, displayName, role, passwordHash, now, now).run();
  const row = await env.DB.prepare(
    `SELECT id, username, display_name, role, active, created_at, updated_at, last_login_at
       FROM users WHERE id = ?`
  ).bind(result.meta.last_row_id).first();
  return json({ user: publicUser(row) }, 201);
}

async function handleUpdateUser(context, userIdValue) {
  const { request, env } = context;
  const auth = await requireUser(context, ['admin']);
  const userId = parsePk(userIdValue);
  const body = await readJson(request);
  const target = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
  if (!target) throw new HttpError(404, 'ไม่พบผู้ใช้งานรายนี้');

  let displayName = target.display_name;
  let role = target.role;
  let active = target.active ? 1 : 0;
  let newHash = target.password_hash;
  let clearSessions = false;

  if (Object.prototype.hasOwnProperty.call(body, 'displayName')) {
    displayName = validateDisplayName(body.displayName);
  }
  if (Object.prototype.hasOwnProperty.call(body, 'role')) {
    role = validateRole(body.role);
  }
  if (Object.prototype.hasOwnProperty.call(body, 'active')) {
    active = body.active === true || body.active === 1 || body.active === '1' ? 1 : 0;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'password') && body.password != null && body.password !== '') {
    if (userId === auth.user.id) {
      throw new HttpError(400, 'กรุณาเปลี่ยนรหัสผ่านของตนเองที่หน้า "เปลี่ยนรหัสผ่าน"');
    }
    newHash = await hashPassword(validatePassword(body.password, 'password'));
    clearSessions = true;
  }

  if (userId === auth.user.id && (role !== target.role || active !== (target.active ? 1 : 0))) {
    throw new HttpError(400, 'ไม่สามารถเปลี่ยนสิทธิ์หรือระงับบัญชีของตนเองได้');
  }

  const losingAdmin = target.role === 'admin' && target.active && (role !== 'admin' || !active);
  if (losingAdmin) {
    const others = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1 AND id != ?"
    ).bind(userId).first();
    if (!others || others.n === 0) {
      throw new HttpError(400, 'ต้องมีผู้ดูแลระบบที่ใช้งานได้อย่างน้อย 1 คน');
    }
  }

  if (!active) clearSessions = true;

  const now = nowIso();
  await env.DB.prepare(
    'UPDATE users SET display_name = ?, role = ?, active = ?, password_hash = ?, updated_at = ? WHERE id = ?'
  ).bind(displayName, role, active, newHash, now, userId).run();
  if (clearSessions) {
    await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
  }
  if (userId === auth.user.id) {
    // แก้ชื่อที่แสดงของตัวเอง: อัปเดตชื่อในเซสชันหน้าเว็บด้วยการให้โหลด /auth/me ใหม่
  }
  const row = await env.DB.prepare(
    `SELECT id, username, display_name, role, active, created_at, updated_at, last_login_at
       FROM users WHERE id = ?`
  ).bind(userId).first();
  return json({ user: publicUser(row) });
}

/* ---------- router ---------- */

async function route(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (!env.DB) throw new HttpError(500, 'ยังไม่ได้เชื่อมต่อฐานข้อมูลหลังบ้าน กรุณาติดต่อผู้ดูแลเว็บ');

  const segments = path.split('/').filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch (error) { return part; }
  });
  if (segments[0] !== 'api') throw new HttpError(404, 'ไม่พบคำสั่งที่ต้องการ');

  if (method !== 'GET' && method !== 'HEAD' && !sameOrigin(request, url)) {
    throw new HttpError(403, 'คำขอไม่ได้รับอนุญาต กรุณาใช้งานผ่านหน้าเว็บของโรงเรียน');
  }

  const rest = segments.slice(1);
  const head = rest[0] || '';
  const second = rest[1] || '';

  if (method === 'GET' && head === 'plants' && rest.length === 1) return handlePublicPlants(context);
  if (method === 'GET' && head === 'stats' && rest.length === 1) return handlePublicStats(context);
  if (method === 'GET' && head === 'images' && rest.length >= 3) {
    return handleImage(context, rest.slice(1).join('/'));
  }

  if (head === 'auth') {
    if (method === 'POST' && second === 'login' && rest.length === 2) return handleLogin(context);
    if (method === 'POST' && second === 'logout' && rest.length === 2) return handleLogout(context);
    if (method === 'GET' && second === 'me' && rest.length === 2) {
      const auth = await requireUser(context);
      return json({ user: auth.user });
    }
    if (method === 'POST' && second === 'password' && rest.length === 2) return handleChangePassword(context);
  }

  if (head === 'admin') {
    const resource = second;
    const id = rest[2];
    if (resource === 'plants') {
      if (method === 'GET' && rest.length === 2) return handleAdminPlants(context);
      if (method === 'POST' && rest.length === 2) return handleCreatePlant(context);
      if (method === 'PUT' && rest.length === 3) return handleUpdatePlant(context, id);
      if (method === 'DELETE' && rest.length === 3) return handleDeletePlant(context, id);
      if (method === 'POST' && rest.length === 4 && rest[3] === 'images') return handleUploadImage(context, id);
      if (method === 'PATCH' && rest.length === 5 && rest[3] === 'images') return handleUpdateImage(context, id, rest[4]);
      if (method === 'DELETE' && rest.length === 5 && rest[3] === 'images') return handleDeleteImage(context, id, rest[4]);
    }
    if (resource === 'users') {
      if (method === 'GET' && rest.length === 2) return handleListUsers(context);
      if (method === 'POST' && rest.length === 2) return handleCreateUser(context);
      if ((method === 'PATCH' || method === 'PUT') && rest.length === 3) return handleUpdateUser(context, id);
    }
    if (resource === 'activity' && method === 'GET' && rest.length === 2) return handleActivity(context);
  }

  throw new HttpError(404, 'ไม่พบคำสั่งที่ต้องการ');
}

export async function onRequest(context) {
  try {
    return await route(context);
  } catch (error) {
    if (error instanceof HttpError) return fail(error.message, error.status, error.field);
    console.error('API error:', error && error.stack ? error.stack : error);
    return fail('ระบบหลังบ้านขัดข้อง กรุณาลองใหม่อีกครั้ง', 500);
  }
}

export async function onRequestOptions() {
  return new Response(null, { status: 405, headers: { Allow: 'GET, POST, PUT, PATCH, DELETE' } });
}
