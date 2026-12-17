# Panduan & Daftar Inventaris Emoji Kustom Naura Hoshino V2

Dokumen ini menjadi sumber rujukan utama untuk mengelola seluruh emoji kustom Discord Naura Hoshino V2, baik **67 emoji utama Naura** maupun **emoji pengganti Unicode** agar tampil seragam dalam gaya anime modern cel-shaded.

---

## 1. Spesifikasi Pack & Folder Siap Unggah

| Properti                         | Keterangan                                                                                                                                         |
| :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Folder Pack Upload Discord**   | `assets/emojis/naura_custom/` (`128x128` piksel, PNG 8-bit RGBA / GIF89a, `< 256 KB`)                                                              |
| **Folder Master Resolusi Penuh** | `assets/Naura_Expression/` (`1024x1024` untuk ekspresi & fitur) dan `assets/emojis/PNG/` (ikon pengganti Unicode)                                  |
| **Aset Profil Bot Discord**      | Banner profil: `assets/discord_profile/naura_discord_banner.png` (`1500x600`, siap pakai) \| Avatar profil: disiapkan di `assets/discord_profile/` |
| **File Konfigurasi ID Bot**      | [src/config/ui/customEmojis.js](file:///d:/Naura%20Hoshino%20V2/src/config/ui/customEmojis.js)                                                     |
| **Template Konfigurasi**         | [src/config/ui/customEmojis.template.js](file:///d:/Naura%20Hoshino%20V2/src/config/ui/customEmojis.template.js)                                   |

> **Catatan Kuota Discord:**
>
> - **Discord Application Emojis** (Developer Portal -> Bot -> Emojis) mendukung hingga 2.000 emoji dan otomatis aktif di seluruh server tempat bot berada.
> - **Guild Server Emojis** (Server Settings -> Emoji) dibatasi **50 statis + 50 animasi** per server tanpa Boost (Tier 0).

---

## 2. Bagian 1: 67 Emoji Utama Naura Hoshino

### 1.1 Ekspresi Wajah Naura (17 Item - Selaras Style Modern)

Semua 17 PNG `128x128` sudah disinkronkan di `assets/emojis/naura_custom/` sesuai 17 potret TitleCase di `assets/Naura_Expression/`.
203 emoji terdaftar di aplikasi Naura Hoshino (67 emoji utama + 136 emoji pengganti Unicode) dan dipetakan di `src/config/ui/customEmojis.js`. Sebanyak 21 di antaranya menggunakan GIF animasi dan seluruh slot Batch 1, Batch 2, Seasonal, Batch 3, serta Batch 4 telah terhubung ke ID Discord Developer Portal aktif.

| No  | Nama Discord      | Fallback | Status Pack | Deskripsi Singkat                                                                |
| :-: | :---------------- | :------: | :---------- | :------------------------------------------------------------------------------- |
|  1  | `naura_happy`     |    😊    | Terdaftar   | Senyum ceria lebar, binar bintang di mata biru, twin-tail pink berujung lavender |
|  2  | `naura_thinking`  |    🤔    | Terdaftar   | Jari telunjuk menyentuh dagu, mata melirik penasaran, cardigan lavender          |
|  3  | `naura_cry`       |    😭    | Terdaftar   | Mata berkaca-kaca mengalirkan air mata anime, ekspresi terisak                   |
|  4  | `naura_angry`     |    😡    | Terdaftar   | Alis menukik tajam, pout merengut kesal, hoodie gelap beraksen merah             |
|  5  | `naura_shy`       |    😳    | Terdaftar   | Pipi merona hangat, kedua tangan malu-malu, tatapan lembut                       |
|  6  | `naura_sleepy`    |    😴    | Terdaftar   | Kelopak mata sayu mengantuk dengan piyama garis biru-putih                       |
|  7  | `naura_shocked`   |    😲    | Terdaftar   | Mata membulat kaget dengan mulut terbuka kaget                                   |
|  8  | `naura_eat`       |    😋    | Terdaftar   | Mengunyah makanan lezat dengan kedua pipi penuh penuh semangat                   |
|  9  | `naura_cheers`    |    🥂    | Terdaftar   | Pose selebrasi ceria penuh antusias merayakan pencapaian                         |
| 10  | `naura_chirping`  |    🎵    | Terdaftar   | Bersenandung riang menikmati musik lewat headphone putih-cyan                    |
| 11  | `naura_annoy`     |    😜    | Terdaftar   | Ekspresi usil menggoda khas anime (akanbe ringan / menyeringai nakal)            |
| 12  | `naura_blow_kiss` |    😘    | Terdaftar   | Mengedipkan sebelah mata sambil meniup ciuman hangat                             |
| 13  | `naura_akward`    |    😅    | Terdaftar   | Senyum canggung miring dengan tetesan keringat tipis di pelipis                  |
| 14  | `naura_confused`  |    🤨    | Terdaftar   | Kepala sedikit miring penuh tanda tanya dengan tatapan polos                     |
| 15  | `naura_hmph`      |    😤    | Terdaftar   | Menoleh menyamping dengan ekspresi ngambek manis                                 |
| 16  | `naura_impressed` |    🤩    | Terdaftar   | Mata berbinar kagum penuh kekaguman dan pose siap                                |
| 17  | `naura_read`      |    📚    | Terdaftar   | Memakai kacamata baca bulat emas, fokus membaca buku                             |

### 1.2 Inti Sistem & Metrik (8 Item)

`naura_core` (🔮), `naura_ping` (📶), `naura_uptime` (⏳), `naura_cpu` (💻), `naura_ram` (💾), `naura_shard` (💎), `naura_lang` (🌐), `naura_donate` (☕).

### 1.3 AI Companion & ML (6 Item)

`ai_sparkle` (✨), `ai_thinking` (🧠), `ai_vision` (👁️), `ai_voice` (🎙️), `ai_openrouter` (🔀), `ai_vip_fast` (⚡).

### 1.4 Arcade & Edukasi (9 Item)

`arcade_hub` (🕹️), `arcade_dice` (🎲), `arcade_card` (🃏), `arcade_duel` (⚔️), `arcade_target` (🎯), `edu_math` (📐), `edu_map` (🗺️), `edu_flag` (🚩), `edu_word` (📖).

### 1.5 Ekonomi & Bisnis (6 Item)

`eco_cash` (🪙), `eco_bank` (🏦), `eco_shop` (🏪), `eco_work` (💼), `eco_heist` (🕵️), `eco_trade` (🤝).

### 1.6 Moderasi & Keamanan (7 Item)

`mod_shield` (🛡️), `mod_warn` (⚠️), `mod_mute` (🔇), `mod_kick` (👢), `mod_ban` (🔨), `mod_lock` (🔒), `mod_ticket` (🎫).

### 1.7 Musik & Audio (6 Item)

`music_play` (▶️), `music_pause` (⏸️), `music_skip` (⏭️), `music_queue` (📑), `music_bass` (🔊), `music_disc` (💿).

### 1.8 Utilitas, Minecraft & Media (8 Item)

`mc_pickaxe` (⛏️), `mc_steve` (🧱), `mc_ping` (📡), `weather_sun` (☀️), `weather_rain` (🌧️), `media_anime` (🍿), `media_movie` (🎬), `dl_cobalt` (⚡).

---

## 3. Bagian 2: Emoji Pengganti Unicode (Dideduplikasi & Dikelompokkan)

Seluruh slot Unicode dan UI pada [emojis_base.js](file:///d:/Naura%20Hoshino%20V2/src/config/ui/emojis_base.js), [emojis_game.js](file:///d:/Naura%20Hoshino%20V2/src/config/ui/emojis_game.js), dan [emojis_media.js](file:///d:/Naura%20Hoshino%20V2/src/config/ui/emojis_media.js) sudah dihubungkan lewat fungsi `resolveSlot()` di [customEmojis.js](file:///d:/Naura%20Hoshino%20V2/src/config/ui/customEmojis.js) ke **136 key terkelompok** di bawah ini (plus pemakaian ulang key Bagian 1 untuk `eco_trade` 🤝, `eco_heist` 🕵️‍♂️, `arcade_card` 🃏, dan `music_bass` 🔊).

### 2.1 UI, Status & Aksi (`ui_*` - 50 Item)

| Key di `customEmojis.js` | Unicode | Dipakai / Menggantikan                                                     | Tema Visual                             |
| :----------------------- | :-----: | :------------------------------------------------------------------------- | :-------------------------------------- |
| `ui_check`               |   ✅    | Sukses / terverifikasi UI                                                  | Tanda centang neon cyan-mint cel-shaded |
| `ui_cross`               |   ❌    | Batal / galat / ditolak UI                                                 | Tanda silang kristal merah-pink tegas   |
| `ui_star`                |   ⭐    | Rating / sorotan umum UI                                                   | Bintang emas berkilau tepian navy       |
| `ui_glow_star`           |   🌟    | Highlight spesial / bonus                                                  | Bintang berpendar cyan-emas             |
| `ui_idea`                |   💡    | Tips / petunjuk bantuan UI                                                 | Bohlam ide bercahaya kuning-cyan        |
| `ui_trophy`              |   🏆    | Pemenang / turnamen / top                                                  | Piala juara emas aksen cyan             |
| `ui_gift`                |   🎁    | Hadiah event / reward UI                                                   | Kotak kado pita pink-cyan               |
| `ui_stopwatch`           |   ⏱️    | Timer / cooldown singkat UI                                                | Stopwatch digital cyan                  |
| `ui_clipboard`           |   📋    | Daftar tugas / log ringkas                                                 | Papan klip catatan modern               |
| `ui_unlock`              |   🔓    | Status terbuka / akses dibuka                                              | Gembok terbuka kilau cyan               |
| `ui_flag_white`          |   🏳️    | `flag_white` (menyerah duel/trade)                                         | Bendera putih lembut bertangkai         |
| `ui_pin`                 |   📌    | `pin`, `pushpin`                                                           | Pin papan pengumuman pink-cyan          |
| `ui_notes`               |   📝    | `notes`, `tod_truth`                                                       | Kertas catatan + pena anime             |
| `ui_envelope`            |   ✉️    | `envelope` (vote/mail)                                                     | Amplop surat bersegel bintang           |
| `ui_mailbox`             |   📫    | `mailbox`                                                                  | Kotak pos tertutup aksen biru           |
| `ui_mailbox_open`        |   📬    | `mailbox_open`                                                             | Kotak pos terbuka isi surat             |
| `ui_fire`                |   🔥    | `fire` (streak / populer)                                                  | Api stylised cyan-orange cerah          |
| `ui_heart`               |   💖    | `heart`, `heal_aura`                                                       | Hati bercahaya sakura pink              |
| `ui_heart_broken`        |   💔    | `heart_broken`, `npc_broken_heart`                                         | Hati retak warna ungu-pink              |
| `ui_heart_mending`       |   ❤️‍🩹    | `heart_mending`                                                            | Hati terbalut perban hangat             |
| `ui_heart_arrow`         |   💘    | `heart_arrow`                                                              | Hati tertusuk panah asmara              |
| `ui_chart_up`            |   📈    | `chart` (grafik naik)                                                      | Kurva grafik naik neon mint             |
| `ui_chart_down`          |   📉    | `chart_down` (grafik turun)                                                | Kurva grafik turun coral merah          |
| `ui_poll`                |   📊    | `poll` (statistik/voting)                                                  | Diagram batang tiga warna pastel        |
| `ui_gallery`             |   🖼️    | `gallery`                                                                  | Bingkai foto karakter kecil             |
| `ui_box`                 |   📦    | `shop_box`                                                                 | Paket boks logistik bersegel bintang    |
| `ui_mask`                |   🎭    | `mask` (modmail/anonim)                                                    | Topeng teater ganda neon pastel         |
| `ui_inbox`               |   📥    | `deposit`                                                                  | Baki masuk panah cyan                   |
| `ui_briefcase`           |   💼    | `briefcase`, `npc_briefcase`                                               | Tas kerja kulit modern elegan           |
| `ui_refresh`             |   🔄    | `tod_spin`                                                                 | Panah putar halus gradient cyan         |
| `ui_bell`                |   🔔    | `sound_bell`                                                               | Lonceng notifikasi emas-cyan            |
| `ui_party`               |   🎉    | `ui_party` (`<:ui_party:1577432890411851867>`)                             | Konfeti perayaan sakura-cyan            |
| `ui_user`                |   👤    | `ui_user`, `user` (`<:ui_user:1577432912280952832>`)                       | Siluet profil pengguna modern           |
| `ui_palette`             |   🎨    | `ui_palette`, `palette` (`<:ui_palette:1577432884615061607>`)              | Palet warna kuas anime pastel           |
| `ui_location`            |   📍    | `ui_location`, `location` (`<:ui_location:1577432879879815208>`)           | Pin lokasi peta bercahaya pink          |
| `ui_crown`               |   👑    | `ui_crown`, `crown` (`<:ui_crown:1577432858627276973>`)                    | Mahkota emas elegan berpermata          |
| `ui_cart`                |   🛒    | `ui_cart`, `cart` (`<:ui_cart:1577432853761761544>`)                       | Keranjang belanja toko cyan-pink        |
| `ui_alarm`               |   ⏰    | `ui_alarm` (`<:ui_alarm:1577432844635078806>`)                             | Jam alarm pengingat anime               |
| `ui_search`              |   🔍    | `ui_search`, `search` (`<:ui_search:1577432900754739272>`)                 | Kaca pembesar pencarian biru            |
| `ui_calendar`            |   📅    | `ui_calendar`, `calendar` (`<:ui_calendar:1577432849382899722>`)           | Kalender jadwal harian pastel           |
| `ui_gear`                |   ⚙️    | `ui_gear`, `gear` (`<:ui_gear:1577432863295406101>`)                       | Roda gigi pengaturan mekanik            |
| `ui_trash`               |   🗑️    | `ui_trash` (`<:ui_trash:1577432907507568669>`)                             | Tong sampah hapus aksi bersih           |
| `ui_info`                |   ℹ️    | `ui_info` (`<:ui_info:1577432867892502750>`)                               | Lencana informasi biru bercahaya        |
| `ui_rocket`              |   🚀    | `ui_rocket`, `rocket` (`<:ui_rocket:1577432896241799341>`)                 | Roket peluncuran cepat cyan-pink        |
| `ui_link`                |   🔗    | `ui_link`, `link` (`<:ui_link:1577432872606765137>`)                       | Tautan rantai metalik berkilau          |
| `ui_broom`               |   🧹    | `ui_broom` (`<:ui_broom:1577433253508288543>`)                             | Sapu pembersihan / moderasi pesan       |
| `ui_home`                |   🏠    | `ui_home` (`<:ui_home:1577433272701681746>`)                               | Ikon beranda & properti survival        |
| `ui_recycle`             |   ♻️    | `ui_recycle` (`<:ui_recycle:1577433277457764575>`)                         | Ikon daur ulang & recycling pool        |
| `ui_rename`              |   ✏️    | `ui_rename`, `rename`, `setup_vanity` (`<:ui_rename:1577488690274640106>`) | Pena ubah nama / vanity                 |
| `ui_restart`             |   🔄    | `ui_restart`, `power` (`<:ui_restart:1577488695018389666>`)                | Ikon restart / muat ulang sistem        |

### 2.2 RPG, Item, Dungeon & Survival (`rpg_*` - 38 Item)

| Key di `customEmojis.js` | Unicode | Slot Terhubung                                                  | Tema Visual                        |
| :----------------------- | :-----: | :-------------------------------------------------------------- | :--------------------------------- |
| `rpg_gem`                |   💠    | `gem`, `badge_platinum`                                         | Permata kristal biru berlapis      |
| `rpg_fiber`              |   🌿    | `fiber`                                                         | Rumpun daun serat alam hijau       |
| `rpg_fish`               |   🐟    | `small_fish`, `fish`                                            | Ikan biru kecil gaya cel-shaded    |
| `rpg_goldfish`           |   🐠    | `goldfish`, `aquarium`                                          | Ikan hias tropis oranye-emas       |
| `rpg_fish_rare`          |   🐡    | `fish_rare`                                                     | Ikan buntal langka lucu            |
| `rpg_fish_legendary`     |   🦈    | `fish_legendary`                                                | Hiu biru legendaris berarmor kilau |
| `rpg_salmon`             |   🍣    | `salmon`                                                        | Sushi salmon segar                 |
| `rpg_fishing_net`        |   🎣    | `fishing_net`                                                   | Kail & jaring pancing              |
| `rpg_axe`                |   🪓    | `axe`                                                           | Kapak kayu-baja penebang           |
| `rpg_dagger`             |   🗡️    | `dagger`                                                        | Belati siber berbilah biru         |
| `rpg_forge`              |   🔨    | `craft_forge`                                                   | Palu tempa pandai besi             |
| `rpg_potion`             |   🧪    | `potion`, `craft_potion`                                        | Tabung ramuan alkimia cyan         |
| `rpg_bandage`            |   🩹    | `bandage`                                                       | Plester penyembuh pastel           |
| `rpg_medicine`           |   💊    | `medicine`                                                      | Kapsul obat energi pink-putih      |
| `rpg_skull`              |   💀    | `skull`, `dungeon_skull`                                        | Tengkorak dungeon stylised         |
| `rpg_bomb`               |   💣    | `bomb`                                                          | Bom bulat sumbu menyala            |
| `rpg_magic`              |   🧞    | `magic`                                                         | Roh lentera sihir / aura mistis    |
| `rpg_flee`               |   🏃    | `run`, `dungeon_flee`                                           | Siluet lari cepat efek angin       |
| `rpg_dodge`              |   💨    | `dungeon_dodge`                                                 | Kepulan asap penghindaran kilat    |
| `rpg_strike`             |   💥    | `boss_strike`                                                   | Ledakan hantaman energi boss       |
| `rpg_orb`                |   🔮    | `star_resonance`                                                | Bola resonansi bintang ungu-cyan   |
| `rpg_soil`               |   🟫    | `farm_soil`                                                     | Petak tanah subur RPG              |
| `rpg_pine`               |   🌲    | `wood_mahogany`                                                 | Pohon pinus/mahoni tinggi          |
| `rpg_fuel`               |   ⛽    | `fuel`                                                          | Pompa bahan bakar kendaraan        |
| `rpg_bare_hands`         |   🖐️    | `bare_hands`                                                    | Telapak tangan kosong bertahan     |
| `rpg_coat`               |   🧥    | `raincoat`, `rain_coat`, `jacket`                               | Jaket pelindung cuaca hujan        |
| `rpg_thief`              |   🥷    | `thief`                                                         | Siluet pencuri bertudung gelap     |
| `rpg_prison`             |   ⛓️    | `prison`                                                        | Rantai besi penjara RPG            |
| `rpg_pet_egg`            |   🥚    | `pet_egg`                                                       | Telur peliharaan bermotif bintang  |
| `rpg_wave`               |   🌊    | `vivarium`                                                      | Gelombang ombak air jernih         |
| `rpg_guild_banner`       |   🎌    | `guild_banner`                                                  | Panji bendera silang guild         |
| `rpg_backpack`           |   🎒    | Ikon tas inventaris UI                                          | Ransel petualang putih-cyan        |
| `rpg_moneybag`           |   💰    | Ikon kantong uang/saldo UI                                      | Kantong koin emas berlogo bintang  |
| `rpg_ticket_vip`         |   🎟️    | Ikon tiket / voucher UI                                         | Tiket VIP beraksen emas-pink       |
| `rpg_castle`             |   🏰    | `rpg_castle`, `castle` (`<:rpg_castle:1577432830001291314>`)    | Kastil benteng guild & kerajaan    |
| `rpg_scroll`             |   📜    | `rpg_scroll`, `scroll` (`<:rpg_scroll:1577432839807438938>`)    | Gulungan perkamen quest & mantra   |
| `rpg_droplet`            |   💧    | `rpg_droplet`, `droplet` (`<:rpg_droplet:1577432834929594519>`) | Tetesan air jernih vitalitas       |
| `rpg_paw`                |   🐾    | `rpg_paw`, `cat_pet` (`<:rpg_paw:1577433247971807334>`)         | Jejak kaki hewan peliharaan        |

### 2.3 Kehidupan, Kafe, NPC, Musim & Edukasi (`life_*`, `npc_*`, `edu_*`, `season_*` - 13 Item)

| Key di `customEmojis.js` | Unicode | Slot Terhubung                                    | Tema Visual                              |
| :----------------------- | :-----: | :------------------------------------------------ | :--------------------------------------- |
| `life_cafe`              |   ☕    | `cafe`, `coffee`                                  | Cangkir kopi kafe hangat berlatar pastel |
| `life_meal`              |   🍽️    | `meal`                                            | Piring sajian makan malam lengkap        |
| `life_sofa`              |   🛋️    | `sofa`                                            | Sofa santai ruang tamu cozy              |
| `life_sakura`            |   🌸    | `bonsai`                                          | Bunga sakura 5 kelopak merah muda        |
| `life_habitat`           |   🏡    | `habitat`                                         | Rumah taman kecil asri                   |
| `life_ring`              |   💍    | `wedding_ring`                                    | Cincin berlian biru pernikahan           |
| `npc_group`              |   👥    | `npc_group`                                       | Ikon kelompok warga NPC                  |
| `npc_talk`               |   💬    | `npc_talk`                                        | Balon dialog percakapan biru             |
| `npc_greet`              |   🗣️    | `npc_greet`                                       | Ikon sapaan interaktif NPC               |
| `edu_school`             |   🏫    | `study_school`                                    | Gedung sekolah bernuansa hangat          |
| `edu_grad`               |   🎓    | `study_grad`, `certificate`                       | Toga kelulusan berumbai emas             |
| `edu_book_blue`          |   📘    | `blue_book`                                       | Buku panduan tebal sampul biru           |
| `season_autumn`          |   🍂    | `autumn` (`<:season_autumn:1577432917460783305>`) | Daun musim gugur keemasan cel-shaded     |

### 2.4 Rarity, Arcade, Media, Musik & Navigasi (`tier_*`, `rank_*`, `arcade_*`, `media_*`, `ui_medal_*`, `music_*`, `nav_*`, `voice_*`, `ai_*`, `eco_*` - 35 Item)

| Key di `customEmojis.js` | Unicode | Slot Terhubung                                                                                  | Tema Visual                                |
| :----------------------- | :-----: | :---------------------------------------------------------------------------------------------- | :----------------------------------------- |
| `tier_uncommon`          |   🟢    | `uncommon`                                                                                      | Lencana/orb rarity hijau bercahaya         |
| `tier_epic`              |   🟣    | `epic`                                                                                          | Lencana/orb rarity ungu epik               |
| `tier_gold_dot`          |   🟡    | `ore_gold`                                                                                      | Bongkahan/orb bijih emas                   |
| `tier_red_dot`           |   🔴    | `ore_ruby`                                                                                      | Bongkahan/orb permata rubi                 |
| `rank_unranked`          |   ⚪    | `badge_unranked`                                                                                | Lencana abu-perak unranked                 |
| `arcade_counting`        |   🔢    | `counting`                                                                                      | Kubus angka 1234 minigame                  |
| `arcade_dare`            |   😈    | `tod_dare`                                                                                      | Ikon tantangan Truth or Dare usil          |
| `arcade_roulette`        |   🎡    | `roulette`                                                                                      | Roda bianglala / roda keberuntungan        |
| `arcade_hanafuda`        |   🎴    | `arcade_hanafuda`, `hanafuda` (`<:arcade_hanafuda:1577432825177710793>`)                        | Kartu bunga Hanafuda klasik                |
| `media_camera`           |   📸    | `camera_with_flash`                                                                             | Kamera flash media/downloader              |
| `media_bird`             |   🐦    | `bird`                                                                                          | Burung media sosial biru muda              |
| `media_thread`           |   🧵    | `thread`                                                                                        | Gulungan benang utas thread                |
| `media_tv`               |   📺    | `tv`                                                                                            | Layar TV hiburan anime/film                |
| `ai_robot`               |   🤖    | `robot`                                                                                         | Kepala bot cyber putih-cyan mini           |
| `eco_crime`              |   🦹    | `crime`                                                                                         | Ikon misi kriminal / heist bertopeng       |
| `ui_medal_gold`          |   🥇    | `ui_medal_gold`, `badge_gold`, `achievement_unlocked` (`<:ui_medal_gold:1577433262920302662>`)  | Medali juara pertama emas cel-shaded       |
| `ui_medal_silver`        |   🥈    | `ui_medal_silver`, `badge_silver` (`<:ui_medal_silver:1577433267806797936>`)                    | Medali juara kedua perak cel-shaded        |
| `ui_medal_bronze`        |   🥉    | `ui_medal_bronze`, `badge_bronze` (`<:ui_medal_bronze:1577433258247856260>`)                    | Medali juara ketiga perunggu cel-shaded    |
| `music_headphones`       |   🎧    | `music_headphones`, `musicListener`, `audio_stereo` (`<:music_headphones:1577433242586325139>`) | Headphone audio stereo cel-shaded          |
| `music_autoplay`         |   ♾️    | `musicAutoplay` (`<:music_autoplay:1577488598641545317>`)                                       | Tombol autoplay musik berkelanjutan        |
| `music_filter`           |   🎛️    | `filter`, `music_filter`, `music_equalizer` (`<:music_filter:1577488610985382028>`)             | Tombol filter DSP & equalizer musik        |
| `music_loop`             |   🔁    | `musicLoop` (`<:music_loop:1577488616408617060>`)                                               | Tombol pengulangan lagu / antrean          |
| `music_lyrics`           |   📜    | `musicLyrics`, `soundboard`, `music_hq` (`<:music_lyrics:1577488622712782878>`)                 | Tombol lirik lagu & studio audio           |
| `music_playpause`        |   ⏯️    | `musicPlayPause` (`<:music_playpause:1577488627632705698>`)                                     | Tombol putar / jeda pemutar musik          |
| `music_shuffle`          |   🔀    | `musicShuffle` (`<:music_shuffle:1577488632225202259>`)                                         | Tombol acak urutan antrean musik           |
| `music_stop`             |   ⏹️    | `musicStop` (`<:music_stop:1577488637233209424>`)                                               | Tombol hentikan pemutar musik              |
| `music_vol_down`         |   🔉    | `musicVolDown` (`<:music_vol_down:1577488642048401639>`)                                        | Tombol turunkan volume pemutar             |
| `music_vol_up`           |   🔊    | `musicVolUp` (`<:music_vol_up:1577488646934896785>`)                                            | Tombol naikkan volume pemutar              |
| `nav_first`              |   ⏮️    | `nav_first` (`<:nav_first:1577488652521447474>`)                                                | Tombol navigasi halaman pertama            |
| `nav_last`               |   ⏭️    | `nav_last` (`<:nav_last:1577488675116290188>`)                                                  | Tombol navigasi halaman terakhir           |
| `nav_next`               |   ▶️    | `nav_next` (`<:nav_next:1577488680203845672>`)                                                  | Tombol navigasi halaman berikutnya         |
| `nav_prev`               |   ◀️    | `nav_prev` (`<:nav_prev:1577488685182615592>`)                                                  | Tombol navigasi halaman sebelumnya         |
| `voice_hide`             |   🙈    | `voice_hide`, `hide` (`<:voice_hide:1577488700202557520>`)                                      | Tombol sembunyikan channel TempVoice       |
| `voice_stage`            |   🎙️    | `voice_stage`, `stage`, `waiting`, `musicArtist` (`<:voice_stage:1577488705957138442>`)         | Ikon stage & ruang tunggu TempVoice        |
| `voice_unhide`           |   👁️    | `voice_unhide`, `unhide` (`<:voice_unhide:1577488710919004242>`)                                | Tombol tampilkan kembali channel TempVoice |

---

## 4. Cara Mengunggah & Memasang ID Emoji ke Bot

1. Buka folder `assets/emojis/naura_custom/` lalu unggah seluruh berkas `.png`/`.gif` (`128x128`, `< 256 KB`) ke **Discord Developer Portal -> Application Emojis** (atau ke Server Discord tujuan dengan nama sama persis).
2. Di Discord chat, ketik `\:nama_emoji:` lalu tekan Enter untuk menyalin format ID (`<:nama_emoji:123456789012345678>` atau `<a:nama_emoji:123456789012345678>`).
3. Tempelkan tag tersebut ke [src/config/ui/customEmojis.js](file:///d:/Naura%20Hoshino%20V2/src/config/ui/customEmojis.js) pada bagian `customEmojis` (untuk 67 emoji utama) atau `unicodeReplacementEmojis` (untuk 136 emoji pengganti Unicode).
4. Apabila ada slot yang belum memiliki tag ID numerik valid, `resolveSlot()` dan `getCustomEmoji()` otomatis menampilkan emoji Unicode bawaan agar pesan bot tetap rapi.

> **Pengecualian Wajib Tetap Unicode (Tidak Perlu Diubah ke Custom Emoji):**
>
> - Footer container & `authorName` (`container.footers.*` di `assets/language/*.json`): Discord tidak merender custom emoji di footer/author dan `NauraContainerBuilder.js` membersihkan tag `<:...:id>` secara otomatis.
> - Status Discord Presence (`src/config/bot-activity.js`): aktivitas status bot hanya mendukung Unicode standar.
> - Ikon flavor item katalog panjang (`src/survival/data/items_catalog.js`) tetap menggunakan Unicode agar hemat slot kuota emoji, kecuali 32 ikon utama toko & pasar (Batch 5) dan 9 ikon minigame `/naura play` (Batch 6) yang memakai emoji objek Canva selaras di `assets/emojis/naura_custom/` (total aktif: 318 key = 67 inti + 251 unicodeReplacement, plus 3 currency gems = 321 ID Application Emoji Discord).

### Batch 5: Survival Shop & Market Item Icons (32 Emoji Canva)

| Key                  | Tag Discord                                 | Fallback | File                                                |
| :------------------- | :------------------------------------------ | :------- | :-------------------------------------------------- |
| `shop_coconut_water` | `<:shop_coconut_water:1578219459204882624>` | `🥥`     | `assets/emojis/naura_custom/shop_coconut_water.png` |
| `shop_nasi_bungkus`  | `<:shop_nasi_bungkus:1578219549357244436>`  | `🍙`     | `assets/emojis/naura_custom/shop_nasi_bungkus.png`  |
| `shop_grilled_corn`  | `<:shop_grilled_corn:1578219492574494885>`  | `🌽`     | `assets/emojis/naura_custom/shop_grilled_corn.png`  |
| `shop_potato`        | `<:shop_potato:1578219563714220085>`        | `🥔`     | `assets/emojis/naura_custom/shop_potato.png`        |
| `shop_ramen`         | `<:shop_ramen:1578219569724526812>`         | `🍜`     | `assets/emojis/naura_custom/shop_ramen.png`         |
| `shop_stew`          | `<:shop_stew:1578219585239515297>`          | `🍲`     | `assets/emojis/naura_custom/shop_stew.png`          |
| `shop_roasted_meat`  | `<:shop_roasted_meat:1578219574636056599>`  | `🍢`     | `assets/emojis/naura_custom/shop_roasted_meat.png`  |
| `shop_honey`         | `<:shop_honey:1578219520068296804>`         | `🍯`     | `assets/emojis/naura_custom/shop_honey.png`         |
| `shop_boba_tea`      | `<:shop_boba_tea:1578219444818157708>`      | `🧋`     | `assets/emojis/naura_custom/shop_boba_tea.png`      |
| `shop_herbal_tea`    | `<:shop_herbal_tea:1578219510064742543>`    | `🍵`     | `assets/emojis/naura_custom/shop_herbal_tea.png`    |
| `shop_ginger_milk`   | `<:shop_ginger_milk:1578219477357695133>`   | `☕`     | `assets/emojis/naura_custom/shop_ginger_milk.png`   |
| `shop_elixir`        | `<:shop_elixir:1578219472546824325>`        | `🧪`     | `assets/emojis/naura_custom/shop_elixir.png`        |
| `shop_herbal_salve`  | `<:shop_herbal_salve:1578219505333698610>`  | `🧴`     | `assets/emojis/naura_custom/shop_herbal_salve.png`  |
| `shop_wild_berry`    | `<:shop_wild_berry:1578219603623018628>`    | `🫐`     | `assets/emojis/naura_custom/shop_wild_berry.png`    |
| `shop_seed_bag`      | `<:shop_seed_bag:1578219580265070723>`      | `🌾`     | `assets/emojis/naura_custom/shop_seed_bag.png`      |
| `shop_pet_bone`      | `<:shop_pet_bone:1578219559138103387>`      | `🦴`     | `assets/emojis/naura_custom/shop_pet_bone.png`      |
| `shop_copper_ore`    | `<:shop_copper_ore:1578219463189209111>`    | `🪨`     | `assets/emojis/naura_custom/shop_copper_ore.png`    |
| `shop_metal_ingot`   | `<:shop_metal_ingot:1578219544110047373>`   | `🧱`     | `assets/emojis/naura_custom/shop_metal_ingot.png`   |
| `shop_coal`          | `<:shop_coal:1578219454377238640>`          | `🪨`     | `assets/emojis/naura_custom/shop_coal.png`          |
| `shop_crystal`       | `<:shop_crystal:1578219468037947512>`       | `💎`     | `assets/emojis/naura_custom/shop_crystal.png`       |
| `shop_leather`       | `<:shop_leather:1578219531480993933>`       | `🟫`     | `assets/emojis/naura_custom/shop_leather.png`       |
| `shop_pearl`         | `<:shop_pearl:1578219554277036164>`         | `🦪`     | `assets/emojis/naura_custom/shop_pearl.png`         |
| `shop_hoe`           | `<:shop_hoe:1578219515014021202>`           | `⚒️`     | `assets/emojis/naura_custom/shop_hoe.png`           |
| `shop_watering_can`  | `<:shop_watering_can:1578219599340503141>`  | `🚿`     | `assets/emojis/naura_custom/shop_watering_can.png`  |
| `shop_helmet`        | `<:shop_helmet:1578219498857832518>`        | `🪖`     | `assets/emojis/naura_custom/shop_helmet.png`        |
| `shop_armor`         | `<:shop_armor:1578219440212803694>`         | `🦺`     | `assets/emojis/naura_custom/shop_armor.png`         |
| `shop_boots`         | `<:shop_boots:1578219449750659133>`         | `🥾`     | `assets/emojis/naura_custom/shop_boots.png`         |
| `shop_trident`       | `<:shop_trident:1578219590444388533>`       | `🔱`     | `assets/emojis/naura_custom/shop_trident.png`       |
| `shop_gloves`        | `<:shop_gloves:1578219482793517227>`        | `🧤`     | `assets/emojis/naura_custom/shop_gloves.png`        |
| `shop_lantern`       | `<:shop_lantern:1578219524732231801>`       | `🏮`     | `assets/emojis/naura_custom/shop_lantern.png`       |
| `shop_golden_key`    | `<:shop_golden_key:1578219487616958524>`    | `🗝️`     | `assets/emojis/naura_custom/shop_golden_key.png`    |
| `shop_voucher`       | `<:shop_voucher:1578219594894680164>`       | `🎟️`     | `assets/emojis/naura_custom/shop_voucher.png`       |

### Batch 6: Minigame & UI Icons (10 Emoji Canva: 9 Arcade + ui_wave)

| Key                | Tag Discord                               | Fallback | File                                              |
| :----------------- | :---------------------------------------- | :------- | :------------------------------------------------ |
| `arcade_cup`       | `<:arcade_cup:1579324113258815510>`       | `🥛`     | `assets/emojis/naura_custom/arcade_cup.png`       |
| `arcade_fist`      | `<:arcade_fist:1579324118094975057>`      | `✊`     | `assets/emojis/naura_custom/arcade_fist.png`      |
| `arcade_race`      | `<:arcade_race:1579324122909905146>`      | `🏎️`     | `assets/emojis/naura_custom/arcade_race.png`      |
| `arcade_toygun`    | `<:arcade_toygun:1579324127335022622>`    | `🔫`     | `assets/emojis/naura_custom/arcade_toygun.png`    |
| `arcade_scissors`  | `<:arcade_scissors:1579324131508359208>`  | `✂️`     | `assets/emojis/naura_custom/arcade_scissors.png`  |
| `arcade_tictactoe` | `<:arcade_tictactoe:1579324135790612631>` | `⭕`     | `assets/emojis/naura_custom/arcade_tictactoe.png` |
| `arcade_wordle`    | `<:arcade_wordle:1579324140123586685>`    | `🟩`     | `assets/emojis/naura_custom/arcade_wordle.png`    |
| `arcade_elephant`  | `<:arcade_elephant:1579324144351445022>`  | `🐘`     | `assets/emojis/naura_custom/arcade_elephant.png`  |
| `arcade_ant`       | `<:arcade_ant:1579324148222529659>`       | `🐜`     | `assets/emojis/naura_custom/arcade_ant.png`       |
| `ui_wave`          | `<:ui_wave:1579335904571691031>`          | `👋`     | `assets/emojis/naura_custom/ui_wave.png`          |

### Batch 7 / V4: Canva Pure-Object UI & Survival Icons (16 Emoji Canva)

| Key                | Tag Discord                               | Fallback | File                                          |
| :----------------- | :---------------------------------------- | :------- | :-------------------------------------------- |
| `rpg_basket`       | `<:rpg_basket:1582956636279017566>`       | `🧺`     | `assets/emojis/v4_canva/rpg_basket.png`       |
| `rpg_market_stall` | `<:rpg_market_stall:1582956641857306785>` | `🏪`     | `assets/emojis/v4_canva/rpg_market_stall.png` |
| `ui_compass`       | `<:ui_compass:1582956646995464213>`       | `🧭`     | `assets/emojis/v4_canva/ui_compass.png`       |
| `rpg_rest`         | `<:rpg_rest:1582956652154323015>`         | `💤`     | `assets/emojis/v4_canva/rpg_rest.png`         |
| `ui_vote`          | `<:ui_vote:1582956657145684028>`          | `🗳️`     | `assets/emojis/v4_canva/ui_vote.png`          |
| `ui_door`          | `<:ui_door:1582956662266925178>`          | `🚪`     | `assets/emojis/v4_canva/ui_door.png`          |
| `ui_folder`        | `<:ui_folder:1582956668159922327>`        | `📁`     | `assets/emojis/v4_canva/ui_folder.png`        |
| `ui_tag`           | `<:ui_tag:1582956674359238726>`           | `🏷️`     | `assets/emojis/v4_canva/ui_tag.png`           |
| `ui_stop_sign`     | `<:ui_stop_sign:1582956679811825665>`     | `🛑`     | `assets/emojis/v4_canva/ui_stop_sign.png`     |
| `rpg_clinic`       | `<:rpg_clinic:1582956686774374410>`       | `🚑`     | `assets/emojis/v4_canva/rpg_clinic.png`       |
| `rpg_anchor`       | `<:rpg_anchor:1582956692172312667>`       | `⚓`     | `assets/emojis/v4_canva/rpg_anchor.png`       |
| `rpg_dragon`       | `<:rpg_dragon:1582956698153525374>`       | `🐉`     | `assets/emojis/v4_canva/rpg_dragon.png`       |
| `rpg_mushroom`     | `<:rpg_mushroom:1582956703685812234>`     | `🍄`     | `assets/emojis/v4_canva/rpg_mushroom.png`     |
| `ui_galaxy`        | `<:ui_galaxy:1582956708827758713>`        | `🌌`     | `assets/emojis/v4_canva/ui_galaxy.png`        |
| `life_cake`        | `<:life_cake:1582956715199045704>`        | `🎂`     | `assets/emojis/v4_canva/life_cake.png`        |
| `ui_radio`         | `<:ui_radio:1582956720295125103>`         | `📻`     | `assets/emojis/v4_canva/ui_radio.png`         |

Total aktif: `341` key di `customEmojis.js` (`67` inti + `274` unicodeReplacement = `344` ID Discord termasuk 3 currency legacy).

| Key                | Tag Discord                               | Fallback | File                                           |
| :----------------- | :---------------------------------------- | :------- | :--------------------------------------------- |
| `rpg_basket`       | `<:rpg_basket:1582956636279017566>`       | `🧺`     | `assets/emojis/v4_canva/rpg_basket.png`        |
| `rpg_market_stall` | `<:rpg_market_stall:1582956641857306785>` | `🏪`     | `assets/emojis/v4_canva/rpg_market_stall.png`  |
| `ui_compass`       | `<:ui_compass:1582956646995464213>`       | `🧭`     | `assets/emojis/v4_canva/ui_compass.png`        |
| `rpg_rest`         | `<:rpg_rest:1582956652154323015>`         | `💤`     | `assets/emojis/v4_canva/rpg_rest.png`          |
| `ui_vote`          | `<:ui_vote:1582956657145684028>`          | `🗳️`     | `assets/emojis/v4_canva/ui_vote.png`           |
| `ui_door`          | `<:ui_door:1582956662266925178>`          | `🚪`     | `assets/emojis/v4_canva/ui_door.png`           |
| `ui_folder`        | `<:ui_folder:1582956668159922327>`        | `📁`     | `assets/emojis/v4_canva/ui_folder.png`         |
| `ui_tag`           | `<:ui_tag:1582956674359238726>`           | `🏷️`     | `assets/emojis/v4_canva/ui_tag.png`            |
| `ui_stop_sign`     | `<:ui_stop_sign:1582956679811825665>`     | `🛑`     | `assets/emojis/v4_canva/ui_stop_sign.png`      |
| `rpg_clinic`       | `<:rpg_clinic:1582956686774374410>`       | `🚑`     | `assets/emojis/v4_canva/rpg_clinic.png`        |
| `rpg_anchor`       | `<:rpg_anchor:1582956692172312667>`       | `⚓`     | `assets/emojis/v4_canva/rpg_anchor.png`        |
| `rpg_dragon`       | `<:rpg_dragon:1582956698153525374>`       | `🐉`     | `assets/emojis/v4_canva/rpg_dragon.png`        |
| `rpg_mushroom`     | `<:rpg_mushroom:1582956703685812234>`     | `🍄`     | `assets/emojis/v4_canva/rpg_mushroom.png`      |
| `ui_galaxy`        | `<:ui_galaxy:1582956708827758713>`        | `🌌`     | `assets/emojis/v4_canva/ui_galaxy.png`         |
| `life_cake`        | `<:life_cake:1582956715199045704>`        | `🎂`     | `assets/emojis/v4_canva/life_cake.png`         |
| `ui_radio`         | `<:ui_radio:1582956720295125103>`         | `📻`     | `assets/emojis/v4_canva/ui_radio.png`          |

Total aktif: `341` key di `customEmojis.js` (`67` inti + `274` unicodeReplacement = `344` ID Discord termasuk 3 currency legacy).
