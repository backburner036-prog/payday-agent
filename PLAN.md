# ETHGlobal Agentic Markets — PLAN
Owner: koordinator ETHGlobal, chat "Duit Cepat — Jalur Baru" (spawn 27 Nov 11:12 WIB)
Perintah IDR: 27 Nov 11:06 WIB "Gas ETHGlobal, bangun sekarang" + 27 Nov 11:11 WIB "KERJAIN SEMUANYA, JANGAN TUMPANG TINDIH SALING KORDINASI SEMUA BOT"
Koordinasi: `~/workspace/cari-cuan/koordinasi-3-7-des-20261127.md` — ETHGlobal = build BARU, track **Uniswap saja**, adaptasi LOGIKA payday-splitter saja, repo BARU. Jangan Hedera, jangan ENS, jangan submit repo payday-splitter mentah, jangan sentuh lane Kiroween / Base Stocks / Reddit / Gensyn / Reactive Omni.

## 1. Verifikasi live (27 Nov 2026, ~11:15–11:30 WIB)

Catatan kejujuran: `browser.open` ke https://ethglobal.com/events/agentic-markets GAGAL (source fetch failed, bukan bukti halaman tidak ada — dan instruksi runtime melarang mengulang fetch itu). Verifikasi di bawah ini dari **search live 27 Nov** (AlphaGrowth, DevHunt, Medalist, web3voyager, devgrantsdaily, + halaman hadiah Uniswap ETHGlobal yang ter-crawl 1–2 hari lalu). Parent agent WAJIB verifikasi ulang halaman event resmi di browser sebelum apply — terutama brief Uniswap persis untuk Agentic Markets.

### Tanggal (terverifikasi ≥3 sumber, jam WIB dihitung `date -d`)
- Event: **3–10 Des 2026**, online, async, worldwide, gratis.
- Apply: **2 Des 2026 17:00 UTC = Kamis 3 Des 2026 00:00 WIB** (AlphaGrowth; DevHunt "apply by Dec 2"; Medalist "Apply by Dec 2").
- Submit proyek: **6 Des 2026 17:00 UTC = Senin 7 Des 2026 00:00 WIB** (AlphaGrowth: "projects must be submitted by December 6, 2026 at 17:00 UTC").
- **Selisih yang dicatat:** event berjalan sampai 10 Des, tapi submit tutup 6 Des 17:00 UTC. Patokan konservatif = **submit ≤7 Des 00:00 WIB**. Jangan mengandalkan 10 Des.
- Tim boleh mulai dari nol atau lanjutkan repo open-source yang ada (DevHunt). Repo baru ini tetap mulai dari nol (kecuali logika split yang diadaptasi — diungkapkan jujur di README, lihat §3).

### Hadiah (selisih dicatat)
- Klaim resmi: **$50.000+**. Sponsor yang terdaftar di listing: **$25.000** — Hedera $15.000, Uniswap Foundation $5.000, ENS $5.000. Selisih $25.000 belum terjelaskan (sponsor tambahan mungkin diumumkan belakangan).
- Finalis top 10: **$1.000 USDC per anggota tim** (AlphaGrowth). Ini jalur payout paling terjangkau (10 tim, bukan cuma 3 juara).
- Uniswap: **$5.000 total**.

