export type NodeCategory = 'primary' | 'java-cluster' | 'candidate';

export interface IndonesiaNode {
  id: string;
  name: string;
  regionLabel: string;
  corridor: string;
  category: NodeCategory;
  badgeText: string;
  lon: number; // degrees East
  lat: number; // degrees South/North (- = South, + = North)
  defaultDepthM: number;
  designCapacity: number; // baseline simulated N before expansion warning
  populationContext: string;
  hazardNote: string;
}

export const INDONESIA_NODES: IndonesiaNode[] = [
  {
    id: 'selat-makassar',
    name: 'Selat Makassar',
    regionLabel: 'Hub Utama · ALKI II',
    corridor: 'Koridor ALKI II (Kalimantan–Sulawesi)',
    category: 'primary',
    badgeText: 'Hub Utama (Default)',
    lon: 118.4,
    lat: -1.4,
    defaultDepthM: 1200,
    designCapacity: 240,
    populationContext: 'Penghubung poros tengah Nusantara (Kalimantan & Sulawesi)',
    hazardNote: 'Risiko Sesar Palu–Koro & sesar naik Selat Makassar (referensi)',
  },
  {
    id: 'selat-sunda',
    name: 'Selat Sunda (Barat Jawa)',
    regionLabel: 'Klaster Jawa · Barat',
    corridor: 'Koridor ALKI I / Barat Jawa',
    category: 'java-cluster',
    badgeText: 'Konsep Sebaran Berbasis Kepadatan Penduduk',
    lon: 105.4,
    lat: -6.2,
    defaultDepthM: 850,
    designCapacity: 200,
    populationContext: 'Akses koridor Jabodetabek–Banten & Lampung',
    hazardNote: 'Referensi zona megathrust Sunda & aktivitas vulkanik selat',
  },
  {
    id: 'laut-jawa',
    name: 'Laut Jawa (Tengah/Utara)',
    regionLabel: 'Klaster Jawa · Tengah',
    corridor: 'Koridor Laut Jawa',
    category: 'java-cluster',
    badgeText: 'Konsep Sebaran Berbasis Kepadatan Penduduk',
    lon: 110.2,
    lat: -6.1,
    defaultDepthM: 650,
    designCapacity: 200,
    populationContext: 'Melayani kepadatan pesisir utara Jawa Tengah & DIY',
    hazardNote: 'Referensi perairan dangkal (opsi vault di cekungan dalam terdekat)',
  },
  {
    id: 'timur-jawa',
    name: 'Perairan Timur Jawa',
    regionLabel: 'Klaster Jawa · Timur',
    corridor: 'Selat Madura / Selatan-Timur Jawa',
    category: 'java-cluster',
    badgeText: 'Konsep Sebaran Berbasis Kepadatan Penduduk',
    lon: 114.2,
    lat: -7.9,
    defaultDepthM: 1100,
    designCapacity: 200,
    populationContext: 'Mendukung aglomerasi Jawa Timur–Bali bagian barat',
    hazardNote: 'Referensi palung selatan Jawa & selat strategis antar-pulau',
  },
  {
    id: 'sumatra-barat',
    name: 'Sumatra Barat (ALKI I)',
    regionLabel: 'Kandidat · Barat',
    corridor: 'Koridor ALKI I / Samudra Hindia',
    category: 'candidate',
    badgeText: 'Kandidat Simulasi (Belum Final)',
    lon: 99.6,
    lat: -1.2,
    defaultDepthM: 1450,
    designCapacity: 160,
    populationContext: 'Koridor pesisir barat Sumatra & dukungan deteksi tsunami',
    hazardNote: 'Zona subduksi aktif Mentawai–Sumatra (referensi)',
  },
  {
    id: 'bali-lombok',
    name: 'Bali–Lombok (ALKI III)',
    regionLabel: 'Kandidat · Tengah-Selatan',
    corridor: 'Koridor ALKI III / Selat Lombok',
    category: 'candidate',
    badgeText: 'Kandidat Simulasi (Belum Final)',
    lon: 115.8,
    lat: -8.6,
    defaultDepthM: 1300,
    designCapacity: 160,
    populationContext: 'Koridor Bali–Nusa Tenggara & alur pelayaran internasional',
    hazardNote: 'Referensi busur belakang Flores & palung Lombok',
  },
  {
    id: 'maluku-banda',
    name: 'Koridor Maluku / Banda',
    regionLabel: 'Kandidat · Timur-Tengah',
    corridor: 'Laut Banda (ALKI III)',
    category: 'candidate',
    badgeText: 'Kandidat Simulasi (Belum Final)',
    lon: 128.4,
    lat: -4.2,
    defaultDepthM: 2200,
    designCapacity: 140,
    populationContext: 'Hub riset laut dalam & biodiversitas Kepulauan Maluku',
    hazardNote: 'Referensi Cekungan Banda & subduksi lengkung timur',
  },
  {
    id: 'papua-sorong',
    name: 'Koridor Papua / Sorong',
    regionLabel: 'Kandidat · Timur',
    corridor: 'Perairan Kepala Burung Papua',
    category: 'candidate',
    badgeText: 'Kandidat Simulasi (Belum Final)',
    lon: 131.6,
    lat: -0.9,
    defaultDepthM: 1250,
    designCapacity: 140,
    populationContext: 'Penyangga timur Indonesia & koridor konservasi terumbu',
    hazardNote: 'Referensi Sesar Sorong & sesar geser utara Papua',
  },
];

