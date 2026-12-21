// Uji firestore.rules & storage.rules di Firebase Emulator (tanpa dependensi tambahan).
// Jalankan Emulator lebih dulu dengan proyek demo (tidak menyentuh proyek cloud):
//   firebase emulators:start --only firestore,storage --project demo-imigrasi
// lalu di terminal lain: node scripts/uji-rules.mjs
// Setiap perubahan rules wajib menambah kasus izin & tolak di sini (docs/skema-database.md bagian 10).
/* global Buffer, process, console, fetch */
const P = 'demo-imigrasi';
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`;
const ST = 'http://127.0.0.1:9199/v0/b/demo-imigrasi.appspot.com/o';
const TAHUN = new Date().getUTCFullYear();
const TAHUN_WITA = Number(
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric' }).format(
    new Date(),
  ),
);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(uid, klaim = {}, provider = 'password') {
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    iss: `https://securetoken.google.com/${P}`,
    aud: P,
    auth_time: now,
    iat: now,
    exp: now + 3600,
    sub: uid,
    user_id: uid,
    email: `${uid}@contoh.test`,
    email_verified: true,
    firebase: { sign_in_provider: provider, identities: {} },
    ...klaim,
  })}.`;
}
const akun = (uid, peran, pegawaiId) => token(uid, { aktif: true, peran, pegawaiId });
const U = {
  sa: akun('uSA', ['superadmin'], 'pSA'),
  keu: akun('uKEU', ['keuangan'], 'pKEU'),
  kep: akun('uKEP', ['kepegawaian'], 'pKEP'),
  um: akun('uUM', ['umum'], 'pUM'),
  kop: akun('uKOP', ['koperasi'], 'pKOP'),
  pg: akun('uPG', [], 'pPG'),
  pg2: akun('uPG2', [], 'pPG2'),
  rekan: akun('uREKAN', [], 'pREKAN'), // satu bagian (unitA) dengan pembuat berkas BB
  lainBagian: akun('uLB', [], 'pLB'), // bagian lain (unitB)
  tanpaKlaim: token('uX'),
  anonim: token('uAN', { aktif: true, peran: [], pegawaiId: 'pAN' }, 'anonymous'),
  owner: 'owner',
};

function nilai(v) {
  if (v === null) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number')
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(nilai) } };
  return { mapValue: { fields: medan(v) } };
}
const medan = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, nilai(v)]));
const nama = (path) => `projects/${P}/databases/(default)/documents/${path}`;
const auth = (t) => (t ? { Authorization: `Bearer ${t}` } : {});

// write: satu tulisan, atau daftar tulisan yang dikirim sebagai satu batch
async function commit(t, write) {
  const r = await fetch(`${FS}:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...auth(t) },
    body: JSON.stringify({ writes: Array.isArray(write) ? write : [write] }),
  });
  return r.ok;
}
// waktu: daftar field yang diisi waktu server (serverTimestamp)
const tulisanBuat = (path, data, waktu = []) => ({
  update: { name: nama(path), fields: medan(data) },
  updateTransforms: waktu.map((f) => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' })),
  currentDocument: { exists: false },
});
const tulisanUbah = (path, data, waktu = []) => ({
  update: { name: nama(path), fields: medan(data) },
  updateMask: {
    fieldPaths: [...Object.keys(data)].map((k) =>
      /^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : `\`${k}\``,
    ),
  },
  updateTransforms: waktu.map((f) => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' })),
  currentDocument: { exists: true },
});
const buat = (t, path, data, waktu = []) => commit(t, tulisanBuat(path, data, waktu));
const tulisUlang = (t, path, data, waktu = []) =>
  commit(t, {
    update: { name: nama(path), fields: medan(data) },
    updateTransforms: waktu.map((f) => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' })),
  });
const ubah = (t, path, data, waktu = []) => commit(t, tulisanUbah(path, data, waktu));
const hapusDok = (t, path) => commit(t, { delete: nama(path) });
const ambil = async (t, path) => (await fetch(`${FS}/${path}`, { headers: auth(t) })).ok;
// induk: path dokumen induk untuk subkoleksi (mis. 'pegawai_absensi/AB1')
async function daftar(t, koleksi, { limit, filter, induk } = {}) {
  const q = { from: [{ collectionId: koleksi }] };
  if (limit) q.limit = limit;
  if (filter)
    q.where = {
      fieldFilter: { field: { fieldPath: filter[0] }, op: filter[1], value: nilai(filter[2]) },
    };
  const r = await fetch(`${FS}${induk ? `/${induk}` : ''}:runQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...auth(t) },
    body: JSON.stringify({ structuredQuery: q }),
  });
  return r.ok;
}
// Unggah multipart seperti SDK Firebase (contentType dikirim lewat metadata).
async function unggah(t, path, tipe, ukuran = 100) {
  const batas = 'batasUjiRules';
  const body = Buffer.concat([
    Buffer.from(
      `--${batas}\r\nContent-Type: application/json; charset=utf-8\r\n\r\n${JSON.stringify({ name: path, contentType: tipe })}\r\n--${batas}\r\nContent-Type: ${tipe}\r\n\r\n`,
    ),
    Buffer.alloc(ukuran, 1),
    Buffer.from(`\r\n--${batas}--`),
  ]);
  const r = await fetch(`${ST}?name=${encodeURIComponent(path)}`, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${batas}`,
      'X-Goog-Upload-Protocol': 'multipart',
      ...auth(t),
    },
    body,
  });
  return r.ok;
}
const unduh = async (t, path) =>
  (await fetch(`${ST}/${encodeURIComponent(path)}?alt=media`, { headers: auth(t) })).ok;
const hapusBerkas = async (t, path) =>
  (await fetch(`${ST}/${encodeURIComponent(path)}`, { method: 'DELETE', headers: auth(t) })).ok;
const daftarBerkas = async (t, prefix) =>
  (await fetch(`${ST}?prefix=${encodeURIComponent(prefix)}`, { headers: auth(t) })).ok;

let lulus = 0,
  gagal = 0;
async function cek(judul, harap, janji) {
  const hasil = await janji;
  const ok = hasil === harap;
  ok ? lulus++ : gagal++;
  console.log(`${ok ? 'LULUS' : 'GAGAL'}  [${harap ? 'izin' : 'tolak'}] ${judul}`);
}

const AUDIT = ['dibuatPada', 'diubahPada'];
const audit = (uid) => ({ dibuatOleh: uid, diubahOleh: uid });

// ── Data awal (owner melewati rules) ──────────────────────────────────────
await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}/databases/(default)/documents`, {
  method: 'DELETE',
});
{
  // kosongkan Storage emulator (owner melewati rules)
  const isi = await (await fetch(ST, { headers: auth(U.owner) })).json();
  for (const it of isi.items || []) await hapusBerkas(U.owner, it.name);
}
const pegawaiDasar = {
  nama: 'Budi Contoh',
  nip: '000000000000000000',
  statusKepegawaian: 'pns',
  pangkatId: '',
  pangkatNama: '',
  golongan: '',
  jabatanId: '',
  jabatanNama: '',
  unitId: '',
  seksi: 'Tata Usaha',
  tanggalLahir: '1990-01-01',
  fotoPaths: [],
};
await buat(
  U.owner,
  'pegawai/pPG',
  { ...pegawaiDasar, ...audit('uKEP'), peran: [], aktif: true },
  AUDIT,
);
await buat(
  U.owner,
  'pegawai/pSA2',
  { ...pegawaiDasar, ...audit('uSA'), peran: ['superadmin'], aktif: true },
  AUDIT,
);
await buat(U.owner, 'pegawai_ringkas/pPG2', { nama: 'Siti Contoh', aktif: true });
// Akun uPG (pembuat berkas uji) di bagian unitA: saat Emulator Functions ikut berjalan, pemicu
// diBerkasDitulis menghitung bagianIds berkas dari sini (tanpa ini bagianIds jadi kosong)
await buat(U.owner, 'pegawai_ringkas/pPembuat', {
  nama: 'Budi Contoh',
  authUid: 'uPG',
  aktif: true,
  bagianId: 'unitA',
});
const berkasDasar = (anggota) => ({
  skema: 1,
  jenis: 'perjadin',
  uraian: 'Perjalanan dinas contoh',
  tahunAnggaran: TAHUN,
  dicetak: {},
  anggotaUids: anggota,
  ...audit('uPG'),
});
await buat(
  U.owner,
  'lpj_berkas/B1',
  { ...berkasDasar(['uPG']), versi: 3, sp: { terkunci: true, menimbang: 'x' } },
  AUDIT,
);
await buat(
  U.owner,
  'lpj_berkas/B3',
  {
    ...berkasDasar(['uPG']),
    versi: 5,
    sp: { terkunci: true },
    tte: { terkunci: true },
    spd: { terkunci: true },
  },
  AUDIT,
);
await buat(
  U.owner,
  'lpj_berkas/B2',
  {
    ...berkasDasar(['uPG']),
    versi: 9,
    nomorLpj: `LPJ-${TAHUN}-10-0001`,
    sp: { terkunci: true },
    tte: { terkunci: true },
    spd: { terkunci: true },
    lpj: { terkunci: true },
  },
  AUDIT,
);
await buat(
  U.owner,
  'lpj_berkas/BARSIP',
  {
    ...berkasDasar(['uPG']),
    versi: 9,
    nomorLpj: `LPJ-${TAHUN}-10-0009`,
    sp: { terkunci: true },
    tte: { terkunci: true },
    spd: { terkunci: true },
    lpj: { terkunci: true },
  },
  AUDIT,
);
await buat(U.owner, 'lpj_berkas/BARSIP/keuangan/status', {
  verifikasi: { selesai: true },
  sakti: { selesai: true },
  transfer: { selesai: true },
  arsip: { selesai: true },
});
await buat(U.owner, 'lpj_ringkas/B1', { anggotaUids: ['uPG'], tahunAnggaran: TAHUN });
await buat(U.owner, 'lpj_ringkas/BX', { anggotaUids: ['uLAIN'], tahunAnggaran: TAHUN });
// Berkas satu bagian (keputusan 2026-12-09): rekan satu subbagian/seksi hanya melihat
await buat(U.owner, 'pegawai_ringkas/pREKAN', {
  nama: 'Rekan Contoh',
  aktif: true,
  bagianId: 'unitA',
});
await buat(U.owner, 'pegawai_ringkas/pLB', { nama: 'Lain Contoh', aktif: true, bagianId: 'unitB' });
await buat(
  U.owner,
  'lpj_berkas/BB',
  { ...berkasDasar(['uPG']), versi: 1, bagianIds: ['unitA'], sp: { terkunci: false } },
  AUDIT,
);
await buat(U.owner, 'lpj_ringkas/BB', {
  anggotaUids: ['uPG'],
  bagianIds: ['unitA'],
  tahunAnggaran: TAHUN,
});
const drppDasar = {
  tahunAnggaran: TAHUN,
  tanggal: `${TAHUN}-10-30`,
  berkasIds: ['B2'],
  masuk: {},
  dokumen: {},
  anggotaUids: ['uPG'],
  ...audit('uKEU'),
};
await buat(U.owner, 'lpj_drpp/D1', { ...drppDasar, status: 'aktif' }, AUDIT);
await buat(
  U.owner,
  'lpj_drpp/D2',
  { ...drppDasar, status: 'batal', berkasIds: [], batal: { alasan: 'uji', berkasIds: ['B2'] } },
  AUDIT,
);
const nomorDasar = {
  nomorUrut: 1,
  tahun: TAHUN,
  tanggal: `${TAHUN}-10-01`,
  jenisSurat: '',
  kode: [],
  perihal: 'Undangan rapat',
  tujuan: 'Kanwil',
  seksi: 'Tata Usaha',
  berkasId: null,
  status: 'aktif',
  ...audit('uPG'),
};
await buat(
  U.owner,
  'surat_nomor/N1',
  { ...nomorDasar, nomor: 'W20.IMI.1-0001', sumber: 'register' },
  AUDIT,
);
await buat(
  U.owner,
  'surat_nomor/N4',
  { ...nomorDasar, nomor: 'SP-SRIKANDI-1', sumber: 'srikandi', berkasId: 'B2' },
  AUDIT,
);
await buat(U.owner, `sistem_penghitung/surat_${TAHUN}`, { nilai: 1 });
await buat(U.owner, `sistem_penghitung/lpj_${TAHUN}`, { nilai: 1 });

// ── Identitas ─────────────────────────────────────────────────────────────
await cek('tanpa login membaca pegawai_ringkas', false, ambil(null, 'pegawai_ringkas/pPG2'));
await cek(
  'akun tanpa claim aktif membaca pegawai_ringkas',
  false,
  ambil(U.tanpaKlaim, 'pegawai_ringkas/pPG2'),
);
await cek(
  'akun anonim (bukan password) membaca pegawai_ringkas',
  false,
  ambil(U.anonim, 'pegawai_ringkas/pPG2'),
);
await cek('pegawai membaca pegawai_ringkas', true, ambil(U.pg, 'pegawai_ringkas/pPG2'));
await cek('pegawai daftar pegawai_ringkas tanpa limit', false, daftar(U.pg, 'pegawai_ringkas'));
await cek(
  'pegawai daftar pegawai_ringkas limit 50',
  true,
  daftar(U.pg, 'pegawai_ringkas', { limit: 50 }),
);
await cek('pegawai membaca dokumen pegawai sendiri', true, ambil(U.pg, 'pegawai/pPG'));
await cek('pegawai membaca dokumen pegawai orang lain', false, ambil(U.pg2, 'pegawai/pPG'));
await cek(
  'pegawai membuat dokumen pegawai',
  false,
  buat(U.pg, 'pegawai/pBaru', { ...pegawaiDasar, ...audit('uPG') }, AUDIT),
);
await cek(
  'Kepegawaian membuat pegawai sah',
  true,
  buat(U.kep, 'pegawai/pBaru', { ...pegawaiDasar, ...audit('uKEP') }, AUDIT),
);
await cek(
  'Kepegawaian membuat pegawai berisi peran',
  false,
  buat(
    U.kep,
    'pegawai/pBaru2',
    { ...pegawaiDasar, ...audit('uKEP'), peran: ['superadmin'] },
    AUDIT,
  ),
);
await cek(
  'Kepegawaian memberi peran lewat update',
  false,
  ubah(U.kep, 'pegawai/pPG', { peran: ['keuangan'], diubahOleh: 'uKEP' }, ['diubahPada']),
);
await cek(
  'Kepegawaian mengubah nama pegawai',
  true,
  ubah(U.kep, 'pegawai/pPG', { nama: 'Budi Contoh Baru', diubahOleh: 'uKEP' }, ['diubahPada']),
);
await cek(
  'Kepegawaian menyimpan gelar terpisah dari nama',
  true,
  ubah(
    U.kep,
    'pegawai/pPG',
    { gelarDepan: 'Dr.', gelarBelakang: 'S.H., M.H.', diubahOleh: 'uKEP' },
    ['diubahPada'],
  ),
);
await cek(
  'gelar lebih dari 60 karakter',
  false,
  ubah(U.kep, 'pegawai/pPG', { gelarBelakang: 'S.'.repeat(31), diubahOleh: 'uKEP' }, [
    'diubahPada',
  ]),
);
await cek(
  'Kepegawaian membuat pegawai bergelar',
  true,
  buat(
    U.kep,
    'pegawai/pBaru3',
    { ...pegawaiDasar, gelarDepan: '', gelarBelakang: 'S.Kom.', ...audit('uKEP') },
    AUDIT,
  ),
);
await cek(
  'Kepegawaian mengubah data Super Admin',
  false,
  ubah(U.kep, 'pegawai/pSA2', { nama: 'X', diubahOleh: 'uKEP' }, ['diubahPada']),
);
await cek(
  'Kepegawaian memalsukan diubahOleh',
  false,
  ubah(U.kep, 'pegawai/pPG', { nama: 'Y', diubahOleh: 'uLAIN' }, ['diubahPada']),
);
await cek('Kepegawaian menghapus pegawai', false, commit(U.kep, { delete: nama('pegawai/pPG') }));
await cek(
  'preferensi sendiri',
  true,
  tulisUlang(U.pg, 'pengguna_preferensi/uPG', { modeGelap: true }, ['diubahPada']),
);
await cek(
  'preferensi orang lain',
  false,
  tulisUlang(U.pg, 'pengguna_preferensi/uPG2', { modeGelap: true }, ['diubahPada']),
);
await cek(
  'ucapan ultah sah',
  true,
  buat(
    U.pg,
    `ultah_ucapan/${TAHUN_WITA}_pPG2_uPG`,
    {
      tahun: TAHUN_WITA,
      untukPegawaiId: 'pPG2',
      dariUid: 'uPG',
      pesan: 'Selamat!',
      terimaKasih: false,
      terimaKasihPada: null,
    },
    ['dibuatPada'],
  ),
);
await cek(
  'ucapan ultah dengan pengirim palsu',
  false,
  buat(
    U.pg,
    `ultah_ucapan/${TAHUN_WITA}_pPG2_uLAIN`,
    {
      tahun: TAHUN_WITA,
      untukPegawaiId: 'pPG2',
      dariUid: 'uLAIN',
      pesan: 'x',
      terimaKasih: false,
      terimaKasihPada: null,
    },
    ['dibuatPada'],
  ),
);
await cek(
  'ucapan ultah untuk diri sendiri',
  false,
  buat(
    U.pg,
    `ultah_ucapan/${TAHUN_WITA}_pPG_uPG`,
    {
      tahun: TAHUN_WITA,
      untukPegawaiId: 'pPG',
      dariUid: 'uPG',
      pesan: 'x',
      terimaKasih: false,
      terimaKasihPada: null,
    },
    ['dibuatPada'],
  ),
);

// ── Foto pegawai, pejabat, kejutan & ucapan ulang tahun (P7) ──────────────
const fotoPPG = (n) => `pegawai/pPG/foto/${1767225600000 + n}-f.jpg`;
const ubahFoto = (fotoPaths) =>
  ubah(U.kep, 'pegawai/pPG', { fotoPaths, diubahOleh: 'uKEP' }, ['diubahPada']);
await cek('Kepegawaian menyimpan fotoPaths sah', true, ubahFoto([fotoPPG(1), fotoPPG(2)]));
await cek(
  'fotoPaths menunjuk folder pegawai lain',
  false,
  ubahFoto(['pegawai/pPG2/foto/1767225600001-f.jpg']),
);
await cek(
  'fotoPaths menunjuk folder thumb',
  false,
  ubahFoto(['pegawai/pPG/thumb/1767225600001-f.jpg']),
);
await cek('fotoPaths berisi path ganda', false, ubahFoto([fotoPPG(1), fotoPPG(1)]));
await cek(
  'fotoPaths lebih dari 9',
  false,
  ubahFoto(Array.from({ length: 10 }, (_, i) => fotoPPG(i))),
);
await cek('fotoPaths berisi bukan teks', false, ubahFoto([fotoPPG(1), 5]));
await cek(
  'Kepegawaian membuat pegawai dengan foto di folder sendiri',
  true,
  buat(
    U.kep,
    'pegawai/pFoto',
    { ...pegawaiDasar, fotoPaths: ['pegawai/pFoto/foto/1767225600001-f.jpg'], ...audit('uKEP') },
    AUDIT,
  ),
);

const pejabatBaru = (pegawaiId, jenis = 'ppk') => ({
  jenis,
  pegawaiId,
  berlakuMulai: `${TAHUN}-01-01`,
  berlakuSampai: null,
});
await cek(
  'Kepegawaian menetapkan PPK',
  true,
  buat(U.kep, 'pegawai_pejabat/J1', { ...pejabatBaru('pPG'), ...audit('uKEP') }, AUDIT),
);
await cek(
  'Keuangan menetapkan pejabat',
  false,
  buat(U.keu, 'pegawai_pejabat/J2', { ...pejabatBaru('pPG'), ...audit('uKEU') }, AUDIT),
);
await cek(
  'pegawai menetapkan pejabat',
  false,
  buat(U.pg, 'pegawai_pejabat/J2', { ...pejabatBaru('pPG'), ...audit('uPG') }, AUDIT),
);
await cek(
  'pejabat untuk pegawai yang tidak ada',
  false,
  buat(U.kep, 'pegawai_pejabat/J3', { ...pejabatBaru('pTIDAKADA'), ...audit('uKEP') }, AUDIT),
);
await cek(
  'jenis pejabat tidak dikenal',
  false,
  buat(U.kep, 'pegawai_pejabat/J4', { ...pejabatBaru('pPG', 'direktur'), ...audit('uKEP') }, AUDIT),
);
await cek('pegawai membaca daftar pejabat', true, daftar(U.pg, 'pegawai_pejabat', { limit: 200 }));
await cek('daftar pejabat melebihi batas', false, daftar(U.pg, 'pegawai_pejabat', { limit: 201 }));
await cek(
  'Kepegawaian mengakhiri masa jabatan',
  true,
  ubah(U.kep, 'pegawai_pejabat/J1', { berlakuSampai: `${TAHUN}-06-30`, diubahOleh: 'uKEP' }, [
    'diubahPada',
  ]),
);
await cek(
  'tanggal akhir sebelum tanggal mulai',
  false,
  ubah(U.kep, 'pegawai_pejabat/J1', { berlakuSampai: `${TAHUN - 1}-12-31`, diubahOleh: 'uKEP' }, [
    'diubahPada',
  ]),
);
await cek(
  'mengganti pegawai pada penetapan',
  false,
  ubah(U.kep, 'pegawai_pejabat/J1', { pegawaiId: 'pSA2', diubahOleh: 'uKEP' }, ['diubahPada']),
);
await cek(
  'Keuangan mengakhiri masa jabatan',
  false,
  ubah(U.keu, 'pegawai_pejabat/J1', { berlakuSampai: `${TAHUN}-07-31`, diubahOleh: 'uKEU' }, [
    'diubahPada',
  ]),
);
await cek('menghapus penetapan pejabat', false, hapusDok(U.kep, 'pegawai_pejabat/J1'));

await cek(
  'pemilik menandai kejutan tahun ini',
  true,
  tulisUlang(U.pg, 'ultah_status/pPG', { kejutanTahun: TAHUN_WITA }, ['kejutanPada']),
);
await cek(
  'pemilik menandai kejutan tahun lain',
  false,
  tulisUlang(U.pg, 'ultah_status/pPG', { kejutanTahun: TAHUN_WITA - 1 }, ['kejutanPada']),
);
await cek(
  'pegawai menandai kejutan orang lain',
  false,
  tulisUlang(U.pg2, 'ultah_status/pPG', { kejutanTahun: TAHUN_WITA }, ['kejutanPada']),
);
await cek('pemilik membaca status kejutannya', true, ambil(U.pg, 'ultah_status/pPG'));
await cek('pegawai lain membaca status kejutan', false, ambil(U.pg2, 'ultah_status/pPG'));
await cek(
  'Kepegawaian me-reset kejutan',
  true,
  ubah(U.kep, 'ultah_status/pPG', { kejutanTahun: null, resetOleh: 'uKEP' }, ['resetPada']),
);
await cek(
  'Kepegawaian me-reset dengan pelaku palsu',
  false,
  ubah(U.kep, 'ultah_status/pPG', { kejutanTahun: null, resetOleh: 'uLAIN' }, ['resetPada']),
);

const ucapanPG = `ultah_ucapan/${TAHUN_WITA}_pPG2_uPG`;
await cek(
  'mengirim ucapan kedua ke orang yang sama',
  false,
  tulisUlang(
    U.pg,
    ucapanPG,
    {
      tahun: TAHUN_WITA,
      untukPegawaiId: 'pPG2',
      dariUid: 'uPG',
      pesan: 'Lagi!',
      terimaKasih: false,
      terimaKasihPada: null,
    },
    ['dibuatPada'],
  ),
);
await cek('pengirim mengubah pesan ucapan', false, ubah(U.pg, ucapanPG, { pesan: 'Ganti' }));
await cek(
  'penerima membalas terima kasih',
  true,
  ubah(U.pg2, ucapanPG, { terimaKasih: true }, ['terimaKasihPada']),
);
await cek(
  'penerima membatalkan terima kasih',
  false,
  ubah(U.pg2, ucapanPG, { terimaKasih: false, terimaKasihPada: null }),
);
await cek(
  'penerima melihat daftar ucapannya',
  true,
  daftar(U.pg2, 'ultah_ucapan', { limit: 50, filter: ['untukPegawaiId', 'EQUAL', 'pPG2'] }),
);
await cek(
  'pegawai melihat ucapan untuk orang lain',
  false,
  daftar(U.pg, 'ultah_ucapan', { limit: 50, filter: ['untukPegawaiId', 'EQUAL', 'pPG2'] }),
);
await cek(
  'pengirim melihat ucapan yang ia kirim',
  true,
  daftar(U.pg, 'ultah_ucapan', { limit: 50, filter: ['dariUid', 'EQUAL', 'uPG'] }),
);
await cek('pegawai menghapus ucapan', false, hapusDok(U.pg2, ucapanPG));
await cek('Kepegawaian menghapus ucapan (reset uji)', true, hapusDok(U.kep, ucapanPG));

// ── LPJ ───────────────────────────────────────────────────────────────────
const berkasBaru = {
  skema: 1,
  jenis: 'perjadin',
  uraian: 'Kegiatan baru',
  tahunAnggaran: TAHUN,
  versi: 1,
  dicetak: {},
  sp: { terkunci: false },
  anggotaUids: ['uPG'],
  ...audit('uPG'),
};
await cek('pegawai membuat berkas LPJ sah', true, buat(U.pg, 'lpj_berkas/BN', berkasBaru, AUDIT));
await cek(
  'membuat berkas dengan nomorLpj sendiri',
  false,
  buat(U.pg, 'lpj_berkas/BN2', { ...berkasBaru, nomorLpj: 'LPJ-PALSU' }, AUDIT),
);
await cek(
  'membuat berkas dengan anggota tambahan',
  false,
  buat(U.pg, 'lpj_berkas/BN3', { ...berkasBaru, anggotaUids: ['uPG', 'uPG2'] }, AUDIT),
);
await cek(
  'membuat berkas langsung berisi SPD',
  false,
  buat(U.pg, 'lpj_berkas/BN4', { ...berkasBaru, spd: { terkunci: false } }, AUDIT),
);
await cek(
  'mengubah SP yang sudah selesai selama SP ber-TTE belum diunggah',
  true,
  ubah(
    U.pg,
    'lpj_berkas/B1',
    { sp: { terkunci: true, menimbang: 'diubah' }, versi: 4, diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'membuka lagi kunci SP yang sudah selesai',
  false,
  ubah(
    U.pg,
    'lpj_berkas/B1',
    { sp: { terkunci: false, menimbang: 'diubah' }, versi: 5, diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'mengisi TTE setelah SP terkunci',
  true,
  ubah(
    U.pg,
    'lpj_berkas/B1',
    { tte: { terkunci: false, nomorSurat: 'X' }, versi: 5, diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'mengisi SPD sebelum TTE terkunci',
  false,
  ubah(U.pg, 'lpj_berkas/B1', { spd: { terkunci: false }, versi: 6, diubahOleh: 'uPG' }, [
    'diubahPada',
  ]),
);
await cek(
  'simpan tanpa menaikkan versi',
  false,
  ubah(U.pg, 'lpj_berkas/B1', { uraian: 'lain', versi: 5, diubahOleh: 'uPG' }, ['diubahPada']),
);
await cek(
  'mengisi LPJ setelah SPD terkunci',
  true,
  ubah(
    U.pg,
    'lpj_berkas/B3',
    { lpj: { terkunci: false, transaksi: [] }, versi: 6, diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'mengunci LPJ sendiri (harus lewat Function)',
  false,
  ubah(
    U.pg,
    'lpj_berkas/B3',
    { lpj: { terkunci: true, transaksi: [] }, versi: 7, diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'menulis tahap/nomor dari klien',
  false,
  ubah(U.pg, 'lpj_berkas/B3', { tahap: 'arsip', versi: 7, diubahOleh: 'uPG' }, ['diubahPada']),
);
await cek('bukan anggota membaca berkas', false, ambil(U.pg2, 'lpj_berkas/B1'));
await cek('Keuangan membaca berkas', true, ambil(U.keu, 'lpj_berkas/B1'));
await cek(
  'pegawai bukan anggota menyunting berkas orang lain',
  false,
  ubah(U.pg2, 'lpj_berkas/B3', { uraian: 'x', versi: 7, diubahOleh: 'uPG2' }, ['diubahPada']),
);
await cek(
  'Keuangan menyunting isi fase berkas siapa pun (keputusan 2026-11-25)',
  true,
  ubah(U.keu, 'lpj_berkas/B3', { uraian: 'x', versi: 7, diubahOleh: 'uKEU' }, ['diubahPada']),
);
await cek(
  'Super Admin menyunting isi fase berkas siapa pun',
  true,
  ubah(U.sa, 'lpj_berkas/B3', { uraian: 'y', versi: 8, diubahOleh: 'uSA' }, ['diubahPada']),
);
// Fase yang sudah selesai masih bisa diedit sampai berkas diarsip (keputusan 2026-11-25)
await cek(
  'mengubah SP setelah SP ber-TTE & nomor surat selesai (belum diarsip)',
  true,
  ubah(
    U.pg,
    'lpj_berkas/B3',
    { sp: { terkunci: true, menimbang: 'diubah' }, versi: 9, diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'mengubah SPD yang sudah selesai (belum diarsip)',
  true,
  ubah(
    U.pg,
    'lpj_berkas/B3',
    { spd: { terkunci: true, maksud: 'diubah' }, versi: 10, diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'membuka lagi kunci SPD yang sudah selesai',
  false,
  ubah(
    U.pg,
    'lpj_berkas/B3',
    { spd: { terkunci: false, maksud: 'diubah' }, versi: 11, diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'mengubah LPJ yang sudah dikunci Function (belum diarsip)',
  true,
  ubah(
    U.pg,
    'lpj_berkas/B2',
    { lpj: { terkunci: true, transaksi: [] }, versi: 10, diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'membuka lagi kunci LPJ',
  false,
  ubah(
    U.pg,
    'lpj_berkas/B2',
    { lpj: { terkunci: false, transaksi: [] }, versi: 11, diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'anggota mengubah SP berkas yang sudah diarsip',
  false,
  ubah(
    U.pg,
    'lpj_berkas/BARSIP',
    { sp: { terkunci: true, menimbang: 'diubah' }, versi: 10, diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'Keuangan mengubah LPJ berkas yang sudah diarsip',
  false,
  ubah(
    U.keu,
    'lpj_berkas/BARSIP',
    { lpj: { terkunci: true, transaksi: [] }, versi: 10, diubahOleh: 'uKEU' },
    ['diubahPada'],
  ),
);
await cek(
  'daftar lpj_berkas langsung (harus lewat ringkas)',
  false,
  daftar(U.keu, 'lpj_berkas', { limit: 10 }),
);
await cek(
  'pegawai daftar ringkas miliknya + limit',
  true,
  daftar(U.pg, 'lpj_ringkas', { limit: 50, filter: ['anggotaUids', 'ARRAY_CONTAINS', 'uPG'] }),
);
await cek('pegawai daftar semua ringkas', false, daftar(U.pg, 'lpj_ringkas', { limit: 50 }));
await cek('Keuangan daftar ringkas tanpa limit', false, daftar(U.keu, 'lpj_ringkas'));
await cek('Keuangan daftar ringkas limit 50', true, daftar(U.keu, 'lpj_ringkas', { limit: 50 }));
await cek('berkas dihapus dari klien', false, commit(U.pg, { delete: nama('lpj_berkas/BN') }));
await cek(
  'bukti pengeluaran sebelum verifikasi',
  true,
  buat(
    U.pg,
    'lpj_berkas/B2/bukti/K1',
    {
      pelaksanaId: 'pPG',
      label: 'Tiket',
      dibuatOleh: 'uPG',
      berkas: {
        path: 'lpj/B2/bukti/pPG/1767225600000-tiket.pdf',
        nama: 'tiket.pdf',
        ukuran: 1000,
        tipe: 'application/pdf',
        diunggahOleh: 'uPG',
      },
    },
    ['dibuatPada'],
  ),
);
await cek(
  'bukti dengan path folder lain',
  false,
  buat(
    U.pg,
    'lpj_berkas/B2/bukti/K2',
    {
      pelaksanaId: 'pPG',
      label: 'Tiket',
      dibuatOleh: 'uPG',
      berkas: {
        path: 'lpj/B9/arsip/1767225600000-x.pdf',
        nama: 'x.pdf',
        ukuran: 1000,
        tipe: 'application/pdf',
        diunggahOleh: 'uPG',
      },
    },
    ['dibuatPada'],
  ),
);
// Hapus lunak: tanda `dihapus` hanya ditulis Function; berkas terhapus terkunci untuk browser
await buat(
  U.owner,
  'lpj_berkas/BHAPUS',
  {
    ...berkasDasar(['uPG']),
    versi: 4,
    nomorLpj: `LPJ-${TAHUN}-10-0099`,
    sp: { terkunci: true },
    dihapus: { oleh: 'uPG', alasan: 'uji' },
  },
  AUDIT,
);
await cek(
  'anggota menandai berkas terhapus sendiri (harus lewat Function)',
  false,
  ubah(U.pg, 'lpj_berkas/B1', { dihapus: { oleh: 'uPG' }, versi: 6, diubahOleh: 'uPG' }, [
    'diubahPada',
  ]),
);
await cek(
  'menyunting berkas yang terhapus',
  false,
  ubah(U.pg, 'lpj_berkas/BHAPUS', { uraian: 'diubah', versi: 5, diubahOleh: 'uPG' }, [
    'diubahPada',
  ]),
);
await cek(
  'Keuangan memproses berkas yang terhapus',
  false,
  buat(
    U.keu,
    'lpj_berkas/BHAPUS/keuangan/status',
    { verifikasi: { selesai: false }, ...audit('uKEU') },
    AUDIT,
  ),
);
await cek('anggota masih bisa membaca berkas terhapus', true, ambil(U.pg, 'lpj_berkas/BHAPUS'));
await cek(
  'verifikasi untuk berkas belum bernomor',
  false,
  buat(
    U.keu,
    'lpj_berkas/B1/keuangan/status',
    { verifikasi: { selesai: false }, ...audit('uKEU') },
    AUDIT,
  ),
);
await cek(
  'SAKTI selesai sebelum verifikasi selesai',
  false,
  buat(
    U.keu,
    'lpj_berkas/B2/keuangan/status',
    { verifikasi: { selesai: false }, sakti: { selesai: true }, ...audit('uKEU') },
    AUDIT,
  ),
);
await cek(
  'pegawai menulis bagian Keuangan',
  false,
  buat(
    U.pg,
    'lpj_berkas/B2/keuangan/status',
    { verifikasi: { selesai: true }, ...audit('uPG') },
    AUDIT,
  ),
);
await cek(
  'Keuangan membuat status keuangan yang sudah bertaut DRPP',
  false,
  buat(
    U.keu,
    'lpj_berkas/B2/keuangan/status',
    { verifikasi: { selesai: true }, arsip: { drppId: 'D1' }, ...audit('uKEU') },
    AUDIT,
  ),
);
await cek(
  'Keuangan menyelesaikan verifikasi',
  true,
  buat(
    U.keu,
    'lpj_berkas/B2/keuangan/status',
    { verifikasi: { selesai: true }, ...audit('uKEU') },
    AUDIT,
  ),
);
const KEU_B2 = 'lpj_berkas/B2/keuangan/status';
await cek(
  'Keuangan menautkan berkas ke DRPP sendiri (hanya Function)',
  false,
  ubah(U.keu, KEU_B2, { arsip: { drppId: 'D1' }, diubahOleh: 'uKEU' }, ['diubahPada']),
);
await cek(
  'Keuangan mencatat bagian Lembar Verifikasi (pelaksana utama supplier)',
  true,
  ubah(
    U.keu,
    KEU_B2,
    { verifikasi: { selesai: true, bagian: 'Urusan Contoh' }, diubahOleh: 'uKEU' },
    ['diubahPada'],
  ),
);
await cek(
  'bagian Lembar Verifikasi lebih dari 120 karakter',
  false,
  ubah(
    U.keu,
    KEU_B2,
    { verifikasi: { selesai: true, bagian: 'B'.repeat(121) }, diubahOleh: 'uKEU' },
    ['diubahPada'],
  ),
);
await cek(
  'no. kwitansi SAKTI lebih dari 60 karakter',
  false,
  ubah(
    U.keu,
    KEU_B2,
    { sakti: { selesai: true, nomorKwitansi: 'K'.repeat(61) }, diubahOleh: 'uKEU' },
    ['diubahPada'],
  ),
);
await cek(
  'Keuangan mencatat no. kwitansi SAKTI',
  true,
  ubah(
    U.keu,
    KEU_B2,
    { sakti: { selesai: true, nomorKwitansi: `00001/KW/000000/${TAHUN}` }, diubahOleh: 'uKEU' },
    ['diubahPada'],
  ),
);
const metaDrpp = (id) => ({
  path: `drpp/${id}/drpp/1767225600000-d.pdf`,
  nama: 'd.pdf',
  ukuran: 1000,
  tipe: 'application/pdf',
  diunggahOleh: 'uKEU',
});
await cek('pelaksana membaca DRPP berkasnya', true, ambil(U.pg, 'lpj_drpp/D1'));
await cek('pegawai lain membaca DRPP', false, ambil(U.pg2, 'lpj_drpp/D1'));
await cek(
  'daftar DRPP anggota tanpa limit',
  false,
  daftar(U.pg, 'lpj_drpp', { filter: ['anggotaUids', 'ARRAY_CONTAINS', 'uPG'] }),
);
await cek(
  'daftar DRPP anggota dengan limit 50',
  true,
  daftar(U.pg, 'lpj_drpp', { limit: 50, filter: ['anggotaUids', 'ARRAY_CONTAINS', 'uPG'] }),
);
await cek(
  'Keuangan membuat DRPP langsung (hanya Function)',
  false,
  buat(U.keu, 'lpj_drpp/D3', { ...drppDasar, status: 'aktif' }, AUDIT),
);
await cek(
  'Keuangan mengisi dokumen DRPP aktif',
  true,
  ubah(U.keu, 'lpj_drpp/D1', { dokumen: { drpp: metaDrpp('D1') }, diubahOleh: 'uKEU' }, [
    'diubahPada',
  ]),
);
await cek(
  'Keuangan mengisi dokumen DRPP yang dibatalkan',
  false,
  ubah(U.keu, 'lpj_drpp/D2', { dokumen: { drpp: metaDrpp('D2') }, diubahOleh: 'uKEU' }, [
    'diubahPada',
  ]),
);
await cek(
  'Keuangan mengubah daftar berkas DRPP (hanya Function)',
  false,
  ubah(U.keu, 'lpj_drpp/D1', { berkasIds: ['B1'], diubahOleh: 'uKEU' }, ['diubahPada']),
);
await cek(
  'Keuangan menulis berkas masuk DRPP (hanya Function)',
  false,
  ubah(U.keu, 'lpj_drpp/D1', { masuk: { B2: { nomorLpj: 'x', total: 1 } }, diubahOleh: 'uKEU' }, [
    'diubahPada',
  ]),
);
await cek(
  'bukti setelah verifikasi selesai',
  false,
  buat(
    U.pg,
    'lpj_berkas/B2/bukti/K3',
    {
      pelaksanaId: 'pPG',
      label: 'Tiket',
      dibuatOleh: 'uPG',
      berkas: {
        path: 'lpj/B2/bukti/pPG/1767225600000-t2.pdf',
        nama: 't2.pdf',
        ukuran: 1000,
        tipe: 'application/pdf',
        diunggahOleh: 'uPG',
      },
    },
    ['dibuatPada'],
  ),
);

// ── MAK ───────────────────────────────────────────────────────────────────
// Akar versi (tingkat 'tahun') hanya ditulis Function; tulisan klien selalu bertanda diubahManual
const nodeMak = {
  tahunAnggaran: TAHUN,
  versiId: 'V1',
  tingkat: 'program',
  kode: 'BF',
  nama: 'Program Contoh',
  indukId: 'V1',
  pagu: 0,
  diubahManual: true,
  aktif: true,
  urutan: 0,
  ...audit('uKEU'),
};
const itemMak = { ...nodeMak, tingkat: 'item', kode: '000001', indukId: 'M1', pagu: 1500000 };
const buatMak = (judul, harap, id, data, u = U.keu) =>
  cek(judul, harap, buat(u, `mak_node/${id}`, data, AUDIT));
await buatMak('Keuangan membuat node MAK', true, 'M1', nodeMak);
await buatMak('pegawai membuat node MAK', false, 'M2', { ...nodeMak, ...audit('uPG') }, U.pg);
await buatMak('Keuangan membuat akar versi MAK langsung', false, 'V2', {
  ...nodeMak,
  tingkat: 'tahun',
  kode: '',
  nama: 'Versi 2',
  indukId: null,
  versiId: 'V2',
});
const tanpaVersi = { ...nodeMak };
delete tanpaVersi.versiId;
await buatMak('node MAK tanpa versiId', false, 'M10', tanpaVersi);
await buatMak('node MAK dari klien tanpa tanda diubah manual', false, 'M11', {
  ...nodeMak,
  diubahManual: false,
});
await buatMak('pagu di tingkat selain Item', false, 'M3', {
  ...nodeMak,
  tingkat: 'akun',
  indukId: 'M1',
  pagu: 5000,
});
await buatMak('pagu berupa teks', false, 'M4', { ...itemMak, pagu: '1.500.000' });
await buatMak('Item dengan pagu angka bulat', true, 'M5', itemMak);
await buatMak('Item dengan realisasi SAKTI melebihi pagu (sisa minus)', true, 'M6', {
  ...itemMak,
  realisasiLalu: 1500000,
  realisasiIni: 634,
});
await buatMak('realisasi periode ini minus (pengembalian)', true, 'M7', {
  ...itemMak,
  realisasiLalu: 500000,
  realisasiIni: -20000,
});
await buatMak('realisasi berupa pecahan', false, 'M9', { ...itemMak, realisasiLalu: 10.5 });
await buatMak('realisasi di tingkat selain Item', false, 'M8', {
  ...nodeMak,
  tingkat: 'akun',
  indukId: 'M1',
  realisasiLalu: 1000,
});
await buatMak('field realisasiAwal (bentuk lama)', false, 'M12', { ...itemMak, realisasiAwal: 1 });
await buatMak('Lock Pagu diisi manual', false, 'M13', { ...itemMak, lockPagu: 1000 });
await cek(
  'Keuangan mengisi realisasi Item yang sudah ada',
  true,
  ubah(U.keu, 'mak_node/M5', { realisasiLalu: 1000000, diubahManual: true, diubahOleh: 'uKEU' }, [
    'diubahPada',
  ]),
);
await cek(
  'pagu diturunkan di bawah realisasi (sisa jadi minus)',
  true,
  ubah(U.keu, 'mak_node/M5', { pagu: 900000, diubahOleh: 'uKEU' }, ['diubahPada']),
);
await cek(
  'Item dipindahkan ke versi MAK lain',
  false,
  ubah(U.keu, 'mak_node/M5', { versiId: 'V2', diubahOleh: 'uKEU' }, ['diubahPada']),
);
await cek(
  'tanda diubah manual dilepas dari klien',
  false,
  ubah(U.keu, 'mak_node/M5', { diubahManual: false, diubahOleh: 'uKEU' }, ['diubahPada']),
);
await cek('menulis realisasi dari klien', false, buat(U.keu, 'mak_realisasi/R1', { jumlah: 1 }));
await cek('pegawai membaca realisasi', false, daftar(U.pg, 'mak_realisasi', { limit: 10 }));
await cek(
  'Keuangan membaca riwayat perubahan MAK',
  true,
  daftar(U.keu, 'mak_perubahan', { limit: 100 }),
);
await cek('riwayat perubahan MAK tanpa limit', false, daftar(U.keu, 'mak_perubahan'));
await cek(
  'pegawai membaca riwayat perubahan MAK',
  false,
  daftar(U.pg, 'mak_perubahan', { limit: 10 }),
);
await cek(
  'Keuangan menulis riwayat perubahan MAK',
  false,
  buat(U.keu, 'mak_perubahan/P1', { jenis: 'ubah' }),
);

// Alokasi Pagu: jalur kode MAK (tingkat mana pun) → urusan/subseksi (Ringkasan Pagu)
const alokasiPagu = {
  tahunAnggaran: TAHUN,
  alokasi: { 'WA/0000/EBA': 'unitA', 'WA/0000/EBA/001/051': 'unitB', 'BF/6161': 'unitB' },
  ...audit('uKEU'),
};
await cek(
  'Keuangan membuat alokasi pagu',
  true,
  buat(U.keu, `mak_alokasi_pagu/${TAHUN}`, alokasiPagu, AUDIT),
);
await cek(
  'pegawai membuat alokasi pagu',
  false,
  buat(
    U.pg,
    `mak_alokasi_pagu/${TAHUN + 1}`,
    { ...alokasiPagu, tahunAnggaran: TAHUN + 1, ...audit('uPG') },
    AUDIT,
  ),
);
await cek(
  'alokasi pagu dengan ID beda dari tahunnya',
  false,
  buat(U.keu, `mak_alokasi_pagu/${TAHUN + 1}`, alokasiPagu, AUDIT),
);
await cek(
  'alokasi pagu tahun yang sudah ditutup (Keuangan)',
  false,
  buat(U.keu, `mak_alokasi_pagu/${TAHUN - 2}`, { ...alokasiPagu, tahunAnggaran: TAHUN - 2 }, AUDIT),
);
await cek(
  'alokasi pagu berupa daftar, bukan peta',
  false,
  buat(
    U.keu,
    `mak_alokasi_pagu/${TAHUN - 1}`,
    { ...alokasiPagu, tahunAnggaran: TAHUN - 1, alokasi: ['unitA'] },
    AUDIT,
  ),
);
await cek(
  'alokasi pagu dengan field lain',
  false,
  buat(
    U.keu,
    `mak_alokasi_pagu/${TAHUN - 1}`,
    { ...alokasiPagu, tahunAnggaran: TAHUN - 1, catatan: 'x' },
    AUDIT,
  ),
);
await cek(
  'Keuangan mengubah alokasi pagu',
  true,
  ubah(
    U.keu,
    `mak_alokasi_pagu/${TAHUN}`,
    { alokasi: { 'WA/0000/EBA': 'unitB' }, diubahOleh: 'uKEU' },
    ['diubahPada'],
  ),
);
await cek(
  'pegawai mengubah alokasi pagu',
  false,
  ubah(U.pg, `mak_alokasi_pagu/${TAHUN}`, { alokasi: {}, diubahOleh: 'uPG' }, ['diubahPada']),
);
await cek(
  'alokasi pagu dipindah ke tahun lain',
  false,
  ubah(U.keu, `mak_alokasi_pagu/${TAHUN}`, { tahunAnggaran: TAHUN + 1, diubahOleh: 'uKEU' }, [
    'diubahPada',
  ]),
);
await cek('pegawai membaca alokasi pagu', true, ambil(U.pg, `mak_alokasi_pagu/${TAHUN}`));
await cek(
  'pengguna tanpa klaim membaca alokasi pagu',
  false,
  ambil(U.tanpaKlaim, `mak_alokasi_pagu/${TAHUN}`),
);
await cek('Keuangan menghapus alokasi pagu', false, hapusDok(U.keu, `mak_alokasi_pagu/${TAHUN}`));
// Pasangan Atur KRO lama: hanya-baca (dimuat sekali ke Alokasi Pagu)
await buat(U.owner, `mak_kro_unit/${TAHUN}`, {
  tahunAnggaran: TAHUN,
  kroUnit: { 'WA/0000/EBA': 'unitA' },
  ...audit('uKEU'),
});
await cek('pegawai membaca pasangan KRO lama', true, ambil(U.pg, `mak_kro_unit/${TAHUN}`));
await cek(
  'Keuangan membuat pasangan KRO lama',
  false,
  buat(
    U.keu,
    `mak_kro_unit/${TAHUN}`,
    { tahunAnggaran: TAHUN, kroUnit: { 'WA/0000/EBA': 'unitA' }, ...audit('uKEU') },
    AUDIT,
  ),
);
// Supplier (lpj_penyedia): dibuat semua pegawai, diubah pembuat atau Keuangan, tidak dihapus
const penyedia = {
  nama: 'CV Contoh Jaya',
  jenisIdentitas: 'nik',
  nomorIdentitas: '0000000000000000',
  jabatan: 'Direktur',
  pangkat: '',
  aktif: true,
};
await cek(
  'pegawai menambah supplier',
  true,
  buat(U.pg, 'lpj_penyedia/S1', { ...penyedia, ...audit('uPG') }, AUDIT),
);
await cek(
  'pegawai menambah supplier dengan NIK bukan 16 digit',
  false,
  buat(U.pg, 'lpj_penyedia/S2', { ...penyedia, nomorIdentitas: '12345', ...audit('uPG') }, AUDIT),
);
await cek(
  'pegawai menambah supplier ber-NPWP 15 digit',
  true,
  buat(
    U.pg,
    'lpj_penyedia/S3',
    { ...penyedia, jenisIdentitas: 'npwp', nomorIdentitas: '000000000000000', ...audit('uPG') },
    AUDIT,
  ),
);
await cek(
  'pegawai menambah supplier dengan jenis identitas lain',
  false,
  buat(U.pg, 'lpj_penyedia/S4', { ...penyedia, jenisIdentitas: 'sim', ...audit('uPG') }, AUDIT),
);
await cek(
  'pegawai menambah supplier yang langsung nonaktif',
  false,
  buat(U.pg, 'lpj_penyedia/S5', { ...penyedia, aktif: false, ...audit('uPG') }, AUDIT),
);
await cek(
  'pegawai menambah supplier atas nama orang lain',
  false,
  buat(U.pg, 'lpj_penyedia/S6', { ...penyedia, ...audit('uPG2') }, AUDIT),
);
await cek(
  'pembuat mengubah suppliernya',
  true,
  ubah(U.pg, 'lpj_penyedia/S1', { jabatan: 'Pemilik', diubahOleh: 'uPG' }, ['diubahPada']),
);
await cek(
  'pegawai lain mengubah supplier',
  false,
  ubah(U.pg2, 'lpj_penyedia/S1', { jabatan: 'Pemilik', diubahOleh: 'uPG2' }, ['diubahPada']),
);
await cek(
  'Keuangan menonaktifkan supplier pegawai lain',
  true,
  ubah(U.keu, 'lpj_penyedia/S1', { aktif: false, diubahOleh: 'uKEU' }, ['diubahPada']),
);
await cek(
  'pembuat mengganti pencatat pembuat supplier',
  false,
  ubah(U.pg, 'lpj_penyedia/S3', { dibuatOleh: 'uPG2', diubahOleh: 'uPG' }, ['diubahPada']),
);
await cek('pegawai membaca supplier', true, ambil(U.pg2, 'lpj_penyedia/S1'));
await cek('pegawai mendaftar supplier', true, daftar(U.pg2, 'lpj_penyedia', { limit: 500 }));
await cek(
  'pegawai mendaftar supplier tanpa batas wajar',
  false,
  daftar(U.pg2, 'lpj_penyedia', { limit: 1000 }),
);
await cek('pengguna tanpa klaim membaca supplier', false, ambil(U.tanpaKlaim, 'lpj_penyedia/S1'));
await cek('pembuat menghapus supplier', false, hapusDok(U.pg, 'lpj_penyedia/S3'));
await cek(
  'Keuangan membaca simpanan node terhapus',
  false,
  daftar(U.keu, 'simpanan', { limit: 10, induk: 'mak_perubahan/P1' }),
);

// ── Persuratan ────────────────────────────────────────────────────────────
await cek(
  'pegawai membuat nomor surat langsung',
  false,
  buat(U.pg, 'surat_nomor/N2', { nomor: 'X' }),
);
await cek(
  'Keuangan membuat nomor surat langsung',
  false,
  buat(U.keu, 'surat_nomor/N3', { nomor: 'X' }),
);
await cek(
  'pegawai membaca register nomor (limit)',
  true,
  daftar(U.pg, 'surat_nomor', { limit: 50 }),
);
await cek(
  'pemohon mengubah keterangan nomor (perihal, tujuan)',
  true,
  ubah(
    U.pg,
    'surat_nomor/N1',
    { perihal: 'Undangan rapat koordinasi', tujuan: 'Kanwil Bali', diubahOleh: 'uPG' },
    ['diubahPada'],
  ),
);
await cek(
  'pegawai lain mengubah keterangan nomor',
  false,
  ubah(U.pg2, 'surat_nomor/N1', { perihal: 'Ganti', diubahOleh: 'uPG2' }, ['diubahPada']),
);
await cek(
  'pemohon mengubah nomor suratnya',
  false,
  ubah(U.pg, 'surat_nomor/N1', { nomor: 'W20.IMI.1-0099', diubahOleh: 'uPG' }, ['diubahPada']),
);
await cek(
  'memindahkan tanggal nomor ke tahun lain',
  false,
  ubah(U.pg, 'surat_nomor/N1', { tanggal: `${TAHUN - 1}-12-31`, diubahOleh: 'uPG' }, [
    'diubahPada',
  ]),
);
await cek(
  'Keuangan mengubah keterangan nomor milik orang lain',
  false,
  ubah(U.keu, 'surat_nomor/N1', { seksi: 'Keuangan', diubahOleh: 'uKEU' }, ['diubahPada']),
);
await cek(
  'Umum mengubah keterangan nomor milik orang lain',
  true,
  ubah(U.um, 'surat_nomor/N1', { seksi: 'Umum', diubahOleh: 'uUM' }, ['diubahPada']),
);
await cek(
  'Super Admin mengubah keterangan nomor milik orang lain',
  true,
  ubah(U.sa, 'surat_nomor/N1', { seksi: 'Tata Usaha', diubahOleh: 'uSA' }, ['diubahPada']),
);
await cek(
  'mengubah keterangan nomor SP Srikandi',
  false,
  ubah(U.pg, 'surat_nomor/N4', { perihal: 'Ganti', diubahOleh: 'uPG' }, ['diubahPada']),
);
await cek(
  'pegawai membatalkan nomor',
  false,
  ubah(
    U.pg,
    'surat_nomor/N1',
    { status: 'batal', alasanBatal: 'salah', dibatalkanOleh: 'uPG', diubahOleh: 'uPG' },
    ['dibatalkanPada', 'diubahPada'],
  ),
);
await cek(
  'Keuangan membatalkan nomor',
  false,
  ubah(
    U.keu,
    'surat_nomor/N1',
    { status: 'batal', alasanBatal: 'salah ketik', dibatalkanOleh: 'uKEU', diubahOleh: 'uKEU' },
    ['dibatalkanPada', 'diubahPada'],
  ),
);
await cek(
  'Umum membatalkan nomor dengan alasan',
  true,
  ubah(
    U.um,
    'surat_nomor/N1',
    { status: 'batal', alasanBatal: 'salah ketik', dibatalkanOleh: 'uUM', diubahOleh: 'uUM' },
    ['dibatalkanPada', 'diubahPada'],
  ),
);
await cek(
  'mengubah keterangan nomor yang sudah batal',
  false,
  ubah(U.um, 'surat_nomor/N1', { perihal: 'Lagi', diubahOleh: 'uUM' }, ['diubahPada']),
);
await cek(
  'Super Admin menulis penghitung',
  false,
  tulisUlang(U.sa, `sistem_penghitung/surat_${TAHUN}`, { nilai: 0 }),
);
await cek(
  'pegawai membaca penghitung nomor surat (pratinjau)',
  true,
  ambil(U.pg, `sistem_penghitung/surat_${TAHUN}`),
);
await cek('pegawai membaca penghitung lain', false, ambil(U.pg, `sistem_penghitung/lpj_${TAHUN}`));
await cek('Super Admin membaca penghitung', true, ambil(U.sa, `sistem_penghitung/lpj_${TAHUN}`));
await cek(
  'Keuangan membuat kode surat',
  false,
  buat(
    U.keu,
    'surat_kode/K5',
    {
      kode: 'W20.IMI.2',
      nama: 'Kanim Lain',
      tingkat: 0,
      indukId: null,
      aktif: true,
      urutan: 0,
      ...audit('uKEU'),
    },
    AUDIT,
  ),
);
await cek(
  'Umum membuat kode surat tingkat KOP',
  true,
  buat(
    U.um,
    'surat_kode/K0',
    {
      kode: 'W20.IMI.1',
      nama: 'Kanim Buleleng',
      tingkat: 0,
      indukId: null,
      aktif: true,
      urutan: 0,
      ...audit('uUM'),
    },
    AUDIT,
  ),
);
await cek(
  'pegawai membuat kode surat',
  false,
  buat(
    U.pg,
    'surat_kode/K1',
    {
      kode: 'UM',
      nama: 'Umum',
      tingkat: 1,
      indukId: 'K0',
      aktif: true,
      urutan: 0,
      ...audit('uPG'),
    },
    AUDIT,
  ),
);
await cek(
  'kode surat dengan karakter tidak sah',
  false,
  buat(
    U.um,
    'surat_kode/K2',
    {
      kode: 'UM 01',
      nama: 'Umum',
      tingkat: 1,
      indukId: 'K0',
      aktif: true,
      urutan: 0,
      ...audit('uUM'),
    },
    AUDIT,
  ),
);
await cek(
  'Keuangan mengubah kode surat',
  false,
  ubah(U.keu, 'surat_kode/K0', { nama: 'Ganti', diubahOleh: 'uKEU' }, ['diubahPada']),
);
await cek(
  'Umum menonaktifkan kode surat',
  true,
  ubah(U.um, 'surat_kode/K0', { aktif: false, diubahOleh: 'uUM' }, ['diubahPada']),
);
await cek(
  'Umum memindahkan induk kode surat',
  false,
  ubah(U.um, 'surat_kode/K0', { tingkat: 1, indukId: 'K9', diubahOleh: 'uUM' }, ['diubahPada']),
);
await cek('Umum menghapus kode surat', false, hapusDok(U.um, 'surat_kode/K0'));

// ── Inventory ─────────────────────────────────────────────────────────────
await cek(
  'Umum membuat penjaga kode SAKTI',
  true,
  buat(U.um, 'inventory_kode/1010101001', { jenis: 'kategori', refId: 'K1', dibuatOleh: 'uUM' }, [
    'dibuatPada',
  ]),
);
await cek(
  'kode SAKTI ganda (ditulis ulang)',
  false,
  tulisUlang(
    U.um,
    'inventory_kode/1010101001',
    { jenis: 'kategori', refId: 'K2', dibuatOleh: 'uUM' },
    ['dibuatPada'],
  ),
);
await cek(
  'Umum membuat kategori sah',
  true,
  buat(
    U.um,
    'inventory_kategori/K1',
    { kode: '1010101001', nama: 'Alat Tulis', akunKode: '', aktif: true, ...audit('uUM') },
    AUDIT,
  ),
);
await cek(
  'pegawai membuat kategori',
  false,
  buat(
    U.pg,
    'inventory_kategori/K2',
    { kode: '1010101002', nama: 'X', akunKode: '', aktif: true, ...audit('uPG') },
    AUDIT,
  ),
);
await cek(
  'Umum mencatat barang masuk langsung',
  false,
  buat(U.um, 'inventory_masuk/T1', { jumlah: 5 }),
);
const barangDasar = {
  kode: '000001',
  kategoriId: 'K1',
  nama: 'Pulpen Contoh',
  satuan: 'buah',
  stokAwal: 10,
  stokMin: 2,
  aktif: true,
  ...audit('uUM'),
};
await cek('Umum membuat barang sah', true, buat(U.um, 'inventory_barang/BR1', barangDasar, AUDIT));
await buat(
  U.owner,
  'inventory_barang/BR2',
  { ...barangDasar, kode: '000002', adaTransaksi: true },
  AUDIT,
);
await buat(U.owner, `inventory_saldo/${TAHUN}`, { tahun: TAHUN, masuk: { BR2: 5 } });
await cek(
  'Umum mengubah stok minimum barang',
  true,
  ubah(U.um, 'inventory_barang/BR1', { stokMin: 3, diubahOleh: 'uUM' }, ['diubahPada']),
);
await cek(
  'Umum mengubah kode SAKTI barang langsung (hanya Function)',
  false,
  ubah(U.um, 'inventory_barang/BR1', { kode: '000009', diubahOleh: 'uUM' }, ['diubahPada']),
);
await cek(
  'Umum mengubah kode SAKTI kategori langsung (hanya Function)',
  false,
  ubah(U.um, 'inventory_kategori/K1', { kode: '1010101009', diubahOleh: 'uUM' }, ['diubahPada']),
);
await cek(
  'stok awal barang yang sudah punya transaksi terkunci',
  false,
  ubah(U.um, 'inventory_barang/BR2', { stokAwal: 99, diubahOleh: 'uUM' }, ['diubahPada']),
);
await cek(
  'Umum menandai adaTransaksi sendiri',
  false,
  ubah(U.um, 'inventory_barang/BR1', { adaTransaksi: true, diubahOleh: 'uUM' }, ['diubahPada']),
);
await cek(
  'Umum menonaktifkan barang',
  true,
  ubah(U.um, 'inventory_barang/BR1', { aktif: false, diubahOleh: 'uUM' }, ['diubahPada']),
);
await cek('Umum menghapus barang', false, hapusDok(U.um, 'inventory_barang/BR1'));
await cek(
  'pegawai membaca ringkasan stok (limit)',
  true,
  daftar(U.pg, 'inventory_saldo', { limit: 20 }),
);
await cek('daftar ringkasan stok tanpa limit', false, daftar(U.pg, 'inventory_saldo'));
await cek(
  'Umum menulis ringkasan stok (hanya Function)',
  false,
  tulisUlang(U.um, `inventory_saldo/${TAHUN}`, { tahun: TAHUN, masuk: { BR2: 500 } }),
);

// ── Koleksi lain ──────────────────────────────────────────────────────────
await cek(
  'Super Admin menulis koleksi tak dikenal (MAK lama)',
  false,
  buat(U.sa, 'MAK/x', { a: 1 }),
);
await cek('Super Admin membaca koleksi tak dikenal', false, ambil(U.sa, 'userSettings/x'));

// ── Storage ───────────────────────────────────────────────────────────────
const scan = 'lpj/B1/tte/1767225600000-scan.pdf';
await cek('anggota mengunggah scan TTE (PDF)', true, unggah(U.pg, scan, 'application/pdf'));
await cek(
  'bukan anggota mengunggah scan TTE',
  false,
  unggah(U.pg2, 'lpj/B1/tte/1767225600001-scan.pdf', 'application/pdf'),
);
await cek(
  'Keuangan mengunggah scan TTE berkas orang lain',
  true,
  unggah(U.keu, 'lpj/B1/tte/1767225600005-scan.pdf', 'application/pdf'),
);
await cek(
  'mengganti scan TTE setelah TTE selesai (belum diarsip)',
  true,
  unggah(U.pg, 'lpj/B3/tte/1767225600006-scan.pdf', 'application/pdf'),
);
await cek(
  'mengunggah scan TTE berkas yang sudah diarsip',
  false,
  unggah(U.pg, 'lpj/BARSIP/tte/1767225600007-scan.pdf', 'application/pdf'),
);
await cek('mengunggah SVG', false, unggah(U.pg, 'lpj/B1/tte/1767225600002-x.svg', 'image/svg+xml'));
await cek(
  'nama berkas tidak berpola',
  false,
  unggah(U.pg, 'lpj/B1/tte/scan.pdf', 'application/pdf'),
);
await cek('menimpa berkas yang sudah ada', false, unggah(U.pg, scan, 'application/pdf'));
await cek(
  'scan TTE lebih dari 5 MB',
  false,
  unggah(U.pg, 'lpj/B1/tte/1767225600003-besar.pdf', 'application/pdf', 5 * 1024 * 1024 + 1),
);
await cek(
  'foto laporan sebelum LPJ terkunci',
  false,
  unggah(U.pg, 'lpj/B1/laporan/1767225600004-f.jpg', 'image/jpeg'),
);
await cek(
  'foto laporan setelah LPJ terkunci',
  true,
  unggah(U.pg, 'lpj/B2/laporan/1767225600004-f.jpg', 'image/jpeg'),
);
await cek(
  'foto laporan PDF',
  false,
  unggah(U.pg, 'lpj/B2/laporan/1767225600009-f.pdf', 'application/pdf'),
);
await cek(
  'foto laporan lebih dari 300 KB',
  false,
  unggah(U.pg, 'lpj/B2/laporan/1767225600010-f.jpg', 'image/jpeg', 301 * 1024),
);
await cek(
  'scan TTE untuk berkas yang SP-nya belum terkunci',
  false,
  unggah(U.pg, 'lpj/BN/tte/1767225600011-s.pdf', 'application/pdf'),
);
await cek('anggota membaca scan', true, unduh(U.pg, scan));
await cek('bukan anggota membaca scan', false, unduh(U.pg2, scan));
await cek('tanpa login membaca scan', false, unduh(null, scan));
await cek('daftar isi folder lpj', false, daftarBerkas(U.keu, 'lpj/'));
await cek(
  'pegawai mengunggah arsip Keuangan',
  false,
  unggah(U.pg, 'lpj/B2/keuangan/arsip/1767225600005-a.pdf', 'application/pdf'),
);
await cek(
  'Keuangan mengunggah arsip',
  true,
  unggah(U.keu, 'lpj/B2/keuangan/arsip/1767225600005-a.pdf', 'application/pdf'),
);
await cek(
  'Keuangan menghapus arsip',
  false,
  hapusBerkas(U.keu, 'lpj/B2/keuangan/arsip/1767225600005-a.pdf'),
);
await cek(
  'bukti setelah verifikasi selesai (Storage)',
  false,
  unggah(U.pg, 'lpj/B2/bukti/pPG/1767225600006-b.pdf', 'application/pdf'),
);
await cek(
  'Kepegawaian mengunggah thumbnail',
  true,
  unggah(U.kep, 'pegawai/pPG/thumb/1767225600007-t.jpg', 'image/jpeg'),
);
await cek(
  'pegawai lain melihat thumbnail',
  true,
  unduh(U.pg2, 'pegawai/pPG/thumb/1767225600007-t.jpg'),
);
await cek(
  'Kepegawaian mengunggah foto asli',
  true,
  unggah(U.kep, 'pegawai/pPG/foto/1767225600008-f.jpg', 'image/jpeg'),
);
await cek(
  'pegawai lain melihat foto asli',
  false,
  unduh(U.pg2, 'pegawai/pPG/foto/1767225600008-f.jpg'),
);
await cek(
  'pemilik melihat foto aslinya',
  true,
  unduh(U.pg, 'pegawai/pPG/foto/1767225600008-f.jpg'),
);

await cek(
  'Kepegawaian mengunggah thumbnail PNG',
  false,
  unggah(U.kep, 'pegawai/pPG/thumb/1767225600009-t.png', 'image/png'),
);
await cek(
  'thumbnail lebih dari 60 KB',
  false,
  unggah(U.kep, 'pegawai/pPG/thumb/1767225600010-t.jpg', 'image/jpeg', 61 * 1024),
);
await cek(
  'foto asli lebih dari 300 KB',
  false,
  unggah(U.kep, 'pegawai/pPG/foto/1767225600011-f.jpg', 'image/jpeg', 301 * 1024),
);
await cek(
  'pegawai mengunggah fotonya sendiri',
  false,
  unggah(U.pg, 'pegawai/pPG/foto/1767225600012-f.jpg', 'image/jpeg'),
);
await cek(
  'menimpa foto yang sudah ada',
  false,
  unggah(U.kep, 'pegawai/pPG/foto/1767225600008-f.jpg', 'image/jpeg'),
);
await cek(
  'Kepegawaian menghapus foto pegawai',
  true,
  hapusBerkas(U.kep, 'pegawai/pPG/foto/1767225600008-f.jpg'),
);
await cek(
  'pegawai menghapus thumbnail',
  false,
  hapusBerkas(U.pg, 'pegawai/pPG/thumb/1767225600007-t.jpg'),
);

// ── Meta di dalam bagian LPJ: tte.scan, laporan.foto, lampiran.foto/nota (P8) ──
const metaUji = (path, tipe = 'image/jpeg', ukuran = 2048) => ({
  path,
  nama: 'contoh.jpg',
  ukuran,
  tipe,
  diunggahPada: new Date(),
  diunggahOleh: 'uPG',
});
const ubahBagian = (path, versi, bagian) =>
  ubah(U.pg, path, { ...bagian, versi, diubahOleh: 'uPG' }, ['diubahPada']);
await buat(
  U.owner,
  'lpj_berkas/BM1',
  { ...berkasDasar(['uPG']), versi: 1, sp: { terkunci: true } },
  AUDIT,
);
await buat(
  U.owner,
  'lpj_berkas/BM2',
  {
    ...berkasDasar(['uPG']),
    versi: 1,
    sp: { terkunci: true },
    tte: { terkunci: true },
    spd: { terkunci: true },
    lpj: { terkunci: true },
  },
  AUDIT,
);
await buat(
  U.owner,
  'lpj_berkas/BM3',
  { ...berkasDasar(['uPG']), jenis: 'nonperjadin', versi: 1, spby: { terkunci: true } },
  AUDIT,
);
const tteUji = (scan) => ({
  tte: { terkunci: false, nomorSurat: '', tanggalSurat: '', scan },
});
await cek(
  'anggota menyimpan scan TTE sah',
  true,
  ubahBagian(
    'lpj_berkas/BM1',
    2,
    tteUji(metaUji('lpj/BM1/tte/1767225600001-scan.pdf', 'application/pdf')),
  ),
);
await cek(
  'scan TTE di folder berkas lain',
  false,
  ubahBagian('lpj_berkas/BM1', 3, tteUji(metaUji('lpj/B1/tte/1767225600001-scan.pdf'))),
);
await cek(
  'scan TTE bertipe HTML',
  false,
  ubahBagian('lpj_berkas/BM1', 3, tteUji(metaUji('lpj/BM1/tte/1767225600002-s.html', 'text/html'))),
);
await cek(
  'scan TTE lebih dari 5 MB',
  false,
  ubahBagian(
    'lpj_berkas/BM1',
    3,
    tteUji(metaUji('lpj/BM1/tte/1767225600003-scan.pdf', 'application/pdf', 6 * 1024 * 1024)),
  ),
);
{
  const tanpaWaktu = metaUji('lpj/BM1/tte/1767225600004-scan.pdf');
  delete tanpaWaktu.diunggahPada;
  await cek(
    'scan TTE tanpa waktu unggah',
    false,
    ubahBagian('lpj_berkas/BM1', 3, tteUji(tanpaWaktu)),
  );
}
await cek(
  'scan TTE berisi url',
  false,
  ubahBagian(
    'lpj_berkas/BM1',
    3,
    tteUji({ ...metaUji('lpj/BM1/tte/1767225600005-scan.pdf'), url: 'https://contoh.test/x' }),
  ),
);
await cek('scan TTE dikosongkan (null)', true, ubahBagian('lpj_berkas/BM1', 3, tteUji(null)));

const laporanUji = (foto) => ({ laporan: { terkunci: false, foto } });
const fotoLap = (n, tipe, ukuran) =>
  metaUji(`lpj/BM2/laporan/${1767225600000 + n}-foto.jpg`, tipe, ukuran);
const f1 = fotoLap(1);
const f2 = fotoLap(2, 'image/png');
await cek(
  'anggota menambah foto laporan sah',
  true,
  ubahBagian('lpj_berkas/BM2', 2, laporanUji([f1])),
);
await cek(
  'anggota menambah foto laporan kedua (PNG)',
  true,
  ubahBagian('lpj_berkas/BM2', 3, laporanUji([f1, f2])),
);
await cek(
  'menambah dua foto laporan dalam satu simpan',
  false,
  ubahBagian('lpj_berkas/BM2', 4, laporanUji([f1, f2, fotoLap(7), fotoLap(8)])),
);
await cek(
  'foto laporan lebih dari 300 KB',
  false,
  ubahBagian('lpj_berkas/BM2', 4, laporanUji([f1, f2, fotoLap(3, 'image/jpeg', 301 * 1024)])),
);
await cek(
  'foto laporan berupa PDF',
  false,
  ubahBagian('lpj_berkas/BM2', 4, laporanUji([f1, f2, fotoLap(4, 'application/pdf')])),
);
await cek(
  'foto laporan dari folder lampiran',
  false,
  ubahBagian(
    'lpj_berkas/BM2',
    4,
    laporanUji([f1, f2, metaUji('lpj/BM2/lampiran/foto/1767225600005-foto.jpg')]),
  ),
);
await cek(
  'isi daftar foto laporan bukan Meta',
  false,
  ubahBagian('lpj_berkas/BM2', 4, laporanUji([f1, f2, 'lpj/BM2/laporan/1767225600006-foto.jpg'])),
);
await cek(
  'foto laporan lebih dari 10',
  false,
  ubahBagian(
    'lpj_berkas/BM2',
    4,
    laporanUji([f1, f2, ...Array.from({ length: 9 }, (_, i) => fotoLap(10 + i))]),
  ),
);
await cek('anggota melepas foto laporan', true, ubahBagian('lpj_berkas/BM2', 4, laporanUji([f1])));
await cek(
  'menyunting teks laporan tanpa mengubah foto',
  true,
  ubahBagian('lpj_berkas/BM2', 5, {
    laporan: { terkunci: false, foto: [f1], pendahuluan: 'Isi uji' },
  }),
);

// Laporan Kegiatan di atas kertas (format 2): teks bertanda, judul, kertas, penanda tangan
const lapKertas = (isi) => ({
  laporan: {
    terkunci: false,
    foto: [f1],
    format: 2,
    pendahuluan: 'Isi **uji**',
    judul: 'Laporan Uji',
    tempatTerbit: 'Singaraja',
    ukuranKertas: 'F4',
    ttd: 'keduanya',
    penanggungJawab: { pegawaiId: 'uji', nama: 'Budi Contoh', nip: '000000000000000000' },
    dasar: 'a. Dasar uji',
    waktuTempat: 'Kegiatan dilaksanakan di Kota Contoh.',
    ...isi,
  },
});
await cek('menyimpan laporan format kertas', true, ubahBagian('lpj_berkas/BM2', 6, lapKertas({})));
await cek(
  'ukuran kertas laporan selain A4/F4',
  false,
  ubahBagian('lpj_berkas/BM2', 7, lapKertas({ ukuranKertas: 'Letter' })),
);
await cek(
  'penanggung jawab laporan bukan data orang',
  false,
  ubahBagian('lpj_berkas/BM2', 7, lapKertas({ penanggungJawab: 'Budi Contoh' })),
);
await cek(
  'penanggung jawab laporan tanpa nama',
  false,
  ubahBagian('lpj_berkas/BM2', 7, lapKertas({ penanggungJawab: { pegawaiId: 'uji', nama: '' } })),
);
await cek(
  'penanda tangan laporan tidak dikenal',
  false,
  ubahBagian('lpj_berkas/BM2', 7, lapKertas({ ttd: 'kepala' })),
);
await cek(
  'judul laporan lebih dari 300 karakter',
  false,
  ubahBagian('lpj_berkas/BM2', 7, lapKertas({ judul: 'x'.repeat(301) })),
);
await cek(
  'dasar laporan lebih dari 5.000 karakter',
  false,
  ubahBagian('lpj_berkas/BM2', 7, lapKertas({ dasar: 'x'.repeat(5001) })),
);
await cek(
  'format laporan tidak dikenal',
  false,
  ubahBagian('lpj_berkas/BM2', 7, lapKertas({ format: 3 })),
);

const lampiranUji = (foto, nota) => ({ lampiran: { terkunci: false, foto, nota } });
const metaLampiran = (jenis, n, ukuran) =>
  metaUji(`lpj/BM3/lampiran/${jenis}/${1767225600000 + n}-bukti.jpg`, 'image/jpeg', ukuran);
await cek(
  'anggota menyimpan foto & nota lampiran sah',
  true,
  ubahBagian(
    'lpj_berkas/BM3',
    2,
    lampiranUji([metaLampiran('foto', 1)], [metaLampiran('nota', 2, 900 * 1024)]),
  ),
);
await cek(
  'nota lampiran dari folder foto',
  false,
  ubahBagian('lpj_berkas/BM3', 3, lampiranUji([], [metaLampiran('foto', 3)])),
);
await cek(
  'foto lampiran lebih dari 1 MB',
  false,
  ubahBagian('lpj_berkas/BM3', 3, lampiranUji([metaLampiran('foto', 4, 1025 * 1024)], [])),
);

// ── Kelengkapan pegawai: unit kerja, kontak pribadi, field kepegawaian, master ──
const unitUji = (kode, jenis, indukId, lain = {}) => ({
  kode,
  nama: `Unit Contoh ${kode}`,
  singkatan: kode,
  jenis,
  indukId,
  urutan: 10,
  aktif: true,
  ...lain,
});
const buatUnit = (t, id, data, uid = 'uKEP') =>
  buat(t, `pegawai_unit/${id}`, { ...data, ...audit(uid) }, AUDIT);
await cek(
  'Kepegawaian membuat unit kantor',
  true,
  buatUnit(U.kep, 'UK0', unitUji('KANIM', 'kantor', '')),
);
await cek(
  'Kepegawaian membuat seksi di bawah kantor',
  true,
  buatUnit(U.kep, 'UK1', unitUji('SEKSI-A', 'seksi', 'UK0')),
);
await cek(
  'Kepegawaian membuat subseksi di bawah seksi',
  true,
  buatUnit(U.kep, 'UK2', unitUji('SUB-A', 'subseksi', 'UK1')),
);
await cek(
  'subseksi langsung di bawah kantor',
  false,
  buatUnit(U.kep, 'UK9', unitUji('SUB-X', 'subseksi', 'UK0')),
);
await cek(
  'kantor yang punya induk',
  false,
  buatUnit(U.kep, 'UK9', unitUji('KANIM-2', 'kantor', 'UK0')),
);
await cek(
  'unit dengan induk yang tidak ada',
  false,
  buatUnit(U.kep, 'UK9', unitUji('SEKSI-X', 'seksi', 'UKTIDAKADA')),
);
await cek(
  'kode unit huruf kecil',
  false,
  buatUnit(U.kep, 'UK9', unitUji('seksi-b', 'seksi', 'UK0')),
);
await cek(
  'label pendek unit kosong',
  false,
  buatUnit(U.kep, 'UK9', unitUji('SEKSI-B', 'seksi', 'UK0', { singkatan: '' })),
);
await cek(
  'pegawai biasa membuat unit',
  false,
  buatUnit(U.pg, 'UK9', unitUji('SEKSI-B', 'seksi', 'UK0'), 'uPG'),
);
await cek(
  'Keuangan membuat unit',
  false,
  buatUnit(U.keu, 'UK9', unitUji('SEKSI-B', 'seksi', 'UK0'), 'uKEU'),
);
await buatUnit(U.owner, 'UK3', unitUji('SEKSI-C', 'seksi', 'UK0'));
await cek(
  'Kepegawaian memindah subseksi ke seksi lain & mengganti nama',
  true,
  ubah(
    U.kep,
    'pegawai_unit/UK2',
    { indukId: 'UK3', nama: 'Subseksi Contoh Baru', diubahOleh: 'uKEP' },
    ['diubahPada'],
  ),
);
await cek(
  'memindah subseksi ke bawah subseksi lain',
  false,
  ubah(U.kep, 'pegawai_unit/UK2', { indukId: 'UK2', diubahOleh: 'uKEP' }, ['diubahPada']),
);
await cek(
  'mengubah jenis unit',
  false,
  ubah(U.kep, 'pegawai_unit/UK1', { jenis: 'subbagian', diubahOleh: 'uKEP' }, ['diubahPada']),
);
await cek(
  'Kepegawaian menonaktifkan unit',
  true,
  ubah(U.kep, 'pegawai_unit/UK3', { aktif: false, diubahOleh: 'uKEP' }, ['diubahPada']),
);
await cek('menghapus unit', false, hapusDok(U.kep, 'pegawai_unit/UK1'));
await cek(
  'pegawai membaca daftar unit (limit 200)',
  true,
  daftar(U.pg, 'pegawai_unit', { limit: 200 }),
);
await cek('daftar unit tanpa limit', false, daftar(U.pg, 'pegawai_unit'));

const kontakUji = {
  alamat: 'Jl. Contoh No. 1',
  emailPribadi: 'budi@contoh.test',
  noWa: '6281200000000',
};
const buatKontak = (t, id, data, uid) =>
  buat(t, `pegawai_kontak/${id}`, { ...data, ...audit(uid) }, AUDIT);
await cek('pemilik membuat kontak pribadinya', true, buatKontak(U.pg, 'pPG', kontakUji, 'uPG'));
await cek(
  'pemilik memperbarui kontaknya',
  true,
  ubah(U.pg, 'pegawai_kontak/pPG', { noWa: '6281299999999', diubahOleh: 'uPG' }, ['diubahPada']),
);
await cek('pemilik membaca kontaknya', true, ambil(U.pg, 'pegawai_kontak/pPG'));
await cek('pegawai lain membaca kontak', false, ambil(U.pg2, 'pegawai_kontak/pPG'));
await cek(
  'pegawai lain mengubah kontak orang lain',
  false,
  ubah(U.pg2, 'pegawai_kontak/pPG', { alamat: 'Palsu', diubahOleh: 'uPG2' }, ['diubahPada']),
);
await cek('pegawai membuat kontak orang lain', false, buatKontak(U.pg, 'pPG2', kontakUji, 'uPG'));
await cek(
  'Kepegawaian membuat kontak pegawai lain',
  true,
  buatKontak(U.kep, 'pPG2', kontakUji, 'uKEP'),
);
await cek(
  'Kepegawaian membaca daftar kontak (limit 500)',
  true,
  daftar(U.kep, 'pegawai_kontak', { limit: 500 }),
);
await cek('pegawai membaca daftar kontak', false, daftar(U.pg, 'pegawai_kontak', { limit: 50 }));
await cek(
  'e-mail pribadi huruf besar / tidak baku',
  false,
  buatKontak(U.kep, 'pK1', { ...kontakUji, emailPribadi: 'Budi@Contoh.test' }, 'uKEP'),
);
await cek(
  'nomor WA tidak berawalan 62',
  false,
  buatKontak(U.kep, 'pK1', { ...kontakUji, noWa: '081200000000' }, 'uKEP'),
);
await cek(
  'alamat lebih dari 300 karakter',
  false,
  buatKontak(U.kep, 'pK1', { ...kontakUji, alamat: 'x'.repeat(301) }, 'uKEP'),
);
await cek('menghapus kontak', false, hapusDok(U.kep, 'pegawai_kontak/pPG'));

const pegawaiP3 = {
  ...pegawaiDasar,
  statusKepegawaian: 'pppk',
  golongan: 'IX',
  unitId: 'UK2',
  seksi: 'SEKSI-C',
  ...audit('uKEP'),
};
await cek(
  'Kepegawaian membuat pegawai PPPK lengkap',
  true,
  buat(U.kep, 'pegawai/pP3a', pegawaiP3, AUDIT),
);
await cek(
  'golongan tidak sah',
  false,
  buat(U.kep, 'pegawai/pP3b', { ...pegawaiP3, golongan: 'III/z' }, AUDIT),
);
await cek(
  'status kepegawaian tidak dikenal',
  false,
  buat(U.kep, 'pegawai/pP3b', { ...pegawaiP3, statusKepegawaian: 'honorer' }, AUDIT),
);
await cek(
  'label seksi lebih dari 60 karakter',
  false,
  buat(U.kep, 'pegawai/pP3b', { ...pegawaiP3, seksi: 's'.repeat(61) }, AUDIT),
);
await cek(
  'unitId tidak sah',
  false,
  buat(U.kep, 'pegawai/pP3b', { ...pegawaiP3, unitId: 'unit/salah' }, AUDIT),
);
// Dokumen bentuk sebelum field baru: tetap bisa diperbarui sebagian (mis. label seksi saja)
await buat(
  U.owner,
  'pegawai/pLamaSeksi',
  {
    nama: 'Dewi Contoh',
    nip: '',
    pangkatId: '',
    pangkatNama: '',
    jabatanId: '',
    jabatanNama: '',
    seksi: 'Lalintalkim',
    tanggalLahir: '',
    fotoPaths: [],
    ...audit('uKEP'),
  },
  AUDIT,
);
await cek(
  'Kepegawaian memperbarui label seksi pada dokumen bentuk lama',
  true,
  ubah(U.kep, 'pegawai/pLamaSeksi', { seksi: 'Lantaskim', diubahOleh: 'uKEP' }, ['diubahPada']),
);

const masterUji = (lain) => ({ urutan: 1, aktif: true, ...lain, ...audit('uKEP') });
await cek(
  'Kepegawaian membuat pangkat PNS III/c',
  true,
  buat(
    U.kep,
    'pegawai_pangkat/PK1',
    masterUji({ nama: 'Penata', golongan: 'III/c', jenis: 'pns' }),
    AUDIT,
  ),
);
await cek(
  'pangkat PPPK bergolongan PNS',
  false,
  buat(
    U.kep,
    'pegawai_pangkat/PK2',
    masterUji({ nama: 'PPPK X', golongan: 'III/c', jenis: 'pppk' }),
    AUDIT,
  ),
);
await cek(
  'Kepegawaian membuat jabatan struktural eselon IV.b',
  true,
  buat(
    U.kep,
    'pegawai_jabatan/JB1',
    masterUji({ nama: 'Kepala Subseksi Contoh', jenis: 'struktural', eselon: 'IV.b' }),
    AUDIT,
  ),
);
await cek(
  'jabatan fungsional dengan eselon',
  false,
  buat(
    U.kep,
    'pegawai_jabatan/JB2',
    masterUji({ nama: 'Analis Contoh', jenis: 'fungsional', eselon: 'IV.b' }),
    AUDIT,
  ),
);
await cek(
  'pegawai biasa membuat jabatan',
  false,
  buat(
    U.pg,
    'pegawai_jabatan/JB3',
    { ...masterUji({ nama: 'X', jenis: 'pelaksana', eselon: '' }), ...audit('uPG') },
    AUDIT,
  ),
);

// ── Kegiatan & kehadiran ──────────────────────────────────────────────────
const kegiatanUji = (lain = {}) => ({
  nama: 'Apel Contoh',
  jenis: 'apel',
  tanggal: `${TAHUN}-03-02`,
  jam: '07:30',
  tempat: 'Lapangan Contoh',
  keterangan: '',
  kehadiran: null,
  kehadiranPada: null,
  kehadiranOleh: null,
  aktif: true,
  alasanBatal: '',
  ...lain,
});
const buatKegiatan = (t, id, lain, uid = 'uKEP', waktu = AUDIT) =>
  buat(t, `pegawai_kegiatan/${id}`, { ...kegiatanUji(lain), ...audit(uid) }, waktu);
const hadirUji = {
  pPG: { status: 'hadir', keterangan: '' },
  pPG2: { status: 'sakit', keterangan: 'Surat dokter' },
};
await cek('Kepegawaian membuat kegiatan', true, buatKegiatan(U.kep, 'KG1'));
await cek('pegawai biasa membuat kegiatan', false, buatKegiatan(U.pg, 'KG2', {}, 'uPG'));
await cek('Keuangan membuat kegiatan', false, buatKegiatan(U.keu, 'KG2', {}, 'uKEU'));
await cek(
  'kegiatan baru langsung berisi kehadiran',
  false,
  buatKegiatan(U.kep, 'KG2', { kehadiran: hadirUji, kehadiranOleh: 'uKEP' }, 'uKEP', [
    ...AUDIT,
    'kehadiranPada',
  ]),
);
await cek('jenis kegiatan tidak dikenal', false, buatKegiatan(U.kep, 'KG2', { jenis: 'pesta' }));
await cek('jam kegiatan tidak sah', false, buatKegiatan(U.kep, 'KG2', { jam: '25:00' }));
await cek('kegiatan tanpa tempat', false, buatKegiatan(U.kep, 'KG2', { tempat: '' }));
await cek(
  'Kepegawaian menyimpan kehadiran',
  true,
  ubah(
    U.kep,
    'pegawai_kegiatan/KG1',
    { kehadiran: hadirUji, kehadiranOleh: 'uKEP', diubahOleh: 'uKEP' },
    ['kehadiranPada', 'diubahPada'],
  ),
);
await cek(
  'menyimpan kehadiran tanpa waktu simpan dari server',
  false,
  ubah(
    U.kep,
    'pegawai_kegiatan/KG1',
    { kehadiran: hadirUji, kehadiranOleh: 'uKEP', kehadiranPada: new Date(), diubahOleh: 'uKEP' },
    ['diubahPada'],
  ),
);
await cek(
  'menyimpan kehadiran atas nama orang lain',
  false,
  ubah(
    U.kep,
    'pegawai_kegiatan/KG1',
    { kehadiran: hadirUji, kehadiranOleh: 'uLAIN', diubahOleh: 'uKEP' },
    ['kehadiranPada', 'diubahPada'],
  ),
);
await cek(
  'mengosongkan kehadiran yang sudah disimpan',
  false,
  ubah(
    U.kep,
    'pegawai_kegiatan/KG1',
    { kehadiran: null, kehadiranPada: null, kehadiranOleh: null, diubahOleh: 'uKEP' },
    ['diubahPada'],
  ),
);
await cek(
  'Kepegawaian mengubah tempat kegiatan',
  true,
  ubah(U.kep, 'pegawai_kegiatan/KG1', { tempat: 'Aula Contoh', diubahOleh: 'uKEP' }, [
    'diubahPada',
  ]),
);
await cek(
  'membatalkan kegiatan tanpa alasan',
  false,
  ubah(U.kep, 'pegawai_kegiatan/KG1', { aktif: false, alasanBatal: '', diubahOleh: 'uKEP' }, [
    'diubahPada',
  ]),
);
await cek(
  'Kepegawaian membatalkan kegiatan dengan alasan',
  true,
  ubah(
    U.kep,
    'pegawai_kegiatan/KG1',
    { aktif: false, alasanBatal: 'Hujan deras (uji)', diubahOleh: 'uKEP' },
    ['diubahPada'],
  ),
);
await cek(
  'mengubah kegiatan yang sudah batal',
  false,
  ubah(U.kep, 'pegawai_kegiatan/KG1', { tempat: 'Lapangan Lain', diubahOleh: 'uKEP' }, [
    'diubahPada',
  ]),
);
await cek('menghapus kegiatan', false, hapusDok(U.kep, 'pegawai_kegiatan/KG1'));
await cek(
  'Kepegawaian membaca daftar kegiatan (limit 200)',
  true,
  daftar(U.kep, 'pegawai_kegiatan', { limit: 200 }),
);
await cek('daftar kegiatan tanpa limit', false, daftar(U.kep, 'pegawai_kegiatan'));
await cek(
  'pegawai biasa membaca daftar kegiatan',
  false,
  daftar(U.pg, 'pegawai_kegiatan', { limit: 10 }),
);
await cek('pegawai biasa membaca kegiatan', false, ambil(U.pg, 'pegawai_kegiatan/KG1'));
await cek(
  'Kepegawaian membaca rekap kehadiran (limit 10)',
  true,
  daftar(U.kep, 'pegawai_rekap_hadir', { limit: 10, filter: ['tahun', 'EQUAL', TAHUN] }),
);
await cek(
  'pegawai biasa membaca rekap kehadiran',
  false,
  daftar(U.pg, 'pegawai_rekap_hadir', { limit: 10 }),
);
await cek(
  'Kepegawaian menulis rekap kehadiran (hanya Function)',
  false,
  buat(U.kep, `pegawai_rekap_hadir/${TAHUN}-1`, { tahun: TAHUN, semester: 1 }),
);

// ── Rekap absensi mesin ───────────────────────────────────────────────────
const absensiUji = (lain = {}) => ({
  nama: 'Absensi Contoh',
  keterangan: '',
  jumlahImpor: 0,
  dari: '',
  sampai: '',
  aktif: true,
  alasanBatal: '',
  ...lain,
});
const buatAbsensi = (t, id, lain, uid = 'uKEP') =>
  buat(t, `pegawai_absensi/${id}`, { ...absensiUji(lain), ...audit(uid) }, AUDIT);
const pindaianUji = () => ({
  nama: 'BUDI CONTOH',
  waktu: `${TAHUN}1001073726 ${TAHUN}1001160512 ${TAHUN}1002074501`,
});
const imporUji = (lain = {}) => ({
  namaBerkas: 'absensi-contoh.csv',
  jumlahBaris: 3,
  jumlahPindaian: 3,
  dari: `${TAHUN}-10-01`,
  sampai: `${TAHUN}-10-02`,
  pindaian: { 2: pindaianUji() },
  aktif: true,
  alasanBatal: '',
  ...lain,
});
const buatImpor = (t, rekap, id, lain, uid = 'uKEP') =>
  buat(t, `pegawai_absensi/${rekap}/impor/${id}`, { ...imporUji(lain), ...audit(uid) }, AUDIT);
const ubahAbsensi = (path, data) =>
  ubah(U.kep, path, { ...data, diubahOleh: 'uKEP' }, ['diubahPada']);

await cek('Kepegawaian membuat rekapan absensi', true, buatAbsensi(U.kep, 'AB1'));
await cek('pegawai biasa membuat rekapan absensi', false, buatAbsensi(U.pg, 'AB2', {}, 'uPG'));
await cek(
  'rekapan absensi baru langsung berisi ringkasan impor',
  false,
  buatAbsensi(U.kep, 'AB2', { jumlahImpor: 1, dari: `${TAHUN}-10-01`, sampai: `${TAHUN}-10-31` }),
);
await cek('rekapan absensi tanpa nama', false, buatAbsensi(U.kep, 'AB2', { nama: '' }));
await cek('Kepegawaian mengimpor CSV ke rekapan', true, buatImpor(U.kep, 'AB1', 'IM1'));
await cek('Keuangan mengimpor CSV absensi', false, buatImpor(U.keu, 'AB1', 'IM2', {}, 'uKEU'));
await cek('impor absensi tanpa pindaian', false, buatImpor(U.kep, 'AB1', 'IM2', { pindaian: {} }));
await cek(
  'impor absensi lebih dari 300 No.',
  false,
  buatImpor(U.kep, 'AB1', 'IM2', {
    pindaian: Object.fromEntries(Array.from({ length: 301 }, (_, i) => [i + 1, pindaianUji()])),
  }),
);
await cek(
  'impor absensi dengan rentang tanggal terbalik',
  false,
  buatImpor(U.kep, 'AB1', 'IM2', { dari: `${TAHUN}-10-05`, sampai: `${TAHUN}-10-01` }),
);
await cek(
  'impor absensi dengan pindaian unik melebihi jumlah baris',
  false,
  buatImpor(U.kep, 'AB1', 'IM2', { jumlahBaris: 2, jumlahPindaian: 3 }),
);
await cek('impor absensi ke rekapan yang tidak ada', false, buatImpor(U.kep, 'ABX', 'IM2'));
await cek(
  'Kepegawaian memperbarui ringkasan rekapan',
  true,
  ubahAbsensi('pegawai_absensi/AB1', {
    jumlahImpor: 1,
    dari: `${TAHUN}-10-01`,
    sampai: `${TAHUN}-10-02`,
  }),
);
await cek(
  'ringkasan rekapan lebih dari 100 impor',
  false,
  ubahAbsensi('pegawai_absensi/AB1', { jumlahImpor: 101 }),
);
await cek(
  'mengubah isi impor absensi',
  false,
  ubahAbsensi('pegawai_absensi/AB1/impor/IM1', { jumlahBaris: 5 }),
);
await cek(
  'membatalkan impor tanpa alasan',
  false,
  ubahAbsensi('pegawai_absensi/AB1/impor/IM1', { aktif: false, alasanBatal: '' }),
);
await cek(
  'Kepegawaian membatalkan impor dengan alasan',
  true,
  ubahAbsensi('pegawai_absensi/AB1/impor/IM1', { aktif: false, alasanBatal: 'Salah berkas (uji)' }),
);
await cek(
  'mengaktifkan lagi impor yang sudah batal',
  false,
  ubahAbsensi('pegawai_absensi/AB1/impor/IM1', { aktif: true, alasanBatal: '' }),
);
await cek('menghapus impor absensi', false, hapusDok(U.kep, 'pegawai_absensi/AB1/impor/IM1'));
await cek(
  'Kepegawaian membaca daftar impor absensi (limit 100)',
  true,
  daftar(U.kep, 'impor', { limit: 100, induk: 'pegawai_absensi/AB1' }),
);
await cek(
  'daftar impor absensi tanpa limit',
  false,
  daftar(U.kep, 'impor', { induk: 'pegawai_absensi/AB1' }),
);
await cek(
  'pegawai biasa membaca impor absensi',
  false,
  ambil(U.pg, 'pegawai_absensi/AB1/impor/IM1'),
);
await cek(
  'Kepegawaian membaca daftar rekapan absensi (limit 200)',
  true,
  daftar(U.kep, 'pegawai_absensi', { limit: 200 }),
);
await cek('daftar rekapan absensi tanpa limit', false, daftar(U.kep, 'pegawai_absensi'));
await cek(
  'pegawai biasa membaca daftar rekapan absensi',
  false,
  daftar(U.pg, 'pegawai_absensi', { limit: 10 }),
);
await cek(
  'Kepegawaian membatalkan rekapan dengan alasan',
  true,
  ubahAbsensi('pegawai_absensi/AB1', { aktif: false, alasanBatal: 'Rekapan dobel (uji)' }),
);
await cek('mengimpor ke rekapan yang sudah batal', false, buatImpor(U.kep, 'AB1', 'IM3'));
await cek(
  'mengubah rekapan yang sudah batal',
  false,
  ubahAbsensi('pegawai_absensi/AB1', { nama: 'Absensi Lain' }),
);
await cek('menghapus rekapan absensi', false, hapusDok(U.kep, 'pegawai_absensi/AB1'));

const buatNoAbsen = (t, id, data, uid = 'uKEP') =>
  buat(
    t,
    `pegawai_no_absen/${id}`,
    { no: Number(id), pegawaiId: 'pPG', namaMesin: 'BUDI CONTOH', ...data, ...audit(uid) },
    AUDIT,
  );
await cek('Kepegawaian memetakan No. absen', true, buatNoAbsen(U.kep, '2'));
await cek(
  'Kepegawaian mencatat No. absen yang belum dipetakan',
  true,
  buatNoAbsen(U.kep, '3', { pegawaiId: '' }),
);
await cek('No. absen berbeda dengan ID dokumen', false, buatNoAbsen(U.kep, '4', { no: 5 }));
await cek('ID No. absen bukan angka', false, buatNoAbsen(U.kep, 'A1', { no: 1 }));
await cek('ID No. absen berawalan nol', false, buatNoAbsen(U.kep, '06', { no: 6 }));
await cek('No. absen disimpan sebagai teks', false, buatNoAbsen(U.kep, '6', { no: '6' }));
await cek('pegawai biasa memetakan No. absen', false, buatNoAbsen(U.pg, '7', {}, 'uPG'));
await cek(
  'Kepegawaian mengganti pegawai No. absen',
  true,
  ubahAbsensi('pegawai_no_absen/3', { pegawaiId: 'pPG2', namaMesin: 'SITI CONTOH' }),
);
await cek('mengganti angka No. absen', false, ubahAbsensi('pegawai_no_absen/3', { no: 9 }));
await cek('menghapus No. absen', false, hapusDok(U.kep, 'pegawai_no_absen/2'));
await cek(
  'Kepegawaian membaca daftar No. absen (limit 500)',
  true,
  daftar(U.kep, 'pegawai_no_absen', { limit: 500 }),
);
await cek('pegawai biasa membaca No. absen', false, ambil(U.pg, 'pegawai_no_absen/2'));
// Batch impor seperti klien: impor + ringkasan rekapan + banyak No. baru sekaligus (rules impor
// memakai satu get(); rules No. tanpa get() supaya tidak melewati batas 20 panggilan per batch)
await buatAbsensi(U.kep, 'AB3');
await cek(
  'Kepegawaian mengimpor CSV + ringkasan + 40 No. baru dalam satu batch',
  true,
  commit(U.kep, [
    tulisanBuat('pegawai_absensi/AB3/impor/IM1', { ...imporUji(), ...audit('uKEP') }, AUDIT),
    tulisanUbah(
      'pegawai_absensi/AB3',
      { jumlahImpor: 1, dari: `${TAHUN}-10-01`, sampai: `${TAHUN}-10-02`, diubahOleh: 'uKEP' },
      ['diubahPada'],
    ),
    ...Array.from({ length: 40 }, (_, i) =>
      tulisanBuat(
        `pegawai_no_absen/${100 + i}`,
        { no: 100 + i, pegawaiId: '', namaMesin: `PEGAWAI CONTOH ${i}`, ...audit('uKEP') },
        AUDIT,
      ),
    ),
  ]),
);

// Koreksi jam (rekapan AB3 masih aktif; AB1 sudah batal)
const koreksiUji = (lain = {}) => ({
  baris: 'pPG',
  tanggal: `${TAHUN}-10-01`,
  masuk: '07:30',
  pulang: '16:00',
  alasan: 'Lupa absen pulang (uji)',
  aktif: true,
  ...lain,
});
const buatKoreksi = (t, rekap, id, lain, uid = 'uKEP') =>
  buat(t, `pegawai_absensi/${rekap}/koreksi/${id}`, { ...koreksiUji(lain), ...audit(uid) }, AUDIT);
const idKoreksi = `pPG_${TAHUN}-10-01`;
const tgl2 = { tanggal: `${TAHUN}-10-02` };
const idKoreksi2 = `pPG_${TAHUN}-10-02`;
await cek('Kepegawaian menyesuaikan jam absensi', true, buatKoreksi(U.kep, 'AB3', idKoreksi));
await cek(
  'pegawai biasa menyesuaikan jam absensi',
  false,
  buatKoreksi(U.pg, 'AB3', idKoreksi2, tgl2, 'uPG'),
);
await cek(
  'ID koreksi jam tidak sesuai baris & tanggal',
  false,
  buatKoreksi(U.kep, 'AB3', `pPG_${TAHUN}-10-03`),
);
await cek(
  'koreksi jam pulang sebelum jam masuk',
  false,
  buatKoreksi(U.kep, 'AB3', idKoreksi2, { ...tgl2, masuk: '16:00', pulang: '07:30' }),
);
await cek(
  'koreksi jam tidak sah',
  false,
  buatKoreksi(U.kep, 'AB3', idKoreksi2, { ...tgl2, masuk: '7:30' }),
);
await cek(
  'koreksi jam tanpa alasan',
  false,
  buatKoreksi(U.kep, 'AB3', idKoreksi2, { ...tgl2, alasan: '' }),
);
await cek(
  'Kepegawaian mengosongkan kedua jam No. yang belum dipetakan',
  true,
  buatKoreksi(U.kep, 'AB3', `no-9_${TAHUN}-10-02`, {
    ...tgl2,
    baris: 'no-9',
    masuk: '',
    pulang: '',
  }),
);
await cek('koreksi jam di rekapan yang sudah batal', false, buatKoreksi(U.kep, 'AB1', idKoreksi));
await cek(
  'Kepegawaian mengubah koreksi jam',
  true,
  ubahAbsensi(`pegawai_absensi/AB3/koreksi/${idKoreksi}`, { pulang: '16:30' }),
);
await cek(
  'memindahkan koreksi jam ke tanggal lain',
  false,
  ubahAbsensi(`pegawai_absensi/AB3/koreksi/${idKoreksi}`, { tanggal: `${TAHUN}-10-05` }),
);
await cek(
  'Kepegawaian mengembalikan sel ke jam mesin',
  true,
  ubahAbsensi(`pegawai_absensi/AB3/koreksi/${idKoreksi}`, { aktif: false }),
);
await cek(
  'menghapus koreksi jam',
  false,
  hapusDok(U.kep, `pegawai_absensi/AB3/koreksi/${idKoreksi}`),
);
await cek(
  'Kepegawaian membaca koreksi jam (limit 2000)',
  true,
  daftar(U.kep, 'koreksi', { limit: 2000, induk: 'pegawai_absensi/AB3' }),
);
await cek(
  'daftar koreksi jam tanpa limit',
  false,
  daftar(U.kep, 'koreksi', { induk: 'pegawai_absensi/AB3' }),
);
await cek(
  'pegawai biasa membaca koreksi jam',
  false,
  ambil(U.pg, `pegawai_absensi/AB3/koreksi/${idKoreksi}`),
);

// ── Koperasi: koleksi yang hanya ditulis Function ─────────────────────────
for (const [koleksi, batas] of [
  ['koperasi_jurnal', 50],
  ['koperasi_rekap', 20],
  ['koperasi_rekap_anggota', 20],
  ['koperasi_kas_mutasi', 50],
  ['koperasi_saldo_awal', 5],
  ['koperasi_pengaturan', 5],
  ['koperasi_anggota', 1000],
  ['koperasi_simpanan', 200],
  ['koperasi_transaksi_umum', 50],
  ['koperasi_kantin_transaksi', 50],
  ['koperasi_kantin_pembelian', 100],
  ['koperasi_kantin_opname', 50],
]) {
  await cek(`pengurus membaca ${koleksi}`, true, daftar(U.kop, koleksi, { limit: batas }));
  await cek(`${koleksi} melebihi limit`, false, daftar(U.kop, koleksi, { limit: batas + 1 }));
  await cek(`pegawai biasa membaca ${koleksi}`, false, daftar(U.pg, koleksi, { limit: batas }));
  await cek(
    `pengurus menulis ${koleksi} langsung`,
    false,
    buat(U.kop, `${koleksi}/X1`, { jumlah: 1 }),
  );
}
await cek(
  'Super Admin membaca jurnal koperasi',
  true,
  daftar(U.sa, 'koperasi_jurnal', { limit: 50 }),
);
await cek(
  'Keuangan kantor membaca jurnal koperasi',
  false,
  daftar(U.keu, 'koperasi_jurnal', { limit: 50 }),
);

// ── Koperasi: kategori & barang Kantin ────────────────────────────────────
const katKantin = {
  nama: 'Minuman Contoh',
  urutan: 1,
  akunJualId: 'k-jual-KK1',
  akunHppId: 'k-hpp-KK1',
  aktif: true,
  ...audit('uKOP'),
};
await cek(
  'pengurus membuat kategori langsung (bukan Function)',
  false,
  buat(U.kop, 'koperasi_kantin_kategori/KK9', katKantin, AUDIT),
);
await buat(U.owner, 'koperasi_kantin_kategori/KK1', katKantin, AUDIT);
await cek(
  'pengurus mengganti nama kategori',
  true,
  ubah(U.kop, 'koperasi_kantin_kategori/KK1', { nama: 'Minuman Dingin', diubahOleh: 'uKOP' }, [
    'diubahPada',
  ]),
);
await cek(
  'pengurus menonaktifkan kategori',
  true,
  ubah(U.kop, 'koperasi_kantin_kategori/KK1', { aktif: false, diubahOleh: 'uKOP' }, ['diubahPada']),
);
await cek(
  'pengurus mengganti akun kategori',
  false,
  ubah(
    U.kop,
    'koperasi_kantin_kategori/KK1',
    { akunJualId: 's-pendapatan-lain', diubahOleh: 'uKOP' },
    ['diubahPada'],
  ),
);
await cek('pengurus menghapus kategori', false, hapusDok(U.kop, 'koperasi_kantin_kategori/KK1'));
await cek(
  'pengurus membaca kategori',
  true,
  daftar(U.kop, 'koperasi_kantin_kategori', { limit: 200 }),
);

const brgKantin = {
  kategoriId: 'KK1',
  barkode: '4006381333931',
  nama: 'Teh Contoh',
  satuan: 'botol',
  hargaJual: 5000,
  stok: 0,
  hargaPokok: 0,
  adaTransaksi: false,
  aktif: true,
  jenis: 'barang',
  kemasan: [],
  komponen: [],
  ...audit('uKOP'),
};
await buat(U.owner, 'koperasi_kantin_barang/B1', brgKantin, AUDIT);
await buat(U.owner, 'koperasi_kantin_barkode/4006381333931', {
  barangId: 'B1',
  nama: 'Teh Contoh',
});
await cek(
  'pengurus menambah barang langsung (bukan Function)',
  false,
  buat(U.kop, 'koperasi_kantin_barang/B2', { ...brgKantin, barkode: '' }, AUDIT),
);
await cek(
  'pengurus mengubah harga jual langsung',
  false,
  ubah(U.kop, 'koperasi_kantin_barang/B1', { hargaJual: 6000, diubahOleh: 'uKOP' }, ['diubahPada']),
);
await cek(
  'pengurus mengubah stok langsung',
  false,
  ubah(U.kop, 'koperasi_kantin_barang/B1', { stok: 50, diubahOleh: 'uKOP' }, ['diubahPada']),
);
await cek('pengurus menghapus barang', false, hapusDok(U.kop, 'koperasi_kantin_barang/B1'));
await cek('pengurus membaca barang', true, ambil(U.kop, 'koperasi_kantin_barang/B1'));
await cek('pegawai biasa membaca barang', false, ambil(U.pg, 'koperasi_kantin_barang/B1'));
await cek(
  'pengurus membaca daftar barang',
  true,
  daftar(U.kop, 'koperasi_kantin_barang', { limit: 1000 }),
);
await cek(
  'pengurus membaca penjaga barkode',
  true,
  ambil(U.kop, 'koperasi_kantin_barkode/4006381333931'),
);
await cek(
  'pengurus menulis penjaga barkode langsung',
  false,
  buat(U.kop, 'koperasi_kantin_barkode/96385074', { barangId: 'B1', nama: 'x' }),
);
await cek(
  'pengurus menghapus penjaga barkode',
  false,
  hapusDok(U.kop, 'koperasi_kantin_barkode/4006381333931'),
);
await cek('daftar barang tanpa limit', false, daftar(U.kop, 'koperasi_kantin_barang'));

// ── Koperasi: bagan akun ──────────────────────────────────────────────────
const akunBawaan = {
  kode: '1251',
  nama: 'Persediaan',
  kelompok: 'asetLancar',
  kas: false,
  sistem: true,
  urutan: 70,
  aktif: true,
  ...audit('uKOP'),
};
const akunTambahan = {
  ...akunBawaan,
  kode: '1502',
  nama: 'Akun Contoh',
  kelompok: 'asetTetap',
  sistem: false,
  urutan: 9000,
};
await cek(
  'pengurus membuat akun bawaan',
  true,
  buat(U.kop, 'koperasi_akun/s-persediaan', akunBawaan, AUDIT),
);
await cek(
  'akun bawaan dengan ID biasa',
  false,
  buat(U.kop, 'koperasi_akun/AK9', akunBawaan, AUDIT),
);
await cek(
  'akun tambahan dengan ID bawaan',
  false,
  buat(U.kop, 'koperasi_akun/s-coba', akunTambahan, AUDIT),
);
await cek(
  'pengurus membuat akun tambahan',
  true,
  buat(U.kop, 'koperasi_akun/AK1', akunTambahan, AUDIT),
);
await cek(
  'akun beban ditandai kas/bank',
  false,
  buat(U.kop, 'koperasi_akun/AK2', { ...akunTambahan, kelompok: 'beban', kas: true }, AUDIT),
);
await cek(
  'kode akun bukan 4 angka',
  false,
  buat(U.kop, 'koperasi_akun/AK3', { ...akunTambahan, kode: '12A4' }, AUDIT),
);
await cek(
  'kelompok akun tidak dikenal',
  false,
  buat(U.kop, 'koperasi_akun/AK4', { ...akunTambahan, kelompok: 'lainnya' }, AUDIT),
);
await cek(
  'pegawai biasa membuat akun',
  false,
  buat(U.pg, 'koperasi_akun/AK5', { ...akunTambahan, ...audit('uPG') }, AUDIT),
);
await cek(
  'pengurus mengganti nama akun bawaan',
  true,
  ubah(U.kop, 'koperasi_akun/s-persediaan', { nama: 'Persediaan Barang', diubahOleh: 'uKOP' }, [
    'diubahPada',
  ]),
);
await cek(
  'pengurus menonaktifkan akun bawaan',
  false,
  ubah(U.kop, 'koperasi_akun/s-persediaan', { aktif: false, diubahOleh: 'uKOP' }, ['diubahPada']),
);
await cek(
  'pengurus mengganti kode akun bawaan',
  false,
  ubah(U.kop, 'koperasi_akun/s-persediaan', { kode: '1252', diubahOleh: 'uKOP' }, ['diubahPada']),
);
await cek(
  'pengurus mengganti kelompok akun',
  false,
  ubah(U.kop, 'koperasi_akun/AK1', { kelompok: 'beban', diubahOleh: 'uKOP' }, ['diubahPada']),
);
await cek(
  'pengurus mengganti kode akun tambahan',
  true,
  ubah(U.kop, 'koperasi_akun/AK1', { kode: '1505', diubahOleh: 'uKOP' }, ['diubahPada']),
);
await cek(
  'pengurus menonaktifkan akun tambahan',
  true,
  ubah(U.kop, 'koperasi_akun/AK1', { aktif: false, diubahOleh: 'uKOP' }, ['diubahPada']),
);
await cek('pengurus menghapus akun', false, hapusDok(U.kop, 'koperasi_akun/AK1'));
// Halaman Bagan Akun membuat akun bawaan per batch: pastikan satu batch penuh muat dalam batas rules
const { AKUN_STANDAR } = await import('../src/modules/koperasi/data/baganAkun.js');
await cek(
  `pengurus menyiapkan ${AKUN_STANDAR.length - 1} akun bawaan sekaligus`,
  true,
  commit(
    U.kop,
    AKUN_STANDAR.filter((a) => a.id !== 's-persediaan').map(({ id, ...a }) =>
      tulisanBuat(
        `koperasi_akun/${id}`,
        { ...a, sistem: true, aktif: true, ...audit('uKOP') },
        AUDIT,
      ),
    ),
  ),
);
// Cara bayar Kantin (akun s-persediaan & s-kas dibuat di atas; s-kas bertanda kas)
const bayarContoh = { nama: 'QRIS', kasId: 's-kas', aktif: true, urutan: 1, ...audit('uKOP') };
await cek(
  'pengurus menambah cara bayar',
  true,
  buat(U.kop, 'koperasi_kantin_pembayaran/P1', bayarContoh, AUDIT),
);
await cek(
  'cara bayar ke akun bukan kas/bank',
  false,
  buat(U.kop, 'koperasi_kantin_pembayaran/P2', { ...bayarContoh, kasId: 's-persediaan' }, AUDIT),
);
await cek(
  'cara bayar ke akun yang tidak ada',
  false,
  buat(U.kop, 'koperasi_kantin_pembayaran/P3', { ...bayarContoh, kasId: 'TIDAKADA' }, AUDIT),
);
await cek(
  'cara bayar tanpa nama',
  false,
  buat(U.kop, 'koperasi_kantin_pembayaran/P4', { ...bayarContoh, nama: '' }, AUDIT),
);
await cek(
  'pegawai biasa menambah cara bayar',
  false,
  buat(U.pg, 'koperasi_kantin_pembayaran/P5', { ...bayarContoh, ...audit('uPG') }, AUDIT),
);
await cek(
  'pengurus menonaktifkan cara bayar',
  true,
  ubah(U.kop, 'koperasi_kantin_pembayaran/P1', { aktif: false, diubahOleh: 'uKOP' }, [
    'diubahPada',
  ]),
);
await cek(
  'pengurus mengganti kas tujuan ke akun bukan kas',
  false,
  ubah(U.kop, 'koperasi_kantin_pembayaran/P1', { kasId: 's-persediaan', diubahOleh: 'uKOP' }, [
    'diubahPada',
  ]),
);
await cek('pengurus menghapus cara bayar', false, hapusDok(U.kop, 'koperasi_kantin_pembayaran/P1'));
await cek(
  'pengurus membaca cara bayar',
  true,
  daftar(U.kop, 'koperasi_kantin_pembayaran', { limit: 50 }),
);
await cek(
  'cara bayar melebihi limit',
  false,
  daftar(U.kop, 'koperasi_kantin_pembayaran', { limit: 51 }),
);
await cek('pegawai biasa membaca cara bayar', false, ambil(U.pg, 'koperasi_kantin_pembayaran/P1'));
await cek('pengurus membaca bagan akun', true, daftar(U.kop, 'koperasi_akun', { limit: 300 }));
await cek('bagan akun tanpa limit', false, daftar(U.kop, 'koperasi_akun'));
await cek(
  'Keuangan kantor membaca bagan akun koperasi',
  false,
  ambil(U.keu, 'koperasi_akun/s-persediaan'),
);

// ── Log Developer: jejak sistem tertutup total untuk browser ──────────────
for (const k of [
  'sistem_log',
  'sistem_galat',
  'sistem_anomali',
  'sistem_aktivitas',
  'sistem_sesi',
  'sistem_metrik',
  'sistem_segel',
]) {
  await buat(U.owner, `${k}/X1`, { isi: 'uji' });
  await cek(`Super Admin membaca ${k} langsung`, false, ambil(U.sa, `${k}/X1`));
  await cek(`Super Admin mendaftar ${k} langsung`, false, daftar(U.sa, k, { limit: 10 }));
  await cek(`Keuangan membaca ${k}`, false, ambil(U.keu, `${k}/X1`));
  await cek(`Super Admin menulis ${k}`, false, buat(U.sa, `${k}/X2`, { isi: 'palsu' }));
  await cek(`Super Admin mengubah ${k}`, false, ubah(U.sa, `${k}/X1`, { isi: 'diubah' }));
  await cek(`Super Admin menghapus ${k}`, false, hapusDok(U.sa, `${k}/X1`));
}
await buat(U.owner, 'sistem_pengaturan/logdev', { ambang: { hariMundur: 7 } });
await cek('pegawai membaca ambang Log Developer', false, ambil(U.pg, 'sistem_pengaturan/logdev'));
await cek('Super Admin membaca ambang langsung', false, ambil(U.sa, 'sistem_pengaturan/logdev'));
await cek(
  'Super Admin mengubah ambang langsung',
  false,
  tulisUlang(U.sa, 'sistem_pengaturan/logdev', { ambang: { hariMundur: 99 } }),
);

// ── LPJ satu subbagian/seksi: rekan hanya melihat ─────────────────────────
await cek('rekan satu bagian membaca ringkas berkas', true, ambil(U.rekan, 'lpj_ringkas/BB'));
await cek(
  'rekan satu bagian mendaftar ringkas bagiannya',
  true,
  daftar(U.rekan, 'lpj_ringkas', { limit: 50, filter: ['bagianIds', 'ARRAY_CONTAINS', 'unitA'] }),
);
await cek(
  'mendaftar ringkas bagian lain',
  false,
  daftar(U.lainBagian, 'lpj_ringkas', {
    limit: 50,
    filter: ['bagianIds', 'ARRAY_CONTAINS', 'unitA'],
  }),
);
await cek('rekan satu bagian membaca berkas lengkap', true, ambil(U.rekan, 'lpj_berkas/BB'));
await cek('pegawai bagian lain membaca berkas', false, ambil(U.lainBagian, 'lpj_berkas/BB'));
await cek(
  'pegawai tanpa bagian (tingkat kantor) membaca berkas',
  false,
  ambil(U.pg2, 'lpj_berkas/BB'),
);
await cek(
  'rekan satu bagian mengedit berkas',
  false,
  ubah(U.rekan, 'lpj_berkas/BB', { uraian: 'diubah rekan', versi: 2, diubahOleh: 'uREKAN' }, [
    'diubahPada',
  ]),
);
await cek(
  'anggota menulis bagianIds sendiri (khusus Function)',
  false,
  ubah(U.pg, 'lpj_berkas/BB', { bagianIds: ['unitB'], versi: 2, diubahOleh: 'uPG' }, [
    'diubahPada',
  ]),
);
await cek(
  'anggota tetap bisa mengedit berkas',
  true,
  ubah(U.pg, 'lpj_berkas/BB', { uraian: 'Perjalanan dinas diubah', versi: 2, diubahOleh: 'uPG' }, [
    'diubahPada',
  ]),
);
await cek(
  'owner menaruh foto laporan berkas BB',
  true,
  unggah(U.owner, 'lpj/BB/laporan/1767225600009-foto.jpg', 'image/jpeg'),
);
await cek(
  'rekan satu bagian membuka foto berkas',
  true,
  unduh(U.rekan, 'lpj/BB/laporan/1767225600009-foto.jpg'),
);
await cek(
  'pegawai bagian lain membuka foto berkas',
  false,
  unduh(U.lainBagian, 'lpj/BB/laporan/1767225600009-foto.jpg'),
);
await cek(
  'rekan satu bagian mengunggah ke berkas',
  false,
  unggah(U.rekan, 'lpj/BB/laporan/1767225600010-foto.jpg', 'image/jpeg'),
);

console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
