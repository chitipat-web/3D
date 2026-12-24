// For TestFlight (.github/workflows/testflight.yml): are the three secrets there,
// does Apple take the key, does the app have its place in App Store Connect?
// Asked before the build, and says what to do in words: from Xcode the answer
// would come much later and mean little. With KEY_FILE set, also leaves the key
// in that file for Xcode.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ID = /PRODUCT_BUNDLE_IDENTIFIER = (\S+)/.exec(fs.readFileSync(path.join(here, 'Shared.xcconfig'), 'utf8'))[1];
const stop = (what) => { console.log('::error::' + what); process.exit(1); };
const secret = (name) => (process.env[name] || '').trim();

// what is in a box, whatever else was pasted along with it
const uuid = (v) => /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.exec(v)?.[0];
const short = (v) => /^\W*([A-Z0-9]{10})\W*$/.exec(v)?.[1];
function pem(v) { // pasted on a phone, the lines may have run together
  const body = v.replace(/-----[A-Z ]+-----/g, '').replace(/\s|\\n/g, '');
  const text = `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g)?.join('\n')}\n-----END PRIVATE KEY-----\n`;
  try { crypto.createPrivateKey(text); return text; } catch { return ''; }
}
const isNow = (v) => (!v ? 'ยังไม่ได้ใส่' : uuid(v) ? 'ตอนนี้ใส่ Issuer ID ไว้' : short(v) ? 'ตอนนี้ใส่ Key ID ไว้' : pem(v) ? 'ตอนนี้ใส่ข้อความจากไฟล์ .p8 ไว้' : 'ค่าที่ใส่ไว้ไม่ถูกแบบ');
const wrong = [];
function box(name, read, want) {
  const v = secret(name);
  if (!read(v)) wrong.push(`${name}: ${isNow(v)} ต้องเป็น${want}`);
  return read(v);
}
const issuer = box('ASC_ISSUER_ID', uuid, 'รหัสยาวแบบ 8-4-4-4-12 ตัว ที่อยู่เหนือรายการคีย์ในหน้า Integrations');
const key = box('ASC_KEY_ID', short, 'รหัส 10 ตัว (ตัวใหญ่กับตัวเลข) ที่อยู่ในรายการคีย์ ช่อง Key ID');
const key8 = box('ASC_KEY_P8', pem, 'ข้อความทั้งหมดในไฟล์ AuthKey_….p8 รวมบรรทัด BEGIN และ END');
if (wrong.length) {
  for (const w of wrong) console.log('::error::' + w);
  stop('แก้ที่ Settings → Secrets and variables → Actions (รูปดินสอ) แล้วกด Run workflow ใหม่');
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = `${b64({ alg: 'ES256', kid: key, typ: 'JWT' })}.${b64({ iss: issuer, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`;
const token = `${head}.${crypto.sign('sha256', Buffer.from(head), { key: key8, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
async function ask(what) {
  const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + what, { headers: { authorization: 'Bearer ' + token } });
  if (r.ok) return (await r.json()).data;
  const { errors: [e] = [{}] } = await r.json().catch(() => ({}));
  if (r.status === 401) stop('Apple ไม่รับคีย์นี้: Key ID, Issuer ID กับไฟล์ .p8 ต้องมาจากคีย์เดียวกันในแท็บ Team Keys และคีย์ต้องยังไม่ถูก Revoke');
  if (/AGREEMENT/.test(e?.code)) stop('มีข้อตกลงของ Apple ที่ยังไม่ได้กดยอมรับ: เข้า https://developer.apple.com/account กับหน้า Business ใน App Store Connect แล้วกดยอมรับก่อน');
  if (r.status === 403) stop('คีย์นี้สิทธิ์ไม่พอ ให้สร้างคีย์ใหม่ในแท็บ Team Keys แล้วเลือก Access เป็น Admin');
  stop(`Apple ตอบ ${r.status}: ${e?.detail || e?.title || ''}`);
}
const its = (list, field) => list.find((x) => x.attributes[field] === ID);

const id = its(await ask(`bundleIds?filter[identifier]=${ID}&limit=200`), 'identifier');
if (!id) stop(`ยังไม่ได้ลงทะเบียน Bundle ID ${ID} ที่ https://developer.apple.com/account/resources/identifiers/list`);
const app = its(await ask(`apps?filter[bundleId]=${ID}&limit=200`), 'bundleId');
if (!app) stop(`ยังไม่ได้สร้างแอปใน App Store Connect: Apps → + → New App แล้วเลือก Bundle ID ${ID}`);
console.log(`คีย์ใช้ได้ พบแอป "${app.attributes.name}" (${ID})`);

if (process.env.KEY_FILE) fs.writeFileSync(process.env.KEY_FILE, key8, { mode: 0o600 });
else fs.appendFileSync(process.env.GITHUB_OUTPUT, `team=${id.attributes.seedId}\napp=${app.id}\nkey=${key}\nissuer=${issuer}\n`);
