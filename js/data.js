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
      id: "builtin-subhanallah",
      name: "SUBHANALLAH",
      arabic: "سُبْحَانَ الله",
      meaning: "Glory be to Allah",
      desc: "Acknowledging that God is perfect, free from any flaws, and far above any earthly limitations.",
      defaultTarget: 33,
      plantStyle: "palm",
      builtIn: true
    },
    {
      id: "builtin-alhamdulillah",
      name: "ALHAMDULILLAH",
      arabic: "ٱلْحَمْدُ لِلَّٰهِ",
      meaning: "Praise be to Allah",
      desc: "An expression of deep gratitude and recognition that all blessings, big and small, come from Him.",
      defaultTarget: 33,
      plantStyle: "olive",
      builtIn: true
    },
    {
      id: "builtin-allahuakbar",
      name: "ALLAHUAKBAR",
      arabic: "الله أكبر",
      meaning: "Allah is the Greatest",
      desc: "A reminder that God is greater than any challenge, worry, or worldly power we face.",
      defaultTarget: 33,
      plantStyle: "pomegranate",
      builtIn: true
    },
    {
      id: "builtin-shahada",
      name: "LA ILAHA ILLALLAH",
      arabic: "لَا إِلَٰهَ إِلَّا ٱللَّٰهُ",
      meaning: "There is no god but Allah",
      desc: "The Shahada, the declaration of faith, and the core belief in the absolute oneness of God.",
      defaultTarget: 33,
      plantStyle: "jasmine",
      builtIn: true
    },
    {
      id: "builtin-astaghfirullah",
      name: "ASTAGHFIRULLAH",
      arabic: "أَسْتَغْفِرُ ٱللَّٰهَ",
      meaning: "I seek forgiveness from Allah",
      desc: "An act of humility, asking for mercy and the wiping away of mistakes and shortcomings.",
      defaultTarget: 33,
      plantStyle: "cypress",
      builtIn: true
    },
    {
      id: "builtin-tahlil-full",
      name: "LAA ILAAHA ILLALLAHU WAHDAHU LAA SYARIKALAH, LAHUL-MULKU WALAHUL-HAMDU YUHYI WAYUMITU WAHUWA ‘ALAA KULLI SHAI’IN QADIRR",
      arabic: "لَا إِلَهَ إِلَّا اللهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِير",
      meaning: "",
      desc: "There is no god but Allah, the One True. There is no partner for Him. To Him belong all kingdoms and all praise. He gives life and causes death. He is Almighty over all things.",
      defaultTarget: 10,
      plantStyle: "sunflower",
      builtIn: true
    },
    {
      id: "builtin-ajirni",
      name: "ALLAHUMA AJIRNI MINAN NAAR",
      arabic: "اللَّهُمَّ أَجِرْنِي مِنَ النَّارِ",
      meaning: "O Allah, save me from the fire",
      desc: "",
      defaultTarget: 7,
      plantStyle: "pomegranate",
      builtIn: true
    },
    {
      id: "builtin-jannah",
      name: "ALLAHUMMA INNI AS’ALUKAL-JANNAH",
      arabic: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْجَنَّةَ",
      meaning: "O Allah, I ask You for Paradise",
      desc: "",
      defaultTarget: 3,
      plantStyle: "olive",
      builtIn: true
    },
    {
      id: "builtin-hawqala",
      name: "LĀ ḤAWLA WA LĀ QUWWATA ILLĀ BILLĀH",
      arabic: "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِٱللَّٰهِ",
      meaning: "There is no power and no strength except with Allah.",
      desc: "",
      defaultTarget: 33,
      plantStyle: "palm",
      builtIn: true
    },
    {
      id: "builtin-afuw",
      name: "ALLAHUMMA INNAKA AFFUWUN TUHIBBUL AFWA FAFU ANNII",
      arabic: "اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي",
      meaning: "O Allah, You are the Pardoner, You love to pardon, so pardon me.",
      desc: "",
      defaultTarget: 33,
      plantStyle: "jasmine",
      builtIn: true
    },
    {
      id: "builtin-hasbi",
      name: "HASBIYALLAHU LAA ILAAHA ILLA HUWA ALAYHI TAWAKKALTU WA HUWA RABBUL ARSHIL ADHEEM",
      arabic: "حَسْبِيَ اللهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ",
      meaning: "Allah is sufficient for me.",
      desc: "There is none worthy of worship but Him. I place my trust in Him. He is the Lord of the Majestic Throne.",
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
    { id: "ar.alafasy", name: "Mishary Rashid Alafasy", qdcId: 7 },
    { id: "ar.mahermuaiqly", name: "Maher Al Muaiqly" },
    { id: "ar.abdurrahmaansudais", name: "Abdurrahman As-Sudais", qdcId: 3 },
    { id: "ar.saoodshuraym", name: "Saud Al-Shuraim", qdcId: 10 },
    { id: "ar.husary", name: "Mahmoud Khalil Al-Husary", qdcId: 6 },
    { id: "ar.husarymujawwad", name: "Al-Husary (Mujawwad)", qdcId: 6 },
    { id: "ar.abdulbasitmurattal", name: "Abdul Basit (Murattal)", qdcId: 2 },
    { id: "ar.abdulsamad", name: "Abdul Basit (Mujawwad)", qdcId: 1 },
    { id: "ar.minshawi", name: "Mohamed Siddiq Al-Minshawi", qdcId: 9 },
    { id: "ar.minshawimujawwad", name: "Al-Minshawi (Mujawwad)", qdcId: 9 },
    { id: "ar.hudhaify", name: "Ali Al-Hudhaify" },
    { id: "ar.shaatree", name: "Abu Bakr Ash-Shaatree", qdcId: 4 },
    { id: "ar.ahmedajamy", name: "Ahmed ibn Ali Al-Ajamy" },
    { id: "ar.hanirifai", name: "Hani Ar-Rifai", qdcId: 5 },
    { id: "ar.muhammadayyoub", name: "Muhammad Ayyoub" },
    { id: "ar.muhammadjibreel", name: "Muhammad Jibreel" },
    { id: "ar.abdullahbasfar", name: "Abdullah Basfar" },
    { id: "ar.aymanswoaid", name: "Ayman Sowaid (Tajweed)" },
    { id: "ar.ibrahimakhbar", name: "Ibrahim Akhdar" }
  ];

  const QURAN_TRANSLATIONS = [
    { id: "en.itani", name: "Clear Qur'an (Talal Itani — Lewis Voice)" },
    { id: "en.sahih", name: "Saheeh International (Ibrahim Walk)" },
    { id: "en.wahiduddin", name: "Wahiduddin Khan (Smooth Modern)" },
    { id: "en.asad", name: "Muhammad Asad (Literary)" },
    { id: "en.yusufali", name: "Abdullah Yusuf Ali (Classic)" },
    { id: "en.pickthall", name: "Marmaduke Pickthall (Concise)" },
    { id: "en.hilali", name: "Al-Hilali & Muhsin Khan (Detailed)" }
  ];

  const POPULAR_CITIES = [
    // Proper Philippine cities first (with coordinates for accurate city matching!)
    { city: "Manila", country: "Philippines", lat: 14.5995, lng: 120.9842 },
    { city: "Quezon City", country: "Philippines", lat: 14.6760, lng: 121.0437 },
    { city: "Makati", country: "Philippines", lat: 14.5547, lng: 121.0244 },
    { city: "Taguig", country: "Philippines", lat: 14.5176, lng: 121.0509 },
    { city: "Pasig", country: "Philippines", lat: 14.5764, lng: 121.0851 },
    { city: "Cebu City", country: "Philippines", lat: 10.3157, lng: 123.8854 },
    { city: "Davao City", country: "Philippines", lat: 7.1907, lng: 125.4553 },
    { city: "Zamboanga City", country: "Philippines", lat: 6.9214, lng: 122.0790 },
    { city: "Marawi City", country: "Philippines", lat: 8.0000, lng: 124.2928 },
    { city: "Cotabato City", country: "Philippines", lat: 7.2236, lng: 124.2464 },
    { city: "Iloilo City", country: "Philippines", lat: 10.7202, lng: 122.5621 },
    { city: "Cagayan de Oro", country: "Philippines", lat: 8.4542, lng: 124.6319 },
    { city: "Baguio City", country: "Philippines", lat: 16.4023, lng: 120.5960 },
    { city: "General Santos", country: "Philippines", lat: 6.1164, lng: 125.1716 },
    { city: "Bacolod", country: "Philippines", lat: 10.6765, lng: 122.9509 },
    // Major international cities
    { city: "Makkah", country: "Saudi Arabia", lat: 21.3891, lng: 39.8579 },
    { city: "Madinah", country: "Saudi Arabia", lat: 24.5247, lng: 39.5692 },
    { city: "Kuala Lumpur", country: "Malaysia", lat: 3.1390, lng: 101.6869 },
    { city: "Jakarta", country: "Indonesia", lat: -6.2088, lng: 106.8456 },
    { city: "Singapore", country: "Singapore", lat: 1.3521, lng: 103.8198 },
    { city: "Dubai", country: "United Arab Emirates", lat: 25.2048, lng: 55.2708 },
    { city: "Istanbul", country: "Turkey", lat: 41.0082, lng: 28.9784 },
    { city: "Cairo", country: "Egypt", lat: 30.0444, lng: 31.2357 },
    { city: "London", country: "United Kingdom", lat: 51.5072, lng: -0.1276 },
    { city: "New York", country: "United States", lat: 40.7128, lng: -74.0060 },
    { city: "Toronto", country: "Canada", lat: 43.6532, lng: -79.3832 },
    { city: "Sydney", country: "Australia", lat: -33.8688, lng: 151.2093 }
  ];

  global.DhikrFarmData = {
    PLANT_STYLES,
    DEFAULT_DHIKR,
    QURAN_CHAPTERS,
    QURAN_RECITERS,
    QURAN_TRANSLATIONS,
    POPULAR_CITIES
  };
})(window);
