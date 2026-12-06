// Story Script Template - Prologue Chapter
// Format ini digunakan untuk mendefinisikan scene VN

module.exports = {
  chapterId: "prologue",
  order: 0,
  arc: 1,
  arcName: "Fajar di Lembah Permata",
  region: "Desa Sukamaju",
  title: "Awal Perjalanan",
  summary:
    "Tiba di Desa Sukamaju, bertemu Ningsih dan Pak Kades Tirto, serta mendaftar sebagai warga baru.",
  startScene: "start",
  nextChapter: "chapter1",
  scenes: {
    start: {
      id: "start",
      title: "Tiba di Desa Sukamaju",
      location: "Gerbang Desa Sukamaju",
      background: "desa_pagi",
      character: "ningsih",
      emotion: "surprised",
      stage: [
        {
          id: "ningsih",
          name: "Ningsih",
          emotion: "surprised",
          speaking: true,
          position: "center",
        },
      ],
      music: "peaceful_morning",
      dialog: [
        {
          speaker: "Narrator",
          text: "Pagi itu, matahari menyinari Desa Sukamaju dengan hangat. Angin sepoi-sepoi membawa aroma tanah basah dan bunga liar.",
          emotion: null,
        },
        {
          speaker: "Narrator",
          text: "Kamu melangkah masuk ke desa untuk pertama kalinya, membawa tas ransel berisi perlengkapan sederhana dan harapan baru.",
          emotion: null,
        },
        {
          speaker: "???",
          text: "Hei! Hati-hati!",
          emotion: "surprised",
          character: "ningsih",
        },
      ],
      choices: [
        {
          label: "Menoleh ke belakang",
          nextScene: "meet_ningsih_careful",
          effects: {
            affection_ningsih: +1,
            flag: "prologue_turned_around",
          },
        },
        {
          label: "Berhenti berjalan",
          nextScene: "meet_ningsih_stop",
          effects: {
            affection_ningsih: +1,
            flag: "prologue_stopped_safely",
          },
        },
      ],
    },

    meet_ningsih_careful: {
      id: "meet_ningsih_careful",
      title: "Pertemuan di Jalan Kebun",
      location: "Jalan Kebun Sukamaju",
      background: "event_first_meet_ningsih",
      character: "ningsih",
      emotion: "happy",
      stage: [],
      music: "gentle_encounter",
      dialog: [
        {
          speaker: "Narrator",
          text: "Kamu menoleh dan melihat seorang gadis berlari kecil membawakan keranjang penuh sayuran.",
          emotion: null,
        },
        {
          speaker: "Ningsih",
          text: "Maaf, maaf! Aku hampir menabrakmu. Kamu tidak apa-apa?",
          emotion: "worried",
          character: "ningsih",
        },
        {
          speaker: "Ningsih",
          text: "Oh... kamu wajah baru ya? Aku Ningsih. Selamat datang di Desa Sukamaju!",
          emotion: "happy",
          character: "ningsih",
        },
      ],
      choices: [
        {
          label: '"Aku baik-baik saja. Terima kasih."',
          nextScene: "ningsih_intro_polite",
          effects: { affection_ningsih: +2, flag: "ningsih_polite_greeting" },
        },
        {
          label: '"Tidak apa-apa. Kamu siapa?"',
          nextScene: "ningsih_intro_curious",
          effects: { affection_ningsih: +1, flag: "ningsih_curious_greeting" },
        },
      ],
    },

    meet_ningsih_stop: {
      id: "meet_ningsih_stop",
      title: "Pertemuan di Jalan Kebun",
      location: "Jalan Kebun Sukamaju",
      background: "desa_sukamaju/kebun_morning",
      character: "ningsih",
      emotion: "relieved",
      stage: [
        {
          id: "ningsih",
          name: "Ningsih",
          emotion: "relieved",
          speaking: true,
          position: "center",
        },
      ],
      music: "gentle_encounter",
      dialog: [
        {
          speaker: "Narrator",
          text: "Kamu berhenti tepat waktu. Seorang gadis dengan keranjang sayuran hampir menabrakmu.",
          emotion: null,
        },
        {
          speaker: "Ningsih",
          text: "Wah! Hampir saja! Terima kasih sudah berhenti.",
          emotion: "relieved",
          character: "ningsih",
        },
        {
          speaker: "Ningsih",
          text: "Aku Ningsih. Kamu pasti pendatang baru ya? Jarang lihat wajah asing di sini.",
          emotion: "curious",
          character: "ningsih",
        },
      ],
      choices: [
        {
          label: '"Ya, aku baru tiba. Namaku [Player]."',
          nextScene: "ningsih_intro_friendly",
          effects: { affection_ningsih: +3, flag: "ningsih_shared_name" },
        },
        {
          label: '"Benar. Ada rekomendasi tempat tinggal?"',
          nextScene: "ningsih_intro_practical",
          effects: { affection_ningsih: +1, flag: "asked_housing" },
        },
      ],
    },

    ningsih_intro_polite: {
      id: "ningsih_intro_polite",
      title: "Petunjuk Menuju Balai Desa",
      location: "Kebun Sayur Ningsih",
      background: "desa_sukamaju/kebun_morning",
      character: "ningsih",
      emotion: "helpful",
      stage: [
        {
          id: "ningsih",
          name: "Ningsih",
          emotion: "helpful",
          speaking: true,
          position: "center",
        },
      ],
      music: "friendly_talk",
      dialog: [
        {
          speaker: "Ningsih",
          text: "Sama-sama! Oh iya, kalau kamu cari Pak Kades, beliau biasanya ada di alun-alun pagi-pagi begini.",
          emotion: "helpful",
          character: "ningsih",
        },
        {
          speaker: "Ningsih",
          text: "Beliau yang mengurus pendaftaran warga baru. Bilang saja Ningsih yang menyuruh, hehe.",
          emotion: "playful",
          character: "ningsih",
        },
      ],
      nextScene: "to_kades",
      autoAdvance: true,
    },

    ningsih_intro_curious: {
      id: "ningsih_intro_curious",
      title: "Kebun Kecil di Ujung Desa",
      location: "Kebun Sayur Ningsih",
      background: "desa_sukamaju/kebun_morning",
      character: "ningsih",
      emotion: "shy",
      stage: [
        {
          id: "ningsih",
          name: "Ningsih",
          emotion: "shy",
          speaking: true,
          position: "center",
        },
      ],
      music: "friendly_talk",
      dialog: [
        {
          speaker: "Ningsih",
          text: "Aku? Aku cuma petani biasa yang suka merawat tanaman. Kebunku ada di ujung desa sana.",
          emotion: "shy",
          character: "ningsih",
        },
        {
          speaker: "Ningsih",
          text: "Kalau kamu butuh sayuran segar, mampir saja ya! Aku selalu punya stok berlebih.",
          emotion: "happy",
          character: "ningsih",
        },
      ],
      nextScene: "to_kades",
      autoAdvance: true,
    },

    ningsih_intro_friendly: {
      id: "ningsih_intro_friendly",
      title: "Perkenalan yang Hangat",
      location: "Kebun Sayur Ningsih",
      background: "desa_sukamaju/kebun_morning",
      character: "ningsih",
      emotion: "blushing",
      stage: [
        {
          id: "ningsih",
          name: "Ningsih",
          emotion: "blushing",
          speaking: true,
          position: "center",
        },
      ],
      music: "warm_welcome",
      dialog: [
        {
          speaker: "Ningsih",
          text: "[Player]... nama yang bagus! Senang berkenalan denganmu.",
          emotion: "blushing",
          character: "ningsih",
        },
        {
          speaker: "Ningsih",
          text: "Dengar, kalau kamu butuh bantuan apa pun, jangan sungkan cari aku ya? Aku mungkin cuma petani, tapi aku tahu banyak tentang desa ini.",
          emotion: "sincere",
          character: "ningsih",
        },
      ],
      effects: { flag: "ningsih_offered_help" },
      nextScene: "to_kades",
      autoAdvance: true,
    },

    ningsih_intro_practical: {
      id: "ningsih_intro_practical",
      title: "Informasi Tempat Tinggal",
      location: "Kebun Sayur Ningsih",
      background: "desa_sukamaju/kebun_morning",
      character: "ningsih",
      emotion: "thinking",
      stage: [
        {
          id: "ningsih",
          name: "Ningsih",
          emotion: "thinking",
          speaking: true,
          position: "center",
        },
      ],
      music: "informative",
      dialog: [
        {
          speaker: "Ningsih",
          text: "Tempat tinggal? Hmm... ada kos-kosan murah di dekat pasar, atau kalau mau yang lebih tenang, coba cek rumah kosong di pinggir desa.",
          emotion: "thinking",
          character: "ningsih",
        },
        {
          speaker: "Ningsih",
          text: "Tapi untuk beli properti, kamu harus bicara sama Pak Kades dulu. Beliau yang urus surat-suratnya.",
          emotion: "helpful",
          character: "ningsih",
        },
      ],
      nextScene: "to_kades",
      autoAdvance: true,
    },

    to_kades: {
      id: "to_kades",
      title: "Alun-Alun & Pak Kades Tirto",
      location: "Alun-Alun Sukamaju",
      background: "desa_sukamaju/warung_morning",
      character: "kades_tirto",
      emotion: "welcoming",
      stage: [
        {
          id: "ningsih",
          name: "Ningsih",
          emotion: "happy",
          speaking: false,
          position: "left",
        },
        {
          id: "kades_tirto",
          name: "Pak Kades Tirto",
          emotion: "welcoming",
          speaking: true,
          position: "right",
        },
      ],
      music: "bustling_market",
      dialog: [
        {
          speaker: "Narrator",
          text: "Kamu berjalan menuju alun-alun desa. Di sana, seorang pria paruh baya dengan batik rapi sedang berbicara dengan beberapa warga.",
          emotion: null,
        },
        {
          speaker: "Narrator",
          text: "Itu pasti Pak Kades Tirto yang dimaksud Ningsih.",
          emotion: null,
        },
        {
          speaker: "Kades Tirto",
          text: "Ah, selamat pagi anak muda! Kamu pasti pendatang baru yang dimaksud Ningsih tadi.",
          emotion: "welcoming",
          character: "kades_tirto",
        },
      ],
      choices: [
        {
          label: '"Benar, Pak. Saya ingin mendaftar jadi warga."',
          nextScene: "registration_formal",
          effects: { respect_kades: +2, flag: "formal_registration" },
        },
        {
          label: '"Iya Pak. Ningsih bilang Bapak bisa bantu."',
          nextScene: "registration_mention_ningsih",
          effects: {
            respect_kades: +1,
            affection_ningsih: +1,
            flag: "mentioned_ningsih_to_kades",
          },
        },
      ],
    },

    registration_formal: {
      id: "registration_formal",
      title: "Pendaftaran Warga Baru",
      location: "Kantor Balai Desa",
      background: "desa_sukamaju/warung_morning",
      character: "kades_tirto",
      emotion: "pleased",
      stage: [
        {
          id: "kades_tirto",
          name: "Pak Kades Tirto",
          emotion: "pleased",
          speaking: true,
          position: "center",
        },
      ],
      music: "official_business",
      dialog: [
        {
          speaker: "Kades Tirto",
          text: "Bagus, bagus! Desa kita selalu terbuka untuk orang-orang yang berniat baik.",
          emotion: "pleased",
          character: "kades_tirto",
        },
        {
          speaker: "Kades Tirto",
          text: "Ikuti saya ke kantor desa. Kita urus administrasinya dulu, lalu saya jelaskan tentang kehidupan di sini.",
          emotion: "fatherly",
          character: "kades_tirto",
        },
      ],
      nextScene: "chapter1_start",
      autoAdvance: true,
    },

    registration_mention_ningsih: {
      id: "registration_mention_ningsih",
      title: "Pendaftaran Warga Baru",
      location: "Kantor Balai Desa",
      background: "desa_sukamaju/warung_morning",
      character: "kades_tirto",
      emotion: "amused",
      stage: [
        {
          id: "ningsih",
          name: "Ningsih",
          emotion: "shy",
          speaking: false,
          position: "left",
        },
        {
          id: "kades_tirto",
          name: "Pak Kades Tirto",
          emotion: "amused",
          speaking: true,
          position: "right",
        },
      ],
      music: "warm_conversation",
      dialog: [
        {
          speaker: "Kades Tirto",
          text: "Haha, Ningsih memang anak baik. Dia selalu ramah pada pendatang baru.",
          emotion: "amused",
          character: "kades_tirto",
        },
        {
          speaker: "Kades Tirto",
          text: "Baiklah, mari kita urus pendaftaranmu. Nanti sore, mampir lagi ya. Saya kenalkan dengan warga-warga lain.",
          emotion: "kind",
          character: "kades_tirto",
        },
      ],
      nextScene: "chapter1_start",
      autoAdvance: true,
    },

    chapter1_start: {
      id: "chapter1_start",
      title: "Warga Baru Desa Sukamaju",
      location: "Desa Sukamaju",
      background: "desa_siang",
      character: "kades_tirto",
      emotion: "wise",
      stage: [
        {
          id: "naura",
          name: "Naura",
          emotion: "happy",
          speaking: false,
          position: "left",
        },
        {
          id: "kades_tirto",
          name: "Pak Kades Tirto",
          emotion: "wise",
          speaking: true,
          position: "right",
        },
      ],
      music: "new_beginning",
      dialog: [
        {
          speaker: "Narrator",
          text: "Setelah menyelesaikan administrasi, kamu resmi menjadi warga Desa Sukamaju.",
          emotion: null,
        },
        {
          speaker: "Narrator",
          text: "Pak Kades memberimu starter pack: sejumlah koin, peralatan dasar, dan peta desa.",
          emotion: null,
        },
        {
          speaker: "Kades Tirto",
          text: "Selamat datang, nak. Ingat, desa ini bukan sekadar tempat tinggal. Ini keluarga.",
          emotion: "wise",
          character: "kades_tirto",
        },
        {
          speaker: "System",
          text: "**PROLOGUE COMPLETE**\n\nChapter 1: Api Tempaan & Kebun Adisha kini terbuka! Lanjutkan perjalananmu bersama warga Desa Sukamaju.",
          emotion: null,
        },
      ],
      end: true,
      nextChapter: "chapter1",
      reward: {
        exp: 50,
        sukamajuCoins: 100,
      },
      onComplete: {
        markCompleted: [
          "prologue_start",
          "prologue_meet_ningsih",
          "prologue_registration",
        ],
        setFlag: { completed_prologue: true },
        unlockNext: "chapter1",
      },
    },
  },
};
