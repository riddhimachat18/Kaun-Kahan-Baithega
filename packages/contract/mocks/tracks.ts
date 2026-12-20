/**
 * Jukebox track fixture (backend spec section 4.3, route 53). The MVP serves the same
 * shape from apps/web/public/tracks/tracks.json; these entries mirror the placeholder
 * files Phase 2 drops into apps/web/public/tracks/. Licence and source are recorded
 * per track so the demo video stays claim-free.
 */
export const MOCK_TRACKS = [
  {
    id: "dhol-baraat",
    title: "Dhol Baraat",
    titleHi: "ढोल बारात",
    mood: "baraat",
    durationSec: 172,
    file: "/tracks/dhol-baraat.mp3",
    license: "Pixabay Content License",
    source: "https://pixabay.com/music/search/dhol/",
  },
  {
    id: "shehnai-vivah",
    title: "Shehnai Vivah",
    titleHi: "शहनाई विवाह",
    mood: "shehnai",
    durationSec: 203,
    file: "/tracks/shehnai-vivah.mp3",
    license: "Pixabay Content License",
    source: "https://pixabay.com/music/search/shehnai/",
  },
  {
    id: "sangeet-dhamaka",
    title: "Sangeet Dhamaka",
    titleHi: "संगीत धमाका",
    mood: "sangeet",
    durationSec: 186,
    file: "/tracks/sangeet-dhamaka.mp3",
    license: "YouTube Audio Library",
    source: "https://studio.youtube.com/channel/audio",
  },
  {
    id: "mehendi-humming",
    title: "Mehendi Humming",
    titleHi: "मेहंदी हमिंग",
    mood: "mehendi",
    durationSec: 154,
    file: "/tracks/mehendi-humming.mp3",
    license: "YouTube Audio Library",
    source: "https://studio.youtube.com/channel/audio",
  },
  {
    id: "bhangra-blast",
    title: "Bhangra Blast",
    titleHi: "भांगड़ा ब्लास्ट",
    mood: "sangeet",
    durationSec: 168,
    file: "/tracks/bhangra-blast.mp3",
    license: "Pixabay Content License",
    source: "https://pixabay.com/music/search/bhangra/",
  },
  {
    id: "baraat-swagat",
    title: "Baraat Swagat",
    titleHi: "बारात स्वागत",
    mood: "baraat",
    durationSec: 141,
    file: "/tracks/baraat-swagat.mp3",
    license: "Pixabay Content License",
    source: "https://pixabay.com/music/search/wedding/",
  },
];
