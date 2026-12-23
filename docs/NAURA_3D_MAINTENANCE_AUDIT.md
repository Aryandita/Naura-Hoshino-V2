# Audit Visual & Rencana Maintenance Model 3D Naura Hoshino

Tanggal audit: 23 Desember 2026  
Status: **DIISOLASI dari `main`** (branch kerja: `wip/naura-3d-maintenance`)  
Halaman `/lounge`: **Ditutup sementara (Mode Maintenance)** sampai aset 3D diperbaiki tuntas.

---

## 1. Ringkasan Eksekutif

Model 3D Naura (`naura.glb`, `naura NEW.glb`, `naura_animated.glb`, dan varian `.vrm`) **diisolasi sementara dari branch `main`** karena meskipun polesan material Anime Stylized PBR dan kehalusan kurva Bezier sudah jauh lebih baik dari versi awal (ukuran turun dari `19.81 MB` menjadi `6.86 MB`), pengecekan visual close-up di Blender 4.2 menemukan beberapa cacat struktural bawaan mesh generasi AI (`threedium_material`, 145.475 poligon dalam 1 shell) serta keterbatasan kualitas animasi yang dibuat tanpa referensi gerakan nyata.

---

## 2. Daftar Masalah yang Ditemukan

### A. Temuan dari Pemilik Proyek (User Review)
1. **Bagian baju terkait/menempel dengan bagian tubuh lain:** saat lengan atau tubuh bergerak, pakaian terlihat menarik bagian lain atau menyisakan pita kecil kain gelap yang tersambung ke lengan/pinggul.
2. **Animasi masih belum sesuai ekspektasi karakter:** walau kurva sudah halus (`BEZIER AUTO_CLAMPED`, *breathing*, *ponytail lag*), gestur dan karakterisasinya belum sesuai gambaran di kepala pemilik proyek karena belum memakai referensi animasi nyata (video referensi / mocap Mixamo / BVH / VMD).

### B. Temuan Visual Tambahan (Inspeksi Close-Up Blender 4.2)

| Area / Pose | Tingkat | Temuan Mendetail | Akar Masalah Teknis |
| --- | --- | --- | --- |
| **Ketiak & Sisi Dalam Lengan** (`Cheers`, `Wave`) | Tinggi | Masih terlihat pita/fragmen gelap tipis menggantung di sisi dalam lengan (`z = 0.08..0.15`) dan sedikit celah tipis di kerung bahu saat lengan terangkat. | Mesh sumber hasil AI menggabungkan 517 *bridge faces* antara lengan blazer dan pinggang/rok menjadi 1 shell; memutus face tersebut meninggalkan tepi terbuka tanpa ketebalan kerung lengan. |
| **Lutut & Paha** (`Sit`) | **Kritis** | Saat posisi duduk (`UpLeg +1.42 rad`, `Leg -1.44 rad`), area batas kulit paha dan kaus kaki hitam **pecah/retak dengan celah bergerigi**, dan bagian bawah rok belakang terlipat kasar. | Pulau UV/mesh tidak *welded* (banyak *disconnected components* kecil ~1.000-2.400 vertex) ditambah diskontinuitas bobot `UpLeg <-> Leg` dan ketiadaan *inner shorts/bloomers* watertight. |
| **Pangkal Paha & Rok** (`WalkForward`) | Tinggi | Terjadi *pinching* / garis lipatan keras pada pangkal paha depan dan belakang saat melangkah; paha berpotensi menembus tepi bawah rok lipit. | Belum ada rantai *skirt bones* independen (`Skirt_Front/Back/Left/Right`) untuk mengikuti ayunan paha secara alami. |
| **Rambut Belakang & Ponytail** (`Bow`) | Sedang | Saat membungkuk, beberapa helai bawah rambut/ponytail menusuk bahu dan punggung blazer. | Rantai 3 bone `Ponytail` belum memiliki *collider capsule* terhadap tubuh/bahu (*SpringBone* / constraint). |
| **Tangan & Jari** (Rest Close-up) | Sedang | Telapak tangan berbentuk 1 blok *mitten* (tanpa pemisahan jari individual dan tanpa tulang jari); terlihat **titik hitam kecil sisa *edge* baju** menempel di sisi bawah telapak tangan. | Keterbatasan topologi mesh AI asli dan keterbatasan 22 bone tanpa rig jari. |
| **Wajah, Kacamata & Bola Mata** (Face Close-up) | Sedang | Bingkai dan lensa kacamata menyatu buram ke mesh wajah; bola mata tidak terpisah sebagai mesh sendiri sehingga *eye tracking* kursor tidak bisa menggerakkan pupil secara independen. | Semua fitur wajah dan aksesori di-bake ke 1 tekstur dan 1 geometri. |
| **Orientasi Hadap Awal di Browser** (`/lounge`) | Rendah | Saat `/lounge` dibuka, Naura awalnya menghadap menyamping (profil kanan). | Model asli menghadap sumbu **`+X`**, sedangkan kamera default `nauraLounge3D.js` menghadap dari **`+Z`**. |
| **Label UI Lama** (`lounge.html`) | Rendah | Teks masih menulis `31 Animasi` / `Animasi (31)` padahal sudah dipangkas menjadi 28 klip (setelah `AstralCast`, `DanceLoop1`, `DanceLoop2` dihapus). | Hardcoded copy di `lounge.html`. |

