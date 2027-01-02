/**
 * What's new (§10) — written for the person using the app, not for developers: features and fixes in
 * plain words, no technical details (those live in CHANGELOG.md). Both languages in every entry; the
 * page and the bell show the app's language. Indonesian says "kamu", never "Anda".
 *
 * Newest first. **Every release adds an entry** and the first entry's version must equal the app version
 * (a test checks it). Headings: new = something you can do now, improved = works differently or
 * better, fixed = something that was wrong.
 */
export type ReleaseHeading = 'new' | 'improved' | 'fixed';

export interface ReleaseText {
  /** One friendly sentence, also shown in the bell. */
  summary: string;
  sections: { heading: ReleaseHeading; items: string[] }[];
}

export interface ReleaseNotes {
  version: string;
  /** Release date, YYYY-MM-DD. */
  date: string;
  en: ReleaseText;
  id: ReleaseText;
}

export const RELEASE_NOTES: readonly ReleaseNotes[] = [
  {
    version: '0.15.1',
    date: '2027-01-02',
    en: {
      summary: '"Again" now records in the same wallet as the original.',
      sections: [
        {
          heading: 'fixed',
          items: [
            'Repeating a transaction with "Again" always used your main wallet. It now uses the original\'s wallet or card; if that wallet is archived, your main wallet.',
            'Repeating money back stays money back instead of becoming a normal expense.',
            'Copies you already made are not changed. If one landed in the wrong wallet, open it and pick the right wallet.',
          ],
        },
      ],
    },
    id: {
      summary: '"Lagi" kini mencatat di dompet yang sama dengan transaksi aslinya.',
      sections: [
        {
          heading: 'fixed',
          items: [
            'Mengulang transaksi dengan "Lagi" selalu memakai dompet utama. Sekarang memakai dompet atau kartu aslinya; kalau dompet itu sudah diarsipkan, dompet utama.',
            'Uang kembali yang diulang tetap uang kembali, bukan menjadi pengeluaran biasa.',
            'Salinan yang sudah kamu buat tidak berubah. Kalau ada yang masuk ke dompet yang salah, buka transaksinya lalu pilih dompet yang benar.',
          ],
        },
      ],
    },
  },
  {
    version: '0.15.0',
    date: '2026-12-30',
    en: {
      summary: 'Credit cards: spend on the card, pay it off later, and nothing is counted twice.',
      sections: [
        {
          heading: 'new',
          items: [
            'Add a credit card as a wallet, with its statement day, the days until it is due and its limit. What it owes shows as "Owes Rp X", and All wallets shows money minus what your cards owe.',
            'Paying the card is a move from your main wallet, not spending: the purchases on the card were counted already.',
            'Each card has its own screen: what it owes, the statement to pay and its due day, this cycle so far, and your installments.',
            'Bills paid with the card are recorded by themselves on their due day, with Undo and a message in the bell.',
            'Installments: give the price and the number of months, and each month counts its part.',
            'Match the statement: type the total the bank printed, and TangTu tells you whether it fits. A real difference (a fee, the exchange rate) is recorded in "Card difference".',
            'Mark an expense as money back (a refund): it lowers that category\'s spending instead of counting as income.',
            'Debt already on the card when you add it is counted as spending when you pay it, as before; once it is paid, you can archive its old category.',
          ],
        },
        {
          heading: 'improved',
          items: ['Tagihan shows "Pay the card" on the card\'s due day, and the main wallet\'s "left" keeps that money aside.'],
        },
        {
          heading: 'fixed',
          items: [
            '"Month starts on" now has a 31, for the end of the month. If you picked 30 for that, choose 31 or "Last day of the month": 30 starts a day early in months with 31 days.',
          ],
        },
      ],
    },
    id: {
      summary: 'Kartu kredit: belanja pakai kartu, bayar belakangan, dan tidak ada yang terhitung dua kali.',
      sections: [
        {
          heading: 'new',
          items: [
            'Tambahkan kartu kredit sebagai dompet, dengan tanggal cetak tagihan, jumlah hari sampai jatuh tempo, dan limitnya. Utangnya tampil sebagai "Utang Rp X", dan Semua dompet menampilkan uangmu dikurangi utang kartu.',
            'Membayar kartu adalah pindah uang dari dompet utama, bukan pengeluaran: belanja di kartu sudah terhitung sebelumnya.',
            'Setiap kartu punya halaman sendiri: utangnya, tagihan yang harus dibayar beserta jatuh temponya, siklus berjalan, dan cicilanmu.',
            'Tagihan yang dibayar pakai kartu tercatat sendiri di hari jatuh temponya, bisa dibatalkan, dan ada pesannya di lonceng.',
            'Cicilan: isi harga dan jumlah bulan, lalu tiap bulan menghitung bagiannya.',
            'Cocokkan tagihan: ketik total yang dicetak bank, dan TangTu memberi tahu apakah sudah pas. Selisih sungguhan (biaya, kurs) dicatat di "Selisih kartu".',
            'Tandai pengeluaran sebagai uang kembali (refund): pengeluaran kategorinya berkurang, bukan dihitung sebagai pemasukan.',
            'Utang yang sudah ada di kartu saat kamu menambahkannya tetap dihitung sebagai pengeluaran saat kamu bayar, seperti dulu; setelah lunas, kamu bisa mengarsipkan kategori lamanya.',
          ],
        },
        {
          heading: 'improved',
          items: ['Tagihan menampilkan "Bayar kartu" di hari jatuh tempo kartu, dan "sisa" dompet utama menyisihkan uang itu.'],
        },
        {
          heading: 'fixed',
          items: [
            '"Bulan mulai tanggal" kini punya pilihan 31, untuk akhir bulan. Kalau kamu memilih 30 untuk itu, ganti ke 31 atau "Tanggal terakhir tiap bulan": 30 mulai sehari lebih cepat di bulan yang punya 31 hari.',
          ],
        },
      ],
    },
  },
  {
    version: '0.14.6',
    date: '2026-12-18',
    en: {
      summary: 'On the web, buttons and rows now react when you point at them.',
      sections: [
        {
          heading: 'improved',
          items: ['On the web version, rows, buttons and pills get a slightly darker background when the mouse is over them. Nothing changes on your phone.'],
        },
      ],
    },
    id: {
      summary: 'Di versi web, tombol dan baris kini bereaksi saat ditunjuk.',
      sections: [
        {
          heading: 'improved',
          items: ['Di versi web, baris, tombol, dan pill mendapat latar yang sedikit lebih gelap saat kursor ada di atasnya. Di HP tidak ada yang berubah.'],
        },
      ],
    },
  },
  {
    version: '0.14.5',
    date: '2026-12-18',
    en: {
      summary: 'Calmer colours in Settings and What\'s new.',
      sections: [
        {
          heading: 'improved',
          items: [
            'In Settings, the current value of a row (language, theme, start day) is now quiet grey, so only money has its own colour.',
            "What's new marks every section with the same colour instead of three.",
          ],
        },
      ],
    },
    id: {
      summary: 'Warna yang lebih tenang di Pengaturan dan Yang baru.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Di Pengaturan, nilai tiap baris (bahasa, tema, tanggal mulai) kini abu-abu yang tenang, jadi hanya uang yang punya warna sendiri.',
            'Yang baru menandai setiap bagian dengan satu warna yang sama, bukan tiga.',
          ],
        },
      ],
    },
  },
  {
    version: '0.14.4',
    date: '2026-12-18',
    en: {
      summary: 'Clearer titles on the Charts cards and on the Home summary.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Each card on Charts now has a bold title that leads, with a quieter line under it.',
            'On Home, Balance, Spent and Income are a little bolder and easier to read.',
          ],
        },
      ],
    },
    id: {
      summary: 'Judul yang lebih jelas di kartu Grafik dan di ringkasan Beranda.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Setiap kartu di Grafik kini punya judul tebal yang memimpin, dengan satu baris yang lebih tenang di bawahnya.',
            'Di Beranda, Saldo, Keluar, dan Masuk sedikit lebih tebal dan lebih mudah dibaca.',
          ],
        },
      ],
    },
  },
  {
    version: '0.14.3',
    date: '2026-12-18',
    en: {
      summary: 'Every tap now responds the same way.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Buttons, rows, cards and links now react to a touch the same way: they shrink a little, or their background gets a step darker, instead of fading out. Faded now only means unavailable.',
          ],
        },
      ],
    },
    id: {
      summary: 'Setiap ketukan kini terasa sama.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Tombol, baris, kartu, dan tautan kini bereaksi sama saat disentuh: mengecil sedikit, atau latarnya jadi selangkah lebih gelap, tidak lagi memudar. Memudar kini hanya berarti tidak tersedia.',
          ],
        },
      ],
    },
  },
  {
    version: '0.14.2',
    date: '2026-12-18',
    en: {
      summary: 'Round buttons all look and feel the same, and the top row of Home lines up.',
      sections: [
        {
          heading: 'improved',
          items: [
            'The round buttons (month arrows, bell, settings, share, steppers) now share one size and one look when pressed, and are easy to tap.',
            "On Home, the eye and Details now match the wallet button's height, so the first row of the summary lines up.",
          ],
        },
      ],
    },
    id: {
      summary: 'Tombol-tombol bulat kini sama semua, dan baris atas Beranda jadi rata.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Tombol bulat (panah bulan, lonceng, pengaturan, bagikan, tombol tambah-kurang) kini sama ukuran dan sama tampilannya saat ditekan, dan mudah diketuk.',
            'Di Beranda, tombol mata dan Detail kini setinggi tombol dompet, jadi baris pertama ringkasan terlihat rata.',
          ],
        },
      ],
    },
  },
  {
    version: '0.14.1',
    date: '2026-12-15',
    en: {
      summary: 'A calmer message at the top, a clearer calendar, and one + button to add.',
      sections: [
        {
          heading: 'improved',
          items: [
            'The message after you save, delete or archive is now a small capsule at the top with a ring counting down to Undo. Hold it to keep it, push it up to close it.',
            'Patungan and Bills now have the same round + button as Home, at the bottom right.',
            'Home, Charts, Patungan and Bills show soft placeholders while they load, and Patungan and Bills refresh when you pull down.',
            'A search with no results offers to search all time or every category.',
            'A sheet closes when you drag its handle down.',
            'Text fields, buttons and small chips are easier to see and to tap, and larger text no longer cuts button labels.',
            'Screen readers: titles are announced as headings and a transaction offers Again, Edit and Delete as actions.',
          ],
        },
        {
          heading: 'fixed',
          items: [
            'The bill calendar shows every day as its own square, so the days no longer run together, and the logos are bigger.',
          ],
        },
      ],
    },
    id: {
      summary: 'Pesan yang lebih tenang di atas, kalender yang lebih jelas, dan satu tombol + untuk menambah.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Pesan setelah kamu menyimpan, menghapus atau mengarsipkan kini berupa kapsul kecil di atas dengan cincin hitung mundur untuk Batalkan. Tahan untuk menyimpannya, dorong ke atas untuk menutup.',
            'Patungan dan Tagihan kini punya tombol + bulat yang sama dengan Beranda, di kanan bawah.',
            'Beranda, Grafik, Patungan dan Tagihan menampilkan placeholder lembut saat memuat, dan Patungan serta Tagihan menyegarkan saat ditarik ke bawah.',
            'Pencarian tanpa hasil menawarkan cari di semua waktu atau semua kategori.',
            'Lembar tertutup saat gagangnya diseret ke bawah.',
            'Kolom teks, tombol dan chip kecil lebih mudah dilihat dan diketuk, dan teks besar tidak lagi memotong tulisan tombol.',
            'Pembaca layar: judul dibacakan sebagai heading dan sebuah transaksi menawarkan Lagi, Ubah dan Hapus sebagai aksi.',
          ],
        },
        {
          heading: 'fixed',
          items: [
            'Kalender tagihan menampilkan setiap hari sebagai kotak sendiri, jadi hari-harinya tidak lagi menyatu, dan logonya lebih besar.',
          ],
        },
      ],
    },
  },
  {
    version: '0.14.0',
    date: '2026-12-15',
    en: {
      summary: 'A new Bills tab: every bill on a calendar, paid with one tap.',
      sections: [
        {
          heading: 'new',
          items: [
            'Bills: add what you pay regularly (rent, internet, streaming), weekly, every 2 weeks, monthly or yearly, and see each one on a calendar of your period, with its logo.',
            'Tap a day to see its bills. Pay records the expense in one go, and you can undo it.',
            'A shared subscription can show in Bills too: turn on Show in Bills in its editor.',
          ],
        },
        {
          heading: 'improved',
          items: [
            "What's left on Home now counts the bills you haven't paid yet this period, and says how much.",
            'Backups keep your bills.',
          ],
        },
      ],
    },
    id: {
      summary: 'Tab baru Tagihan: semua tagihan di kalender, dibayar dengan sekali ketuk.',
      sections: [
        {
          heading: 'new',
          items: [
            'Tagihan: tambahkan yang rutin kamu bayar (kos, internet, streaming), mingguan, tiap 2 minggu, bulanan atau tahunan, dan lihat semuanya di kalender periodemu, lengkap dengan logonya.',
            'Ketuk satu hari untuk lihat tagihannya. Bayar langsung mencatat pengeluarannya, dan bisa dibatalkan.',
            'Patungan juga bisa muncul di Tagihan: nyalakan Tampilkan di Tagihan di editornya.',
          ],
        },
        {
          heading: 'improved',
          items: ['Sisa di Beranda sekarang sudah dikurangi tagihan yang belum kamu bayar di periode ini, dan menyebut jumlahnya.', 'Backup ikut menyimpan tagihanmu.'],
        },
      ],
    },
  },
  {
    version: '0.13.0',
    date: '2026-12-13',
    en: {
      summary: 'Backups are kept in your Database now, and you pick which one to restore.',
      sections: [
        {
          heading: 'new',
          items: [
            'Settings, Backup: back up to your Database with one button, and see every backup you have, newest first. Pick one to restore it, save it as a JSON file or delete it.',
            'TangTu also makes a backup by itself every 2 weeks, and keeps each backup for 60 days.',
            'Before a restore you see what changes: what you have now, what you will have after, and what will be gone. Your current data is backed up first, so you can go back.',
          ],
        },
        {
          heading: 'improved',
          items: ['A JSON file is still there for a copy you keep yourself: Backup, Use a JSON file.'],
        },
      ],
    },
    id: {
      summary: 'Backup sekarang disimpan di Database kamu, dan kamu bisa pilih backup mana yang dipulihkan.',
      sections: [
        {
          heading: 'new',
          items: [
            'Pengaturan, Backup: backup ke Database cukup dengan satu tombol, dan lihat semua backup kamu, dari yang terbaru. Pilih satu untuk dipulihkan, disimpan sebagai file JSON, atau dihapus.',
            'TangTu juga bikin backup sendiri tiap 2 minggu, dan tiap backup disimpan 60 hari.',
            'Sebelum memulihkan, kamu lihat dulu apa yang berubah: data sekarang, data sesudahnya, dan yang bakal hilang. Data kamu yang sekarang dibackup dulu, jadi bisa balik lagi.',
          ],
        },
        {
          heading: 'improved',
          items: ['File JSON tetap ada untuk salinan yang kamu pegang sendiri: Backup, Pakai file JSON.'],
        },
      ],
    },
  },
  {
    version: '0.12.0',
    date: '2026-12-13',
    en: {
      summary: 'Send a shared subscription\u2019s bill as a picture, to the whole group or to one member.',
      sections: [
        {
          heading: 'new',
          items: [
            'Shared: the Send the bill to the group button under the totals makes one picture for the whole group, with every member, the months they still owe and what is still to collect. Send it to your WhatsApp group, or anywhere else.',
            'Each member has their own share button too: a picture just for them, with what they owe, their latest months and their next bill.',
            'You see the picture before you send it. It is made on your phone and goes only to the app you pick.',
          ],
        },
      ],
    },
    id: {
      summary: 'Kirim tagihan patungan sebagai gambar, ke seluruh grup atau ke satu anggota.',
      sections: [
        {
          heading: 'new',
          items: [
            'Patungan: tombol Kirim tagihan ke grup di bawah total membuat satu gambar untuk seluruh grup, berisi semua anggota, bulan yang belum dibayar, dan total yang belum terkumpul. Kirim ke grup WhatsApp kamu, atau ke mana saja.',
            'Setiap anggota juga punya tombol bagikan sendiri: gambar khusus untuk dia, berisi yang belum dibayar, bulan-bulan terakhirnya, dan tagihan berikutnya.',
            'Kamu bisa melihat gambarnya sebelum dikirim. Gambarnya dibuat di HP kamu dan hanya dikirim ke aplikasi yang kamu pilih.',
          ],
        },
      ],
    },
  },
  {
    version: '0.11.2',
    date: '2026-12-13',
    en: {
      summary: 'A tidier moment when a screen opens.',
      sections: [
        {
          heading: 'fixed',
          items: [
            'In the web app, opening a shared subscription, a category or a day no longer flashes a technical name in the title bar for a moment before the real title appears.',
          ],
        },
      ],
    },
    id: {
      summary: 'Saat layar dibuka, tampilannya lebih rapi.',
      sections: [
        {
          heading: 'fixed',
          items: [
            'Di aplikasi web, membuka satu Patungan, satu kategori, atau satu hari nggak lagi memunculkan nama teknis sekilas di bilah judul sebelum judul yang benar muncul.',
          ],
        },
      ],
    },
  },
  {
    version: '0.11.1',
    date: '2026-12-13',
    en: {
      summary: 'Set which month a member started owing, and the keyboard stops covering fields.',
      sections: [
        {
          heading: 'new',
          items: [
            'Shared subscriptions: pick the month billing starts for each member. If someone already owes two months, choose the first month they haven\u2019t paid and everything from there counts as owed.',
            'More service logos: 36 added (Apple Music, YouTube Music, Notion, Dropbox, Telegram, Discord and many more), 41 in all.',
          ],
        },
        {
          heading: 'fixed',
          items: ['On the iPhone, the keyboard no longer covers other fields (a wallet\u2019s balance, names, amounts, your password): the field you tap moves into view, and sheets lift above the keyboard.'],
        },
      ],
    },
    id: {
      summary: 'Atur dari bulan berapa anggota mulai berutang, dan keyboard nggak lagi menutupi kolom.',
      sections: [
        {
          heading: 'new',
          items: [
            'Patungan: pilih bulan mulai ditagih untuk tiap anggota. Kalau seseorang sudah nunggak dua bulan, pilih bulan pertama yang belum dia bayar dan semua bulan sejak itu dihitung belum dibayar.',
            'Logo layanan lebih banyak: 36 ditambahkan (Apple Music, YouTube Music, Notion, Dropbox, Telegram, Discord, dan banyak lagi), jadi 41 semuanya.',
          ],
        },
        {
          heading: 'fixed',
          items: ['Di iPhone, keyboard nggak lagi menutupi kolom lain (saldo dompet, nama, nominal, kata sandi): kolom yang kamu ketuk bergeser ke atas keyboard, dan lembar pilihan naik di atas keyboard.'],
        },
      ],
    },
  },
  {
    version: '0.11.0',
    date: '2026-12-13',
    en: {
      summary: 'Keep track of shared subscriptions: who owes you for the family plan, and since when.',
      sections: [
        {
          heading: 'new',
          items: [
            'A new tab, Shared: add a subscription you pay for others (like a family plan), its price, billing day and members, and what each of them pays you a month.',
            'Every billing day, each member owes one more month. You see who still owes, how much and since when.',
            'Tap Paid when someone pays you back: all the months they owe, or fewer, oldest first. It is saved as income in the wallet and category you choose, and you can undo it.',
            'Type the service\u2019s name and its logo appears (Spotify, YouTube, Netflix, Claude, Google Gemini); any other service gets its first letter.',
            'The bell tells you who hasn\u2019t paid yet once a bill comes, inside the app only.',
          ],
        },
      ],
    },
    id: {
      summary: 'Catat patungan langganan: siapa yang belum bayar paket keluarga, dan sejak kapan.',
      sections: [
        {
          heading: 'new',
          items: [
            'Tab baru, Patungan: tambahkan langganan yang kamu bayar bareng orang lain (misalnya paket keluarga), harganya, tanggal tagihannya, anggotanya, dan iuran tiap anggota per bulan.',
            'Tiap tanggal tagihan, tiap anggota bertambah satu bulan tagihan. Kamu bisa lihat siapa yang belum bayar, berapa, dan sejak kapan.',
            'Ketuk Dibayar waktu seseorang membayar: semua bulan yang belum dibayar, atau lebih sedikit, dari yang terlama. Dicatat sebagai pemasukan di dompet dan kategori pilihanmu, dan bisa dibatalkan.',
            'Ketik nama layanannya dan logonya muncul (Spotify, YouTube, Netflix, Claude, Google Gemini); layanan lain pakai huruf depannya.',
            'Lonceng memberi tahu siapa yang belum bayar setiap ada tagihan, cuma di dalam aplikasi.',
          ],
        },
      ],
    },
  },
  {
    version: '0.10.2',
    date: '2026-12-12',
    en: {
      summary: 'Your note stays in sight while you type it.',
      sections: [
        {
          heading: 'fixed',
          items: ['On the iPhone, the keyboard no longer covers the note when you tap it after typing an amount: the day, the note and Save sit right above the keyboard.'],
        },
      ],
    },
    id: {
      summary: 'Catatanmu tetap kelihatan waktu kamu mengetiknya.',
      sections: [
        {
          heading: 'fixed',
          items: ['Di iPhone, keyboard nggak lagi menutupi catatan waktu kamu mengetuknya setelah mengisi nominal: hari, catatan, dan Simpan ada tepat di atas keyboard.'],
        },
      ],
    },
  },
  {
    version: '0.10.1',
    date: '2026-12-05',
    en: {
      summary: 'One small fix in Categories.',
      sections: [
        {
          heading: 'fixed',
          items: ['In Categories, tapping Done right after you drop a category in Reorder now still offers Undo.'],
        },
        {
          heading: 'improved',
          items: ['TangTu’s project page now has short demos of the app, one for each main feature, on a wide screen and on a phone.'],
        },
      ],
    },
    id: {
      summary: 'Satu perbaikan kecil di Kategori.',
      sections: [
        {
          heading: 'fixed',
          items: ['Di Kategori, mengetuk Selesai tepat setelah kamu menaruh kategori di Ubah urutan sekarang tetap menawarkan Batalkan.'],
        },
        {
          heading: 'improved',
          items: ['Halaman proyek TangTu sekarang punya demo singkat aplikasinya, satu untuk tiap fitur utama, di layar lebar dan di HP.'],
        },
      ],
    },
  },
  {
    version: '0.10.0',
    date: '2026-12-05',
    en: {
      summary: 'Put your wallets and categories in your own order, and add a note without closing the number pad.',
      sections: [
        {
          heading: 'new',
          items: [
            'Wallets: drag the handle on the right of a wallet to move it. The main wallet always stays first, and you can undo a move.',
            'Categories: tap Reorder at the top right, then hold a category for a moment and drag it to its new place. Tap Done when you are finished.',
          ],
        },
        {
          heading: 'improved',
          items: ['The note now sits right above the number pad, so you can write it straight after the amount. The day is a small calendar beside it.'],
        },
      ],
    },
    id: {
      summary: 'Atur urutan dompet dan kategorimu sendiri, dan tulis catatan tanpa menutup tombol angka.',
      sections: [
        {
          heading: 'new',
          items: [
            'Dompet: seret pegangan di kanan dompet untuk memindahkannya. Dompet utama selalu di atas, dan pindahan bisa dibatalkan.',
            'Kategori: ketuk Ubah urutan di kanan atas, lalu tahan sebuah kategori sebentar dan seret ke tempat barunya. Ketuk Selesai kalau sudah.',
          ],
        },
        {
          heading: 'improved',
          items: ['Catatan sekarang ada tepat di atas tombol angka, jadi bisa langsung ditulis setelah nominal. Tanggalnya berupa kalender kecil di sampingnya.'],
        },
      ],
    },
  },
  {
    version: '0.9.1',
    date: '2026-12-02',
    en: {
      summary: 'Your theme is saved to your account right away.',
      sections: [
        {
          heading: 'fixed',
          items: ['A theme picked just before closing TangTu now reaches your account, so it comes back on your other devices too.'],
        },
      ],
    },
    id: {
      summary: 'Temamu langsung tersimpan di akunmu.',
      sections: [
        {
          heading: 'fixed',
          items: ['Tema yang dipilih sesaat sebelum TangTu ditutup sekarang ikut tersimpan di akunmu, jadi ikut kembali di perangkat lain.'],
        },
      ],
    },
  },
  {
    version: '0.9.0',
    date: '2026-12-02',
    en: {
      summary: 'Your settings now stay with your account.',
      sections: [
        {
          heading: 'new',
          items: [
            'Your theme, language, “Month starts on” and “Count moves” are saved to your account. Sign in on another phone, or add TangTu to your Home Screen again, and they come back.',
            'Change a setting on one device and the others pick it up the next time they open.',
          ],
        },
        {
          heading: 'fixed',
          items: [
            'Scrolling is smooth again: the list scrolls wherever you put your finger, and a row only slides open when you clearly swipe it sideways.',
          ],
        },
      ],
    },
    id: {
      summary: 'Pengaturanmu sekarang tersimpan di akunmu.',
      sections: [
        {
          heading: 'new',
          items: [
            'Tema, bahasa, “Bulan mulai tanggal” dan “Hitung pindah uang” tersimpan di akunmu. Masuk di HP lain, atau tambahkan TangTu lagi ke Home Screen, dan semuanya kembali.',
            'Ubah pengaturan di satu perangkat, perangkat lain ikut berubah saat dibuka berikutnya.',
          ],
        },
        {
          heading: 'fixed',
          items: [
            'Scroll lancar lagi: daftar bisa digulir dari mana pun jarimu mulai, dan baris baru terbuka kalau kamu jelas menggesernya ke samping.',
          ],
        },
      ],
    },
  },
  {
    version: '0.8.1',
    date: '2026-12-01',
    en: {
      summary: 'Your recaps and reminders are easier to read.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Open a recap from the bell to see your month at a glance: spent, income and what’s left in tiles, your top categories as bars, and your biggest purchase.',
            '“Tanggal tua” shows how much is left, about how much a day, and how far the month has gone.',
          ],
        },
        { heading: 'fixed', items: ['On the last day of the month, “tanggal tua” no longer repeats the same amount as “per day”.'] },
      ],
    },
    id: {
      summary: 'Rekap dan pengingatmu sekarang lebih gampang dibaca.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Buka rekap dari lonceng untuk melihat bulanmu sekilas: pengeluaran, pemasukan dan sisa dalam kotak, kategori teratas sebagai bar, dan belanja terbesarmu.',
            '“Tanggal tua” menunjukkan sisa uangmu, kira-kira berapa per hari, dan sudah sejauh mana bulannya berjalan.',
          ],
        },
        { heading: 'fixed', items: ['Di hari terakhir bulan, “tanggal tua” nggak lagi mengulang angka yang sama sebagai “per hari”.'] },
      ],
    },
  },
  {
    version: '0.8.0',
    date: '2026-11-30',
    en: {
      summary: 'Amounts up to 999 trillion, four more colours, and paydays at the end of the month.',
      sections: [
        {
          heading: 'new',
          items: [
            'Amounts can now have up to 15 digits. From a billion up you see the amount in words, like “Rp 125.4 trillion”, with the exact number right under it, so a missing zero stands out.',
            'Four more colours for your categories: red, lime, indigo and magenta.',
          ],
        },
        {
          heading: 'fixed',
          items: [
            'Long amounts are no longer cut off with “…”. While you type, the number shrinks a little to fit; Home does the same for big totals.',
          ],
        },
        {
          heading: 'improved',
          items: [
            'Paid on the last day of the month? In Settings → Month starts on, pick “Last day of the month”: 31 Oct starts November, 30 Nov starts December.',
            'Settings now shows the dates of your current month or period, so you can see what your choice does.',
          ],
        },
      ],
    },
    id: {
      summary: 'Nominal sampai 999 triliun, empat warna baru, dan gajian di akhir bulan.',
      sections: [
        {
          heading: 'new',
          items: [
            'Nominal sekarang bisa sampai 15 digit. Mulai satu miliar, nominalnya juga ditulis dengan kata, misalnya “Rp 125,4 triliun”, dengan angka lengkap tepat di bawahnya, jadi nol yang kurang langsung kelihatan.',
            'Empat warna baru untuk kategorimu: merah, hijau limau, nila dan magenta.',
          ],
        },
        {
          heading: 'fixed',
          items: [
            'Angka yang panjang nggak lagi terpotong “…”. Saat mengetik, angkanya mengecil sedikit supaya muat; Beranda juga begitu untuk total yang besar.',
          ],
        },
        {
          heading: 'improved',
          items: [
            'Gajian di tanggal terakhir tiap bulan? Di Pengaturan → Bulan mulai tanggal, pilih “Tanggal terakhir tiap bulan”: 31 Okt mulai bulan November, 30 Nov mulai bulan Desember.',
            'Pengaturan sekarang menunjukkan tanggal bulan atau periodemu yang sedang berjalan, jadi kamu langsung tahu hasil pilihanmu.',
          ],
        },
      ],
    },
  },
  {
    version: '0.7.2',
    date: '2026-11-29',
    en: {
      summary: 'Nothing new on your screen this time.',
      sections: [
        {
          heading: 'improved',
          items: ['This update only refreshes TangTu’s project page; the app works exactly as before.'],
        },
      ],
    },
    id: {
      summary: 'Kali ini nggak ada yang berubah di layarmu.',
      sections: [
        {
          heading: 'improved',
          items: ['Pembaruan ini cuma menyegarkan halaman proyek TangTu; aplikasinya tetap sama seperti sebelumnya.'],
        },
      ],
    },
  },
  {
    version: '0.7.1',
    date: '2026-11-29',
    en: {
      summary: 'Switching wallets is easier to find.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Your wallet now sits at the top of the summary card on Home, right above its balance, and under the month on Charts. Tap it to switch.',
          ],
        },
      ],
    },
    id: {
      summary: 'Ganti dompet sekarang lebih gampang ditemukan.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Dompetmu sekarang ada di bagian atas kartu ringkasan di Beranda, tepat di atas saldonya, dan di bawah bulan di Grafik. Ketuk untuk ganti.',
          ],
        },
      ],
    },
  },
  {
    version: '0.7.0',
    date: '2026-11-29',
    en: {
      summary: 'Wallets: keep your bank, savings and cash apart, and move money between them.',
      sections: [
        {
          heading: 'new',
          items: [
            'Add wallets (Settings → Wallets), each with its own starting balance. TangTu opens on your main wallet; tap its name above the month to switch, or pick All wallets at the bottom.',
            'Move money between wallets: choose Move when adding, or tap Move money on Home. Pick From and To, or swap them with one tap.',
            'Each wallet shows its balance at the top of Home.',
          ],
        },
        {
          heading: 'improved',
          items: [
            'Moving money isn’t counted as spending or income, so your monthly numbers stay honest. Want it counted? Turn on “Count moves as spending & income” in Manage wallets.',
            'Charts, search and a day’s list follow the wallet you picked.',
          ],
        },
      ],
    },
    id: {
      summary: 'Dompet: pisahkan rekening, tabungan dan uang tunai, lalu pindahkan uang di antaranya.',
      sections: [
        {
          heading: 'new',
          items: [
            'Tambah dompet (Pengaturan → Dompet), masing-masing dengan saldo awalnya sendiri. TangTu dibuka di dompet utama; ketuk namanya di atas bulan untuk ganti, atau pilih Semua dompet di paling bawah.',
            'Pindah uang antar dompet: pilih Pindah saat menambah, atau ketuk Pindah uang di Beranda. Pilih Dari dan Ke, atau tukar keduanya dengan satu ketukan.',
            'Setiap dompet menampilkan saldonya di atas Beranda.',
          ],
        },
        {
          heading: 'improved',
          items: [
            'Pindah uang tidak dihitung sebagai pengeluaran atau pemasukan, jadi angka bulananmu tetap jujur. Mau dihitung? Nyalakan “Hitung pindah uang sebagai pengeluaran & pemasukan” di Kelola dompet.',
            'Grafik, pencarian dan daftar harian mengikuti dompet yang kamu pilih.',
          ],
        },
      ],
    },
  },
  {
    version: '0.6.7',
    date: '2026-11-29',
    en: {
      summary: 'TangTu now starts in the Dark theme.',
      sections: [
        {
          heading: 'improved',
          items: ['A fresh start opens in Dark. Already picked a theme? It stays; change it any time in Settings → Theme.'],
        },
      ],
    },
    id: {
      summary: 'TangTu sekarang dibuka dengan tema Gelap.',
      sections: [
        {
          heading: 'improved',
          items: ['Pertama kali dibuka, TangTu memakai tema Gelap. Sudah pilih tema sendiri? Tetap dipakai; ganti kapan saja di Pengaturan → Tema.'],
        },
      ],
    },
  },
  {
    version: '0.6.6',
    date: '2026-11-29',
    en: {
      summary: 'A round of fixes: TangTu now tells you when something didn’t work.',
      sections: [
        {
          heading: 'fixed',
          items: [
            'If Undo can’t reach your data, TangTu says so instead of doing nothing.',
            'Signing in tells you why it didn’t work: the account isn’t confirmed yet, too many tries, or the email and password don’t match.',
            'Without a connection, switching months no longer shows the previous month’s numbers.',
            'Screens that can’t load say so, with Try again, instead of looking empty.',
            'Monthly recaps in the bell are no longer lost when TangTu opens without a connection.',
          ],
        },
        {
          heading: 'improved',
          items: ['Under the hood: updated to the latest Expo.'],
        },
      ],
    },
    id: {
      summary: 'Sederet perbaikan: TangTu sekarang memberi tahu kalau ada yang gagal.',
      sections: [
        {
          heading: 'fixed',
          items: [
            'Kalau Urungkan nggak bisa menjangkau datamu, TangTu bilang, bukan diam saja.',
            'Saat masuk, kamu diberi tahu alasannya kalau gagal: akun belum dikonfirmasi, terlalu banyak percobaan, atau email dan password nggak cocok.',
            'Tanpa koneksi, pindah bulan tidak lagi menampilkan angka bulan sebelumnya.',
            'Layar yang gagal dimuat bilang begitu, lengkap dengan Coba lagi, bukan terlihat kosong.',
            'Ringkasan bulanan di lonceng tidak lagi hilang kalau TangTu dibuka tanpa koneksi.',
          ],
        },
        {
          heading: 'improved',
          items: ['Di balik layar: diperbarui ke Expo terbaru.'],
        },
      ],
    },
  },
  {
    version: '0.6.5',
    date: '2026-11-29',
    en: {
      summary: 'TangTu has its own icon now.',
      sections: [
        {
          heading: 'improved',
          items: [
            'A new icon: a calendar with the last day before payday lit in gold. On iPhone, add TangTu to the Home Screen again to see it.',
            'The welcome on opening now speaks your language: "Welcome to Tanggal Tua".',
          ],
        },
      ],
    },
    id: {
      summary: 'TangTu sekarang punya ikon sendiri.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Ikon baru: kalender dengan hari terakhir sebelum gajian yang menyala emas. Di iPhone, tambahkan lagi TangTu ke Layar Utama supaya ikonnya berganti.',
            'Sambutan saat membuka aplikasi sekarang mengikuti bahasamu: "Selamat Datang di Tanggal Tua".',
          ],
        },
      ],
    },
  },
  {
    version: '0.6.4',
    date: '2026-11-27',
    en: {
      summary: 'The Home and Charts buttons are whole again.',
      sections: [{ heading: 'fixed', items: ['In the web app on a phone, the words under the Home and Charts buttons are no longer cut off.'] }],
    },
    id: {
      summary: 'Tombol Beranda dan Grafik kembali utuh.',
      sections: [{ heading: 'fixed', items: ['Di web app pada HP, tulisan di bawah tombol Beranda dan Grafik tidak lagi terpotong.'] }],
    },
  },
  {
    version: '0.6.3',
    date: '2026-11-27',
    en: {
      summary: 'A fix for the web app on iPhone.',
      sections: [{ heading: 'fixed', items: ['In Safari on iPhone, the Home and Charts buttons at the bottom are no longer cut off.'] }],
    },
    id: {
      summary: 'Perbaikan web app di iPhone.',
      sections: [{ heading: 'fixed', items: ['Di Safari iPhone, tombol Beranda dan Grafik di bawah tidak lagi terpotong.'] }],
    },
  },
  {
    version: '0.6.2',
    date: '2026-11-27',
    en: {
      summary: 'The laptop layout got a makeover.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Spent and Income are big and easy to see at the top.',
            'Logging a transaction on a laptop is roomier, and the category you pick shows its icon.',
            'Choosing a month on a wide screen opens a small window instead of a bar across the whole screen.',
          ],
        },
        {
          heading: 'fixed',
          items: ['A new account without categories now shows straight away how to add one.'],
        },
      ],
    },
    id: {
      summary: 'Tampilan laptop dapat penyegaran.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Pengeluaran dan Pemasukan sekarang besar dan mudah dilihat di bagian atas.',
            'Mencatat transaksi di laptop lebih lega, dan kategori yang dipilih menampilkan ikonnya.',
            'Memilih bulan di layar lebar membuka jendela kecil, bukan bilah selebar layar.',
          ],
        },
        {
          heading: 'fixed',
          items: ['Akun baru yang belum punya kategori sekarang langsung diberi tahu cara menambahkannya.'],
        },
      ],
    },
  },
  {
    version: '0.6.1',
    date: '2026-11-27',
    en: {
      summary: 'A fix for the web app.',
      sections: [{ heading: 'fixed', items: ['Reloading the web app on a screen other than Home no longer shows a "page not found" error.'] }],
    },
    id: {
      summary: 'Perbaikan untuk web app.',
      sections: [
        { heading: 'fixed', items: ['Memuat ulang web app di layar selain Beranda tidak lagi menampilkan pesan "halaman tidak ditemukan".'] },
      ],
    },
  },
  {
    version: '0.6.0',
    date: '2026-11-26',
    en: {
      summary: 'TangTu now runs in a browser too, and on a laptop it becomes a ledger.',
      sections: [
        {
          heading: 'new',
          items: [
            "Open TangTu in a browser and add it to your iPhone's Home Screen: it opens like an app, with the same account.",
            'On a wide window: your filters stay on the left, the totals sit in one line, and a quick-entry row lets you log by keyboard. Tab moves between fields, Enter saves.',
            'Every transaction in the table has Again, Edit and Delete right on its row.',
          ],
        },
        {
          heading: 'improved',
          items: ['Backups work in the browser as well: share or download the file, and restore it from there.'],
        },
      ],
    },
    id: {
      summary: 'TangTu sekarang juga jalan di browser, dan di laptop jadi buku kas.',
      sections: [
        {
          heading: 'new',
          items: [
            'Buka TangTu di browser lalu tambahkan ke Layar Utama iPhone kamu: terbuka seperti aplikasi, dengan akun yang sama.',
            'Di layar lebar: filter selalu ada di kiri, total muncul dalam satu baris, dan ada baris catat cepat lewat keyboard. Tab pindah kolom, Enter menyimpan.',
            'Setiap transaksi di tabel punya tombol Lagi, Ubah, dan Hapus langsung di barisnya.',
          ],
        },
        {
          heading: 'improved',
          items: ['Backup juga jalan di browser: bagikan atau unduh filenya, lalu pulihkan dari sana.'],
        },
      ],
    },
  },
  {
    version: '0.5.0',
    date: '2026-11-26',
    en: {
      summary: 'TangTu is online now: your data lives in your own Supabase project.',
      sections: [
        {
          heading: 'new',
          items: [
            'Sign in with the account made for you. You stay signed in, and the sign-in screen remembers your email.',
            'The data from the offline version on this phone can be moved to your account.',
            "When your data can't be reached, TangTu says so calmly, with a Try again button.",
          ],
        },
        {
          heading: 'improved',
          items: [
            'Backup and restore work on your account. Backups from earlier versions still restore.',
            'Your data is no longer stuck on one phone.',
          ],
        },
      ],
    },
    id: {
      summary: 'TangTu sekarang online: datamu tersimpan di project Supabase milikmu sendiri.',
      sections: [
        {
          heading: 'new',
          items: [
            'Masuk dengan akun yang sudah dibuat untukmu. Kamu tetap masuk, dan layar Masuk mengingat email kamu.',
            'Data dari versi offline di HP ini bisa dipindahkan ke akunmu.',
            'Kalau datamu belum bisa dijangkau, TangTu bilang dengan tenang, lengkap dengan tombol Coba lagi.',
          ],
        },
        {
          heading: 'improved',
          items: [
            'Backup dan pemulihan bekerja untuk akunmu. Backup dari versi sebelumnya tetap bisa dipulihkan.',
            'Datamu nggak lagi terkunci di satu HP.',
          ],
        },
      ],
    },
  },
  {
    version: '0.4.2',
    date: '2026-11-23',
    en: {
      summary: 'Smoother adding and editing, and screens that open only once.',
      sections: [
        {
          heading: 'fixed',
          items: [
            'Tapping twice quickly no longer opens the same screen twice.',
            'Opening the number pad closes the keyboard, so you can see the amount you type.',
            '"Enter the amount first" no longer comes back by itself.',
            'Quick taps on the number pad all count.',
            'Deleting a transaction no longer flashes an empty screen.',
            'Switching between Expense and Income shows the right categories straight away.',
          ],
        },
      ],
    },
    id: {
      summary: 'Menambah dan mengubah transaksi lebih mulus, dan layar hanya terbuka sekali.',
      sections: [
        {
          heading: 'fixed',
          items: [
            'Mengetuk dua kali dengan cepat tidak lagi membuka layar yang sama dua kali.',
            'Membuka tombol angka menutup keyboard, jadi nominal yang kamu ketik tetap terlihat.',
            '"Isi nominalnya dulu" tidak lagi muncul sendiri.',
            'Ketukan cepat di tombol angka semuanya terhitung.',
            'Menghapus transaksi tidak lagi memunculkan layar kosong sekejap.',
            'Pindah antara Keluar dan Masuk langsung menampilkan kategori yang benar.',
          ],
        },
      ],
    },
  },
  {
    version: '0.4.1',
    date: '2026-11-23',
    en: {
      summary: 'Fixes for the bell, for restoring a backup, and for error messages.',
      sections: [
        {
          heading: 'fixed',
          items: [
            'Changing the day your month starts no longer skips a month recap.',
            'The year recap shows up only once.',
            'When you spend more than you earn, the month recap says so calmly instead of showing a minus.',
            'Restoring refuses a damaged backup file instead of bringing in transactions with no date.',
            'Error messages are always in your language.',
          ],
        },
      ],
    },
    id: {
      summary: 'Perbaikan untuk bel, pemulihan backup, dan pesan error.',
      sections: [
        {
          heading: 'fixed',
          items: [
            'Mengganti tanggal mulai bulan tidak lagi membuat rekap bulanan terlewat.',
            'Rekap tahunan hanya muncul sekali.',
            'Saat pengeluaran melebihi pemasukan, rekap bulanan menyampaikannya dengan tenang, tanpa angka minus.',
            'Pemulihan menolak file backup yang rusak, bukan memasukkan transaksi tanpa tanggal.',
            'Pesan error selalu dalam bahasamu.',
          ],
        },
      ],
    },
  },
  {
    version: '0.4.0',
    date: '2026-11-23',
    en: {
      summary: 'Three new looks for TangTu: Matcha, Iced Latte and Pitch Black.',
      sections: [
        {
          heading: 'new',
          items: [
            'Matcha: a calm green theme.',
            'Iced Latte: warm cream and coffee.',
            'Pitch Black: true black, easy on the eyes at night and on the battery of most phones.',
            'Pick one in Settings → Theme.',
          ],
        },
        {
          heading: 'improved',
          items: ['Light theme: what you spend is now blue, so it stands apart from your income in green.'],
        },
      ],
    },
    id: {
      summary: 'Tiga tampilan baru untuk TangTu: Matcha, Kopi Susu, dan Hitam Pekat.',
      sections: [
        {
          heading: 'new',
          items: [
            'Matcha: tema hijau yang menenangkan.',
            'Kopi Susu: krem hangat dan cokelat kopi.',
            'Hitam Pekat: hitam pekat, nyaman di mata saat malam dan hemat baterai di kebanyakan HP.',
            'Pilih di Pengaturan → Tema.',
          ],
        },
        {
          heading: 'improved',
          items: ['Tema Terang: pengeluaran sekarang berwarna biru, jadi beda jelas dengan pemasukan yang hijau.'],
        },
      ],
    },
  },
  {
    version: '0.3.0',
    date: '2026-11-22',
    en: {
      summary: 'Income sits next to spending on Home, search is right there, and the bell tells you more.',
      sections: [
        {
          heading: 'new',
          items: [
            'Search right on Home: type a note or a category and the list changes as you type. Pick this month, last month, 3 months, all time or your own dates.',
            'Tanggal tua: in the last week of your month, the bell tells you what is left and about how much you can spend a day.',
            'Your year in TangTu: early in the new year, a look back at what you spent and earned.',
          ],
        },
        {
          heading: 'improved',
          items: [
            'Home shows what you spent and what came in side by side. What is left appears once you log income.',
            'The month recap now shows your biggest purchase and which categories were higher or lower than usual.',
          ],
        },
      ],
    },
    id: {
      summary: 'Pemasukan sejajar dengan pengeluaran di Beranda, cari transaksi langsung di sana, dan bel punya lebih banyak cerita.',
      sections: [
        {
          heading: 'new',
          items: [
            'Cari langsung di Beranda: ketik catatan atau kategori, daftarnya berubah sambil kamu mengetik. Pilih bulan ini, bulan lalu, 3 bulan, semua, atau tanggal pilihanmu.',
            'Tanggal tua: di minggu terakhir bulanmu, bel memberi tahu sisa uangmu dan kira-kira berapa yang bisa dipakai per hari.',
            'Setahun kamu di TangTu: di awal tahun baru, kilas balik pengeluaran dan pemasukanmu.',
          ],
        },
        {
          heading: 'improved',
          items: [
            'Beranda menampilkan pengeluaran dan pemasukan berdampingan. Sisa muncul setelah kamu mencatat pemasukan.',
            'Rekap bulanan sekarang menunjukkan belanja terbesar dan kategori yang lebih tinggi atau lebih rendah dari biasanya.',
          ],
        },
      ],
    },
  },
  {
    version: '0.2.0',
    date: '2026-11-22',
    en: {
      summary: 'Logging a transaction is clearer now, and everything is counted in rupiah.',
      sections: [
        {
          heading: 'improved',
          items: [
            'The add screen is laid out in the order you think: Expense or Income, then the amount in the middle, then the category.',
            'The number pad opens only when you tap the amount, so you can see the whole screen first. Tap the arrow to put it away.',
            'The day and a note now sit on one line. Press Save any time: if something is missing, TangTu shows you where.',
            'Everything is counted in rupiah, so your totals are always complete. Transactions you logged in another currency stay as they were.',
          ],
        },
      ],
    },
    id: {
      summary: 'Mencatat transaksi sekarang lebih jelas, dan semuanya dihitung dalam rupiah.',
      sections: [
        {
          heading: 'improved',
          items: [
            'Layar catat transaksi disusun sesuai urutan berpikirmu: Keluar atau Masuk, lalu nominal di tengah, lalu kategori.',
            'Tombol angka baru muncul saat kamu ketuk nominalnya, jadi kamu bisa lihat seluruh layar dulu. Ketuk panahnya untuk menyembunyikan.',
            'Tanggal dan catatan sekarang ada di satu baris. Tekan Simpan kapan saja: kalau ada yang kurang, TangTu menunjukkan bagiannya.',
            'Semua dihitung dalam rupiah, jadi totalmu selalu lengkap. Transaksi yang sudah kamu catat dengan mata uang lain tetap seperti semula.',
          ],
        },
      ],
    },
  },
  {
    version: '0.1.1',
    date: '2026-11-22',
    en: {
      summary: 'Small fixes: writing a note is easier, and a clearer name in the language setting.',
      sections: [
        {
          heading: 'improved',
          items: ['Settings → Language: "Follow phone" is now called "System default".'],
        },
        {
          heading: 'fixed',
          items: ['When you write a note on a transaction, the keyboard no longer covers the note.'],
        },
      ],
    },
    id: {
      summary: 'Perbaikan kecil: menulis catatan jadi lebih nyaman, dan nama yang lebih jelas di pengaturan bahasa.',
      sections: [
        {
          heading: 'improved',
          items: ['Pengaturan → Bahasa: "Ikuti HP" sekarang bernama "Default sistem".'],
        },
        {
          heading: 'fixed',
          items: ['Saat menulis catatan di transaksi, keyboard tidak lagi menutupi kolom catatan.'],
        },
      ],
    },
  },
  {
    version: '0.1.0',
    date: '2026-11-22',
    en: {
      summary: 'The first version of TangTu: log your spending in seconds and see where your money goes.',
      sections: [
        {
          heading: 'new',
          items: [
            'Log a purchase in a few taps: the amount on a number pad, a category, done. Income too.',
            'Your own categories, each with its own icon and colour, started from ready-made templates or from scratch.',
            'Home shows what you spent this month, your income and what is left, with every transaction grouped by day. Tap the eye to show the amounts.',
            'Charts: where your money went, how this month compares with the last ones, and how much you spent each day.',
            'Search your transactions by note or category.',
            'Choose the day your month starts, for example your payday.',
            'Back up everything to a file and restore it on a new phone. A restore can be undone for 7 days.',
            'Rupiah, dollars, euros, yen and Singapore dollars.',
            'English and Bahasa Indonesia, and three themes.',
          ],
        },
      ],
    },
    id: {
      summary: 'Versi pertama TangTu: catat pengeluaran dalam hitungan detik dan lihat uangmu lari ke mana.',
      sections: [
        {
          heading: 'new',
          items: [
            'Catat belanja cukup beberapa ketukan: jumlahnya di tombol angka, pilih kategori, beres. Pemasukan juga bisa.',
            'Kategori buatanmu sendiri, masing-masing dengan ikon dan warnanya, mulai dari template atau dari nol.',
            'Beranda menunjukkan pengeluaran bulan ini, pemasukan, dan sisanya, dengan semua transaksi dikelompokkan per hari. Ketuk ikon mata untuk menampilkan jumlahnya.',
            'Grafik: uangmu lari ke mana, bulan ini dibanding bulan-bulan sebelumnya, dan pengeluaran tiap hari.',
            'Cari transaksi lewat catatan atau kategori.',
            'Atur tanggal mulai bulanmu, misalnya tanggal gajian.',
            'Backup semua data ke file dan pulihkan di HP baru. Pemulihan bisa dibatalkan selama 7 hari.',
            'Rupiah, dolar, euro, yen, dan dolar Singapura.',
            'Bahasa Inggris dan Bahasa Indonesia, plus tiga tema.',
          ],
        },
      ],
    },
  },
];

export const latestRelease = (): ReleaseNotes => RELEASE_NOTES[0];

export const findRelease = (version: string | null | undefined): ReleaseNotes | undefined =>
  version ? RELEASE_NOTES.find((r) => r.version === version) : undefined;