### Track Uniswap — syarat persis (SEBAGIAN BELUM TERVERIFIKASI UNTUK AGENTIC MARKETS)
Dua varian muncul di sumber ETHGlobal yang ter-crawl:
- **(a) Varian API — halaman hadiah Uniswap ETHGlobal (ethglobal.com/events/openagents/prizes/uniswap-foundation, crawl 2 hari lalu):** "Best Uniswap API Integration — $5.000 (1st $2.500, 2nd $1.500, 3rd $1.000). Build the future of agentic finance with Uniswap. Integrate the Uniswap API to give your agent the ability to swap and settle value onchain." Syarat: **FEEDBACK.md wajib di repo root** (ceritakan pengalaman builder dengan Uniswap API + Developer Platform: apa yang jalan, apa yang tidak, bug, celah docs, friction DX).
- **(b) Varian Stack — ETHOnline 2026 (ethglobal, crawl 16 hari lalu):** "Best Uniswap Stack Contribution — $3.000 (3× $1.000) + Continuity $2.000. Build on/integrate any part of the Uniswap stack, incl. AMM v2/v3/v4, CCA, v4 hooks, extensions, tooling." Syarat: repo GitHub publik open-source + **FEEDBACK.md** + isi **Uniswap Developer Feedback Form** (https://developers.uniswap.org/hackathon-feedback) dengan link FEEDBACK.md; README harus menunjuk kontrak + baris kode yang relevan.
- **Keputusan plan:** bangun untuk KEDUA varian sekaligus (tidak menambah track, satu submission Uniswap): inti swap via **Uniswap V3 SDK + Quoter onchain (tanpa API key)**, plus klien Uniswap API yang aktif kalau `UNISWAP_API_KEY` tersedia; FEEDBACK.md selalu ada; form feedback diisi saat submit (langkah browser parent). Nama brief persis untuk Agentic Markets **belum terverifikasi dari halaman resmi** — parent verifikasi ulang sebelum apply; kalau brief resminya ternyata hanya (a) atau hanya (b), builder menyesuaikan deskripsi, bukan membangun ulang.
- **Fakta pendukung yang terverifikasi live 27 Nov:** Uniswap API tanpa key menolak (`POST https://api.uniswap.org/v1/quote` → `{"errorCode":"ACCESS_DENIED"}`). Jadi jalur API-butuh-key TIDAK bisa jadi satu-satunya jalur eksekusi — jalur SDK onchain adalah jalur utama. Ini dicatat sebagai temuan DX di FEEDBACK.md (jujur, bukan disembunyikan).

### Syarat submit ETHGlobal (standar, terverifikasi di Tokyo 2026 / ETHOnline 2026 / HackFS — BELUM terverifikasi khusus Agentic Markets)
- Submit via ETHGlobal Hacker Dashboard; form: judul, deskripsi, link repo.
- Repo GitHub **publik**, open-source, **riwayat commit nyata** selama event (satu commit besar / riwayat hilang bisa didiskualifikasi). Bedakan jelas karya baru vs karya yang dipakai ulang.
- **Video demo: 2–4 menit, ≥720p, narasi manusia, TANPA TTS / AI voiceover, tanpa dipercepat, tanpa rekaman HP, tanpa musik-dengan-teks pengganti narasi.** Upload di luar 2–4 menit / <720p ditolak otomatis. Di Tokyo video "opsional tapi sangat dianjurkan"; di ETHOnline video adalah bahan juri utama. Perlakukan sebagai **wajib**.
  - **Implikasi jujur:** narasi manusia tidak bisa dibuat BOT (AI voiceover ditolak). Builder menyiapkan: screen capture + naskah + subtitle. Rekaman suara manusia = langkah parent/IDR (1 take, ~3 menit) — dicatat sebagai langkah browser/manusia yang tersisa, bukan dibungkam.
- Atribusi AI: dokumentasikan di mana dan bagaimana AI dipakai (file `AI_USAGE.md`); kalau pakai workflow spec-driven, sertakan spec + prompt + artefak perencanaan di repo.
- Kriteria juri: Technicality, Originality, Practicality, Usability (UI/UX/DX), WOW Factor.
- Finalis (bila lolos): demo live 7 menit (4 demo + 3 Q&A).

## 2. Ide final (1 kalimat)

**Payday Agent: agen otonom yang, saat gaji masuk, otomatis membelahnya 50/30/20 dan menukar tiap potongan ke aset target via Uniswap V3 di Sepolia, dengan pagar pengaman (batas per transaksi, slippage, daftar token yang diizinkan).**

Nama proyek (sementara, builder boleh ganti dengan alasan tertulis): **payday-agent**.

## 3. Kenapa menang di track Uniswap

- **Eksekusi nyata, bukan dashboard pajangan.** Agen melakukan quote → route → swap → receipt via Uniswap. Juri bisa memverifikasi quote onchain (Sepolia Quoter, tanpa dana) dan swap di Anvil / Sepolia (dengan dana testnet bila tersedia).
- **Agentic finance yang harfiah.** Tema event = AI agent + onchain markets. Agen ini mengambil keputusan (rencana split + target aset) dan mengeksekusi nilai onchain sendiri — bukan sekadar chatbot yang menampilkan harga.
- **Praktis + aman.** Pagar pengaman (cap, slippage 0,5%, allowlist token, dry-run default) menjawab keberatan nyata "agen jangan sampai menguras dompet". Ini Practicality + Usability.
- **Adaptasi yang jujur, bukan duplikasi.** Logika split 50/30/20 diadaptasi dari payday-splitter (Reactive Omni, 19/19 forge test lolos 23–27 Nov) — tapi repo BARU, chain/stack BARU (Uniswap/Sepolia, bukan Reactive Network), dan submission Reactive Omni tidak disentuh. Reuse diungkapkan di README + AI_USAGE.md. Ini mematuhi aturan koordinasi dan aturan ETHGlobal soal karya dipakai ulang.
- **FEEDBACK.md yang berisi.** Temuan DX nyata (API key gating, akses Quoter, DX SDK) — bukan pujian kosong.

## 4. Arsitektur

```
payday-agent/
  agent/          TypeScript (Node 24) — inti agen, tanpa framework berat
    plan.ts       rencana split (default 50/30/20, bisa diubah user)
    quote.ts      quote via Uniswap V3 SDK + Sepolia Quoter (eth_call, tanpa dana)
    uniswap-api.ts klien Uniswap API — aktif HANYA bila UNISWAP_API_KEY di-set
    policy.ts     pagar: cap per tx, slippage maks, allowlist token, dry-run default
    executor.ts   bangun + kirim swap (SwapRouter) — --execute eksplisit, default dry-run
    payday.ts     trigger: jadwal / deposit masuk (event) / perintah manual
  web/            dashboard statis (Vite + React) — edit rencana, pratinjau quote, log eksekusi, link tx
  contracts/      STRETCH GOAL saja (lihat §5) — JANGAN jadi gating v1
  test/           vitest unit + integrasi Anvil
  docs/           demo script, SUBMISSION.md
  README.md, FEEDBACK.md, AI_USAGE.md, LICENSE (MIT)
```

Alur: payday masuk (atau trigger manual) → agen baca rencana → tiap potongan di-quote via Uniswap → cek policy (cap/slippage/allowlist) → tampilkan rencana eksekusi → bila `--execute` + wallet testnet terdanai, kirim swap → simpan receipt + link Sepolia Etherscan → dashboard menampilkan hasilnya.

## 5. Stack (paling gampang dieksekusi dari VM ini — terverifikasi live 27 Nov)

- **Node 24.22.1 + npm 10.9.4** (terpasang). TypeScript + ethers v6 + `@uniswap/sdk-core`, `@uniswap/v3-sdk` (atau `@uniswap/universal-router-sdk` bila dibutuhkan — builder putuskan, catat alasannya).
- **RPC Sepolia publik: https://ethereum-sepolia-rpc.publicnode.com — HIDUP** (eth_blockNumber `0xba7a62`, cek 27 Nov). `rpc.sepolia.org` 404 — JANGAN pakai. Tanpa API key, tanpa akun.
- **Foundry 1.10.0** di `~/.foundry/bin` (tambahkan ke PATH; `forge`/`cast` tidak ada di PATH default). Untuk test Anvil + bila kontrak stretch goal dibangun.
- **Anvil** untuk test integrasi lokal (fork Sepolia via publicnode untuk quote; eksekusi lokal dengan akun Anvil terdanai + mock ERC20 — builder putuskan pendekatan termurah yang tetap membuktikan swap, timebox 2 jam; bila deploy pool V3 lokal terlalu berat, fallback yang sah: quote onchain Sepolia + calldata swap + eksekusi Anvil dengan mock router — dan TULIS fallback itu di README, jangan pura-pura swap V3 nyata).
- **Token Sepolia: JANGAN hardcode alamat yang belum terverifikasi.** Builder verifikasi alamat WETH / USDC / DAI Sepolia dari docs Uniswap / daftar deployment Sepolia saat build, dan cantumkan sumbernya di README. Alamat yang ditebak = bug.
- **TANPA mainnet, TANPA dana IDR, TANPA kartu, TANPA KYC, TANPA login X, TANPA akun baru atas nama IDR.** Uniswap API key (bila mau) = langkah parent di Developer Platform, bukan builder.
- **Kontrak custom: STRETCH GOAL, bukan v1.** v1 = agen off-chain + dashboard + test. Kontrak Splitter Sepolia hanya bila v1 hijau sebelum 5 Des dan dana testnet tersedia. Jangan biarkan kontrak memblokir submit.

## 6. Jadwal harian 27 Nov–7 Des 2026 (WIB)

| Tanggal | Target |
|---|---|
| 27 Nov | Verifikasi live (selesai, §1) + PLAN ini + spawn 1 builder + scaffold repo, commit pertama |
| 28 Nov | Inti agen: split + quote V3 SDK + policy + dry-run; test unit hijau |
| 29 Nov | Executor + dashboard + test integrasi Anvil |
| 30 Nov | Polish, README, FEEDBACK.md, AI_USAGE.md, naskah demo |
| 1 Des | End-to-end dry-run + bukti quote Sepolia live; QC independen oleh koordinator (bukan builder) |
| 2 Des | **Paket apply siap.** Parent (browser): apply ETHGlobal (tutup 3 Des 00:00 WIB), buat repo GitHub publik, push |
| 3 Des | Kickoff event; penyesuaian akhir, commit berlanjut |
| 4–5 Des | Screen capture demo + naskah; stretch: swap Sepolia nyata BILA dana faucet masuk (parent browser) — bila tidak, demo dry-run yang jujur |
| 6 Des | Freeze; QC akhir; paket submit lengkap |
| 7 Des 00:00 | **Submit tutup (konservatif).** Parent (browser): submit via dashboard ETHGlobal + isi Uniswap Developer Feedback Form |

## 7. Checklist submit

- [ ] Repo GitHub publik, open-source, riwayat commit nyata selama 27 Nov–6 Des
- [ ] README menunjuk integrasi Uniswap + file/baris kode yang relevan
- [ ] FEEDBACK.md di repo root (pengalaman Uniswap API + Developer Platform + SDK)
- [ ] Uniswap Developer Feedback Form terisi (link FEEDBACK.md) — langkah browser parent
- [ ] Dashboard demo jalan (lokal + instruksi run; link deploy bila ada — deploy gratis saja, jangan berbayar)
- [ ] Video demo 2–4 mnt, ≥720p, narasi manusia — screen capture + naskah siap; rekaman suara = langkah manusia parent
- [ ] AI_USAGE.md + pengungkapan reuse logika payday-splitter
- [ ] Judul + deskripsi proyek + track Uniswap dipilih di dashboard
- [ ] Tx hash Sepolia (bila swap nyata berhasil) ATAU bukti quote onchain + log dry-run (bila tidak ada dana testnet — jujur, jangan dikarang)
- [ ] `npm test` hijau + instruksi run yang sudah dicoba dari clone bersih

## 8. Risiko (dengan mitigasi)

1. **Dana Sepolia ETH (sama seperti Reactive Omni — deployer 0, faucet mentok).** Mitigasi: v1 tidak butuh dana (quote = eth_call; eksekusi = Anvil lokal + dry-run). Swap Sepolia nyata = stretch, bukan gating.
2. **Uniswap API butuh key.** Mitigasi: jalur SDK onchain adalah jalur utama; API = opsional. Temuan ini jadi isi FEEDBACK.md.
3. **Brief Uniswap Agentic Markets belum terverifikasi dari halaman resmi** (browser.open gagal). Mitigasi: bangun untuk kedua varian (§1); parent verifikasi ulang sebelum apply; builder menyesuaikan deskripsi bila perlu.
4. **Narasi video harus manusia.** Mitigasi: naskah + capture siap lebih awal; 1 take rekaman oleh manusia.
5. **Apply tutup 3 Des 00:00 WIB — sebelum kickoff.** Mitigasi: paket apply siap 2 Des; parent jangan menunda ke menit terakhir.
6. **Alamat token Sepolia salah.** Mitigasi: verifikasi dari sumber resmi saat build; jangan tebak.

## 9. Yang dilarang (dari brief koordinator)

Jangan bayar, jangan KYC/ID, jangan daftar akun baru atas nama IDR, jangan pakai password IDR, jangan hapus data, jangan kirim email eksternal, jangan submit repo payday-splitter, jangan ambil track Hedera/ENS, jangan sentuh lane lain. Kalau mentok di satu langkah >1 jam kerja, laporkan mentoknya dengan bukti ke koordinator — jangan diam, jangan bangun dobel.