---

## 3. Kenapa Tambal Sulam di Mesh Lama Tidak Direkomendasikan

Model sumber (`naura.glb` / `naura NEW.glb`) berasal dari generator 3D AI *single-shell* (`87.307` vertex, `145.475` poligon dengan puluhan pulau mesh terputus). Menambal weight painting atau memotong edge di mesh seperti ini selalu menyisakan efek samping di pose ekstrem (`Sit`, `Cheers`, `WalkForward`).

---

## 4. Roadmap Maintenance Berikutnya (Standar Produksi)

1. **Retopologi / Model Ulang Modular (Target: 20k-35k tri bersih):**
   - Pisahkan objek watertight: `Body_Skin` (dengan *modesty shorts*), `Hair_Main`, `Hair_Ponytail`, `Outfit_Blazer`, `Outfit_Shirt_Bow`, `Outfit_Skirt`, `Shoes`, `Glasses_Frame` + `Glasses_Lens` (material transparan), serta `Eye_L` / `Eye_R` terpisah.
   - Bentuk tangan lengkap dengan 5 jari terpisah (`thumb`, `index`, `middle`, `ring`, `pinky`).
2. **Rigging Standar VRM 1.0 / Humanoid (52+ bone):**
   - Gunakan Blender **Rigify** atau **VRM Add-on** resmi dengan **orientasi hadap standar `+Z` (glTF)** / **`-Y` (Blender)**.
   - Tambahkan **skirt bone ring** (4-8 bone) dan **ponytail chain + collider capsule** untuk bahu dan punggung.
   - Pisahkan shape key ekspresi standar (VRM: `happy`, `angry`, `sad`, `relaxed`, `surprised`, `blink`, `blinkLeft`, `blinkRight`, `aa`, `ih`, `ou`, `ee`, `oh`).
3. **Animasi Berbasis Referensi Nyata:**
   - Kumpulkan referensi gerak (video referensi atau file mocap **Mixamo / BVH / VMD**) yang disetujui pemilik proyek terlebih dahulu.
   - Lakukan *retargeting* + pembersihan kurva di Blender Graph Editor agar gaya, ritme, dan kepribadian Naura benar-benar sesuai ekspektasi.
4. **Re-Integrasi & QA Sebelum Masuk `main`:**
   - Wajib lolos close-up stress-test untuk pose ekstrem (`Sit`, `WalkForward`, `Cheers`, `Wave`, `Bow`, `Shy`, `BlowKiss`) tanpa retakan/clipping.
   - Validasi langsung di `/lounge` dengan kamera menghadap lurus ke wajah Naura (`+Z`) dan sinkronkan teks jumlah animasi dinamis.

---

## 5. Cara Mengakses Kembali Pekerjaan Sementara

- Seluruh hasil polesan Fase 1 (`naura_master.blend`, `naura NEW.glb`, `naura_animated.glb`, dan perubahan viewer 3D) disimpan aman di branch **`wip/naura-3d-maintenance`**.
- Di branch **`main`**, aset biner 3D Naura di-untrack via `git rm --cached` dan dikunci di `.gitignore` agar tidak ikut ter-push ke `main`.
- File lokal di laptop pengembang tidak dihapus supaya tetap mudah dilanjutkan saat maintenance dimulai.