export interface MapOverlayState {
  alki: boolean;
  faults: boolean;
  population: boolean;
  cables: boolean;
  showCandidates: boolean;
}

/**
 * Converts geographic lon/lat (Indonesia bbox roughly 94..142E, -11..6N)
 * onto the 3D relief map coordinate system (X = east, Z = south).
 */
export function geoToMapXZ(lon: number, lat: number): [number, number] {
  const x = (lon - 118.0) * 1.48;
  const z = (-lat - 2.6) * 1.65;
  return [x, z];
}

// Simplified clean coastline polygons [lon, lat] for major Indonesian islands
export const INDONESIA_ISLANDS: Array<{ name: string; color: string; poly: Array<[number, number]> }> = [
  {
    name: 'Sumatra',
    color: '#2c5a52',
    poly: [
      [95.3, 5.5], [97.4, 4.9], [98.9, 3.6], [100.6, 2.0], [102.2, 0.7],
      [103.6, -0.6], [104.9, -2.2], [105.9, -4.1], [105.8, -5.8],
      [104.5, -5.7], [103.1, -4.3], [101.3, -2.6], [100.1, -0.9],
      [98.6, 1.3], [96.9, 3.2], [95.4, 4.5],
    ],
  },
  {
    name: 'Jawa',
    color: '#34665c',
    poly: [
      [105.9, -6.0], [107.6, -6.2], [109.2, -6.8], [111.0, -6.7],
      [112.9, -7.1], [114.5, -7.9], [114.4, -8.7], [112.4, -8.4],
      [110.2, -8.0], [108.0, -7.6], [106.1, -7.0],
    ],
  },
  {
    name: 'Kalimantan',
    color: '#2a564f',
    poly: [
      [109.0, 1.4], [111.0, 1.6], [113.8, 2.1], [115.6, 3.6], [117.7, 3.9],
      [118.8, 2.0], [117.7, 0.2], [116.5, -1.5], [116.1, -3.5], [114.5, -3.4],
      [112.2, -3.1], [110.3, -2.8], [109.3, -0.8],
    ],
  },
  {
    name: 'Sulawesi',
    color: '#316259',
    poly: [
      [119.5, -5.4], [120.5, -4.4], [121.6, -2.8], [123.5, -0.9], [125.0, 1.4],
      [123.2, 0.7], [121.0, 0.5], [119.8, 0.9], [119.2, -0.8], [118.9, -2.5],
      [119.3, -4.1],
    ],
  },
  {
    name: 'Bali',
    color: '#36685d',
    poly: [[114.5, -8.1], [115.7, -8.2], [115.6, -8.8], [114.6, -8.6]],
  },
  {
    name: 'Lombok–NTB–NTT',
    color: '#346359',
    poly: [[116.0, -8.3], [119.2, -8.4], [123.0, -8.4], [123.8, -10.1], [121.0, -9.7], [118.5, -9.0], [116.1, -8.9]],
  },
  {
    name: 'Halmahera',
    color: '#2e5d54',
    poly: [[127.6, 1.6], [128.7, 1.4], [128.5, -0.4], [127.8, -0.7], [127.5, 0.5]],
  },
  {
    name: 'Seram / Maluku',
    color: '#2e5d54',
    poly: [[127.8, -2.9], [130.8, -3.2], [130.6, -3.8], [127.9, -3.6]],
  },
  {
    name: 'Papua',
    color: '#28524b',
    poly: [
      [130.9, -1.2], [133.4, -0.7], [135.4, -2.0], [138.2, -2.3], [141.0, -2.7],
      [141.0, -8.8], [138.8, -8.3], [136.5, -5.2], [134.2, -4.1], [132.4, -2.8],
      [131.0, -2.0],
    ],
  },
];

