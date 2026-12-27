'use strict';
const WORDS = [
  ['kucing', 'hewan peliharaan'], ['sepeda', 'kendaraan roda dua'], ['jendela', 'bagian rumah'],
  ['pelangi', 'muncul setelah hujan'], ['komputer', 'alat elektronik'], ['semangka', 'buah'],
  ['perpustakaan', 'tempat membaca'], ['gunung', 'bentang alam'], ['payung', 'dipakai saat hujan'],
  ['kulkas', 'mendinginkan makanan'], ['dokter', 'profesi'], ['bendera', 'berkibar'],
  ['nasi goreng', 'makanan'], ['harimau', 'hewan buas'], ['kalender', 'penunjuk tanggal'],
  ['sekolah', 'tempat belajar'], ['pesawat', 'transportasi udara'], ['cermin', 'memantulkan bayangan'],
];
const QUIZ = [
  ['Ibu kota Indonesia yang lama sebelum Nusantara?', ['jakarta']],
  ['Planet terdekat dari Matahari?', ['merkurius']],
  ['Berapa sisi pada segi enam?', ['6', 'enam']],
  ['Hewan darat tercepat di dunia?', ['cheetah', 'citah']],
  ['Lambang kimia untuk emas?', ['au']],
  ['Benua terbesar di dunia?', ['asia']],
  ['Siapa proklamator selain Soekarno?', ['hatta', 'mohammad hatta', 'bung hatta']],
  ['7 x 8 = ?', ['56']],
  ['Gunung tertinggi di dunia?', ['everest', 'gunung everest']],
  ['Hari Kemerdekaan Indonesia jatuh pada bulan?', ['agustus']],
  ['Alat untuk mengukur suhu?', ['termometer']],
  ['Samudra terluas di bumi?', ['pasifik', 'samudra pasifik']],
];
const TRUTH = [
  'Apa kebiasaan anehmu yang jarang orang tahu?', 'Lagu apa yang diam-diam sering kamu putar?',
  'Kapan terakhir kali kamu pura-pura sibuk?', 'Makanan apa yang kamu suka tapi orang lain anggap aneh?',
  'Apa hal paling memalukan yang pernah kamu ketik salah kirim?', 'Siapa di grup ini yang paling lucu menurutmu?',
  'Apa cita-cita masa kecilmu?', 'Aplikasi apa yang paling banyak makan waktumu?',
];
const DARE = [
  'Kirim stiker paling absurd yang kamu punya.', 'Tulis pantun tentang grup ini.',
  'Ketik pesan berikutnya tanpa huruf A.', 'Puji tiga orang di grup ini.',
  'Kirim voice note menyanyikan satu baris lagu anak-anak.', 'Pakai emoji 🐸 di setiap pesan selama 5 menit.',
  'Ceritakan harimu hanya pakai emoji.', 'Sebutkan 5 nama buah dalam 10 detik.',
];
module.exports = { WORDS, QUIZ, TRUTH, DARE };
