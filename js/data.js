/* Dhikr Farm — Pre-added Dhikr with Quranic & Prophetic Tree Pairings, Quran & City Metadata */
(function (global) {
  const PLANT_STYLES = [
    { id: "palm", name: "Date Palm (Nakhl)", sprite: "tree_palm", accent: "#d9923b", desc: "Planted in Jannah (Tirmidhi 3464 • Quran 55:68)" },
    { id: "olive", name: "Blessed Olive (Zaytun)", sprite: "tree_olive", accent: "#6eb84c", desc: "A blessed olive tree (Quran 24:35)" },
    { id: "pomegranate", name: "Pomegranate (Rumman)", sprite: "tree_pomegranate", accent: "#e84a5f", desc: "Fruit tree of Paradise (Quran 55:68)" },
    { id: "jasmine", name: "Sidr / Blossom Tree", sprite: "tree_jasmine", accent: "#f29ab9", desc: "Thornless lote & garden blossoms (Quran 56:28)" },
    { id: "cypress", name: "Extended Shade Tree", sprite: "tree_cypress", accent: "#42945b", desc: "Peaceful extended shade (Quran 56:30)" },
    { id: "sunflower", name: "Golden Meadow Bloom", sprite: "tree_sunflower", accent: "#f0b41f", desc: "Bright sunlit garden blossoms" }
  ];

  const DEFAULT_DHIKR = [
    {
      id: "builtin-subhanallah-bihamdihi",
      name: "SubhanAllahi al-'Azim wa bihamdihi",
      arabic: "سُبْحَانَ اللَّهِ الْعَظِيمِ وَبِحَمْدِهِ",
      meaning: "Glory be to Allah the Supreme and praise be to Him",
      desc: "The Prophet ﷺ said: \"Whoever says SubhanAllahi al-'Azim wa bihamdihi, a date palm tree is planted for him in Paradise.\" (Tirmidhi 3464)",
      treeRef: "Date Palm in Jannah • Tirmidhi 3464",
      defaultTarget: 33,
      plantStyle: "palm",
      builtIn: true
    },
    {
      id: "builtin-subhanallah",
      name: "SubhanAllah",
      arabic: "سُبْحَانَ الله",
      meaning: "Glory be to Allah",
      desc: "One of the four seedlings of Jannah mentioned by Prophet Ibrahim (AS) on Isra' wal-Mi'raj.",
      treeRef: "Seedling of Jannah • Tirmidhi 3462",
      defaultTarget: 33,
      plantStyle: "palm",
      builtIn: true
    },
    {
      id: "builtin-alhamdulillah",
      name: "Alhamdulillah",
      arabic: "ٱلْحَمْدُ لِلَّٰهِ",
      meaning: "Praise be to Allah",
      desc: "Deep gratitude for every blessing. Paired with the Blessed Olive Tree mentioned in Surah An-Nur (24:35).",
      treeRef: "Blessed Olive • Quran 24:35",
      defaultTarget: 33,
      plantStyle: "olive",
      builtIn: true
    },
    {
      id: "builtin-allahuakbar",
      name: "Allahu Akbar",
      arabic: "الله أكبر",
      meaning: "Allah is the Greatest",
      desc: "A reminder that Allah is greater than every worry. Paired with the Pomegranate of Paradise (Surah Ar-Rahman 55:68).",
      treeRef: "Pomegranate • Quran 55:68",
      defaultTarget: 33,
      plantStyle: "pomegranate",
      builtIn: true
    },
    {
      id: "builtin-shahada",
      name: "La ilaha illAllah",
      arabic: "لَا إِلَٰهَ إِلَّا ٱللَّٰهُ",
      meaning: "There is no god but Allah",
      desc: "The declaration of faith and one of the four seedlings of Jannah. Paired with the blooming Sidr tree (Quran 56:28).",
      treeRef: "Lote / Sidr Tree • Quran 56:28",
      defaultTarget: 100,
      plantStyle: "jasmine",
      builtIn: true
    },
    {
      id: "builtin-astaghfirullah",
      name: "Astaghfirullah",
      arabic: "أَسْتَغْفِرُ ٱللَّٰهَ",
      meaning: "I seek forgiveness from Allah",
      desc: "An act of humility asking for mercy, relief, and tranquil shade.",
      treeRef: "Extended Shade • Quran 56:30",
      defaultTarget: 100,
      plantStyle: "cypress",
      builtIn: true
    },
    {
      id: "builtin-tahlil-full",
      name: "La ilaha illAllahu wahdahu la sharika lah...",
      arabic: "لَا إِلَهَ إِلَّا اللهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِير",
      meaning: "There is no god but Allah alone with no partner; to Him belongs dominion and praise, and He is over all things capable.",
      desc: "A blessed morning and evening remembrance of immense reward.",
      treeRef: "Sunlit Meadow Bloom",
      defaultTarget: 10,
      plantStyle: "sunflower",
      builtIn: true
    },
    {
      id: "builtin-ajirni",
      name: "Allahumma ajirni minan-naar",
      arabic: "اللَّهُمَّ أَجِرْنِي مِنَ النَّارِ",
      meaning: "O Allah, protect me from the Fire",
      desc: "Recited seven times after Fajr and Maghrib.",
      treeRef: "Pomegranate • Quran 55:68",
      defaultTarget: 7,
      plantStyle: "pomegranate",
      builtIn: true
    },
    {
      id: "builtin-jannah",
      name: "Allahumma inni as'alukal-Jannah",
      arabic: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْجَنَّةَ",
      meaning: "O Allah, I ask You for Paradise",
      desc: "Asking Allah for eternal peace in the gardens of Jannah.",
      treeRef: "Blessed Olive • Quran 24:35",
      defaultTarget: 3,
      plantStyle: "olive",
      builtIn: true
    },
    {
      id: "builtin-hawqala",
      name: "La hawla wa la quwwata illa billah",
      arabic: "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِٱللَّٰهِ",
      meaning: "There is no power nor strength except with Allah",
      desc: "A treasure from the treasures of Paradise.",
      treeRef: "Date Palm • Quran 55:68",
      defaultTarget: 33,
      plantStyle: "palm",
      builtIn: true
    },
    {
      id: "builtin-afuw",
      name: "Allahumma innaka 'Afuwwun tuhibbul-'afwa fa'fu 'anni",
      arabic: "اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي",
      meaning: "O Allah, You are Pardoning and love to pardon, so pardon me",
      desc: "The cherished supplication of Laylatul Qadr and quiet nights.",
      treeRef: "Sidr Blossom • Quran 56:28",
      defaultTarget: 33,
      plantStyle: "jasmine",
      builtIn: true
    },
    {
      id: "builtin-hasbi",
      name: "HasbiyAllahu la ilaha illa Huwa 'alayhi tawakkaltu...",
      arabic: "حَسْبِيَ اللهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ",
      meaning: "Allah is sufficient for me. None has the right to be worshipped except Him; upon Him I rely, and He is the Lord of the Mighty Throne.",
      desc: "Recited seven times morning and evening for serenity and trust.",
      treeRef: "Golden Bloom",
      defaultTarget: 7,
      plantStyle: "sunflower",
      builtIn: true
    }
  ];

  const QURAN_CHAPTERS = [
    "Al-Fatihah","Al-Baqarah","Ali Imran","An-Nisa","Al-Ma’idah","Al-An’am","Al-A’raf","Al-Anfal","At-Tawbah","Yunus",
    "Hud","Yusuf","Ar-Ra’d","Ibrahim","Al-Hijr","An-Nahl","Al-Isra","Al-Kahf","Maryam","Ta-Ha",
    "Al-Anbiya","Al-Hajj","Al-Mu’minun","An-Nur","Al-Furqan","Ash-Shu’ara","An-Naml","Al-Qasas","Al-Ankabut","Ar-Rum",
    "Luqman","As-Sajdah","Al-Ahzab","Saba","Fatir","Ya-Sin","As-Saffat","Sad","Az-Zumar","Ghafir",
    "Fussilat","Ash-Shura","Az-Zukhruf","Ad-Dukhan","Al-Jathiyah","Al-Ahqaf","Muhammad","Al-Fath","Al-Hujurat","Qaf",
    "Adh-Dhariyat","At-Tur","An-Najm","Al-Qamar","Ar-Rahman","Al-Waqi’ah","Al-Hadid","Al-Mujadila","Al-Hashr","Al-Mumtahanah",
    "As-Saff","Al-Jumu’ah","Al-Munafiqun","At-Taghabun","At-Talaq","At-Tahrim","Al-Mulk","Al-Qalam","Al-Haqqah","Al-Ma’arij",
    "Nuh","Al-Jinn","Al-Muzzammil","Al-Muddaththir","Al-Qiyamah","Al-Insan","Al-Mursalat","An-Naba","An-Nazi’at","Abasa",
    "At-Takwir","Al-Infitar","Al-Mutaffifin","Al-Inshiqaq","Al-Buruj","At-Tariq","Al-A’la","Al-Ghashiyah","Al-Fajr","Al-Balad",
    "Ash-Shams","Al-Layl","Ad-Duha","Ash-Sharh","At-Tin","Al-Alaq","Al-Qadr","Al-Bayyinah","Az-Zalzalah","Al-Adiyat",
    "Al-Qari’ah","At-Takathur","Al-Asr","Al-Humazah","Al-Fil","Quraysh","Al-Ma’un","Al-Kawthar","Al-Kafirun","An-Nasr",
    "Al-Masad","Al-Ikhlas","Al-Falaq","An-Nas"
  ];

  const QURAN_RECITERS = [
    { id: "ar.alafasy", name: "Mishary Alafasy" },
    { id: "ar.abdulbasitmurattal", name: "Abdul Basit Murattal" },
    { id: "ar.husary", name: "Mahmoud Khalil Al-Husary" },
    { id: "ar.minshawi", name: "Mohamed Siddiq Al-Minshawi" },
    { id: "ar.saoodshuraym", name: "Saud Al-Shuraim" }
  ];

  const POPULAR_CITIES = [
    { city: "Makkah", country: "Saudi Arabia" },
    { city: "Madinah", country: "Saudi Arabia" },
    { city: "Kuala Lumpur", country: "Malaysia" },
    { city: "Jakarta", country: "Indonesia" },
    { city: "Singapore", country: "Singapore" },
    { city: "London", country: "United Kingdom" },
    { city: "New York", country: "United States" },
    { city: "Toronto", country: "Canada" },
    { city: "Dubai", country: "United Arab Emirates" },
    { city: "Istanbul", country: "Turkey" },
    { city: "Cairo", country: "Egypt" },
    { city: "Karachi", country: "Pakistan" },
    { city: "Manila", country: "Philippines" },
    { city: "Sydney", country: "Australia" }
  ];

  global.DhikrFarmData = {
    PLANT_STYLES,
    DEFAULT_DHIKR,
    QURAN_CHAPTERS,
    QURAN_RECITERS,
    POPULAR_CITIES
  };
})(window);