// ALKI I, II, III maritime corridors [lon, lat]
export const ALKI_ROUTES: Array<{ name: string; color: number; pts: Array<[number, number]> }> = [
  {
    name: 'ALKI I',
    color: 0x38bdf8,
    pts: [[105.0, -8.8], [105.6, -6.0], [106.4, -3.2], [107.6, 0.8], [108.5, 4.8]],
  },
  {
    name: 'ALKI II',
    color: 0x2dd4bf,
    pts: [[116.0, -10.2], [116.0, -7.8], [117.2, -4.6], [118.4, -1.4], [119.5, 1.9], [121.0, 5.2]],
  },
  {
    name: 'ALKI III',
    color: 0x60a5fa,
    pts: [[126.5, -10.2], [126.8, -6.5], [127.8, -3.2], [129.0, 0.4], [130.5, 4.6]],
  },
];

// Reference megathrust / fault lines [lon, lat]
export const FAULT_LINES: Array<{ name: string; pts: Array<[number, number]> }> = [
  {
    name: 'Subduksi Sumatra–Jawa–Bali',
    pts: [
      [94.2, 4.2], [96.6, 1.4], [99.4, -2.4], [102.6, -5.8], [106.2, -8.4],
      [110.2, -9.8], [114.6, -10.2], [119.2, -10.4], [124.2, -10.6],
    ],
  },
  {
    name: 'Sesar Palu–Koro / Makassar',
    pts: [[119.8, 0.8], [119.9, -0.9], [120.2, -2.8], [120.8, -3.9]],
  },
  {
    name: 'Lengkung Banda',
    pts: [[126.2, -8.8], [129.8, -7.8], [132.0, -5.8], [131.6, -3.5], [128.4, -2.4]],
  },
  {
    name: 'Sesar Sorong',
    pts: [[127.0, -1.2], [131.4, -0.8], [135.2, -1.4]],
  },
];

// Schematic population density markers [lon, lat, weight 0..1]
export const POPULATION_CLUSTERS: Array<[number, number, number]> = [
  [106.8, -6.3, 1.0],  // Jabodetabek
  [108.5, -6.9, 0.8],  // Jabar
  [110.4, -7.2, 0.92], // Jateng-DIY
  [112.7, -7.5, 0.95], // Jatim
  [99.6, 2.2, 0.55],   // Sumut
  [104.5, -3.5, 0.52], // Sumsel-Lampung
  [119.4, -5.0, 0.6],  // Makassar
  [116.8, -1.3, 0.48], // Balikpapan/IKN
  [115.2, -8.6, 0.56], // Bali
  [128.2, -3.7, 0.34], // Ambon
  [131.3, -0.9, 0.3],  // Sorong
];
