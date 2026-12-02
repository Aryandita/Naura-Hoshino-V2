"use strict";

const triviaDBFallback = {
  pemula: [
    {
      q: "Apa ibukota negara Indonesia?",
      options: ["Jakarta", "Bandung", "Surabaya", "Medan"],
      a: "Jakarta",
    },
    {
      q: "Benda langit yang mengelilingi bumi adalah?",
      options: ["Matahari", "Bulan", "Bintang", "Mars"],
      a: "Bulan",
    },
  ],
  lanjut: [
    {
      q: "Siapa penemu bola lampu pijar?",
      options: [
        "Albert Einstein",
        "Thomas Edison",
        "Nikola Tesla",
        "Isaac Newton",
      ],
      a: "Thomas Edison",
    },
    {
      q: "Gunung tertinggi di Pulau Jawa adalah?",
      options: [
        "Gunung Merapi",
        "Gunung Bromo",
        "Gunung Semeru",
        "Gunung Rinjani",
      ],
      a: "Gunung Semeru",
    },
  ],
  master: [
    {
      q: "Tahun berapa VOC dibubarkan secara resmi?",
      options: ["1799", "1602", "1800", "1945"],
      a: "1799",
    },
    {
      q: "Gas apa yang paling banyak terdapat di atmosfer Bumi?",
      options: ["Oksigen", "Karbondioksida", "Nitrogen", "Hidrogen"],
      a: "Nitrogen",
    },
  ],
  grandmaster: [
    {
      q: "Siapa nama asli Kapitan Pattimura?",
      options: [
        "Thomas Matulessy",
        "Yohanis Matulessy",
        "Martha Tiahahu",
        "Anthony Matulessy",
      ],
      a: "Thomas Matulessy",
    },
    {
      q: "Berapa jumlah tulang pada tubuh manusia dewasa normal?",
      options: ["206", "208", "210", "212"],
      a: "206",
    },
  ],
};

module.exports = triviaDBFallback;
