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

const [key, issuer, p8] = [secret('ASC_KEY_ID'), secret('ASC_ISSUER_ID'), secret('ASC_KEY_P8')];
const missing = Object.entries({ ASC_KEY_ID: key, ASC_ISSUER_ID: issuer, ASC_KEY_P8: p8 }).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) stop(`ยังไม่ได้ใส่ secret: ${missing.join(', ')} (Settings → Secrets and variables → Actions → New repository secret)`);
if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(issuer)) stop('ASC_ISSUER_ID ไม่ถูกแบบ ต้องเป็นรหัสยาวแบบ 8-4-4-4-12 ตัว ดูที่หน้า Integrations เหนือรายการคีย์');
if (!/^[A-Z0-9]{8,14}$/.test(key)) stop('ASC_KEY_ID ไม่ถูกแบบ ต้องเป็นตัวอักษรใหญ่กับตัวเลขราว 10 ตัว ดูที่คอลัมน์ Key ID');
// pasted on a phone, the lines may have run together
const body = p8.replace(/-----[A-Z ]+-----/g, '').replace(/\s|\\n/g, '');
const pem = `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g)?.join('\n')}\n-----END PRIVATE KEY-----\n`;
let sign;
try { sign = crypto.createPrivateKey(pem); } catch { stop('ASC_KEY_P8 อ่านไม่ได้ ให้เปิดไฟล์ AuthKey_….p8 ด้วยโปรแกรมข้อความ แล้วคัดลอกทั้งหมดรวมบรรทัด BEGIN และ END มาใส่ใหม่'); }

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = `${b64({ alg: 'ES256', kid: key, typ: 'JWT' })}.${b64({ iss: issuer, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`;
const token = `${head}.${crypto.sign('sha256', Buffer.from(head), { key: sign, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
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

if (process.env.KEY_FILE) fs.writeFileSync(process.env.KEY_FILE, pem, { mode: 0o600 });
else fs.appendFileSync(process.env.GITHUB_OUTPUT, `team=${id.attributes.seedId}\napp=${app.id}\n`);
