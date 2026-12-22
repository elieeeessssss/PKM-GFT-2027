export type ViewMode = 'map' | 'node';

export type SystemMode = 'damai' | 'lockdown' | 'pemulihan';

export type ScenarioId =
  | 'damai'
  | 'tsunami'
  | 'lockdown'
  | 'sabotage'
  | 'flood'
  | 'overcapacity';

export type CameraPresetId =
  | 'map'
  | 'overview'
  | 'depth'
  | 'vault'
  | 'comms';

export type ModuleId =
  | 'shallow-hub'
  | 'helipad'
  | 'hub'
  | 'unit-1'
  | 'unit-2'
  | 'unit-3'
  | 'unit-4'
  | 'leo-buoy';

export interface LayerState {
  bathymetry: boolean;
  comms: boolean;
  helipad: boolean;
  labels: boolean;
  leoBuoy: boolean;
  volumetrics: boolean;
  uwoc: boolean;
  acoustic: boolean;
  miVlf: boolean;
}

export interface MasterParameters {
  capacity: string;
  optimumDepth: string;
  isolationDuration: string;
}

export const DEFAULT_PARAMETER_TEXT = 'Belum dikunci — konsultasi 24–27 Des';

export const DEFAULT_MASTER_PARAMS: MasterParameters = {
  capacity: DEFAULT_PARAMETER_TEXT,
  optimumDepth: DEFAULT_PARAMETER_TEXT,
  isolationDuration: DEFAULT_PARAMETER_TEXT,
};

export interface ClosedLoopIO {
  energi: string;
  air: string;
  pangan: string;
  limbah: string;
}

export interface ModuleSpec {
  id: ModuleId;
  shortLabel: string;
  code: string;
  title: string;
  zone: 'Zona Dangkal' | 'Deep Vault' | 'Lapisan Komunikasi';
  hullType: string;
  role: string;
  highlights: string[];
  internalSubsystems: string[];
  closedLoop: ClosedLoopIO;
}

export const MODULE_SPECS: Record<ModuleId, ModuleSpec> = {
  'shallow-hub': {
    id: 'shallow-hub',
    shortLabel: 'Shallow Hub',
    code: 'SH',
    title: 'Shallow Hub · Riset & Restorasi Pesisir',
    zone: 'Zona Dangkal',
    hullType: 'Platform semi-tenggelam · kubah geodesik & trunk berlapis baja',
    role: 'Simpul riset kelautan aktif, restorasi karbon biru (mangrove, lamun, terumbu karang), serta dermaga transfer logistik permukaan dengan jalur trunk terkubur & berlapis baja menuju Deep Vault.',
    highlights: [
      'Kubah observasi geodesik untuk pemantauan ekologi pesisir real-time',
      'Grid 5 rak pembibitan terumbu karang, lamun & turbin arus pasang mikro',
      'Trunk daya/optik berlapis baja (armored-and-buried) ke zona dalam',
    ],
    internalSubsystems: [
      'Konsol riset oseanografi & pengolah citra terumbu',
      'Baterai buffer litium-laut & konverter surya bifasial',
      'Kompartemen moonpool untuk peluncuran ROV restorasi karang',
    ],
    closedLoop: {
      energi: 'Panel surya laut bifasial, turbin pasang mikro & OTEC/kabel pantai',
      air: 'Desalinasi skala ringan & penampungan kondensat terfilter',
      pangan: 'Logistik suplai pesisir & dukungan budidaya karbon biru',
      limbah: 'Limbah domestik/organik dipilah & diolah tanpa B3 medis',
    },
  },
  helipad: {
    id: 'helipad',
    shortLabel: 'Helipad',
    code: 'HP',
    title: 'Floating Helipad Modular (Opsional)',
    zone: 'Zona Dangkal',
    hullType: 'Ponton oktagonal komposit · transfer udara darurat sementara',
    role: 'Landasan apung modular untuk transfer krisis sementara bagi helikopter berat, eVTOL/VTOL, dan pesawat amfibi di dekat Shallow Hub. Bukan atap bandara permanen di atas Deep Vault.',
    highlights: [
      'Mendukung mobilisasi cepat helikopter berat, eVTOL/VTOL & pesawat amfibi',
      'Cincin lampu pendaratan sekuensial bertenaga surya & penunjuk angin',
      'Terpisah secara geologis dari Deep Vault guna menjaga profil risiko',
    ],
    internalSubsystems: [
      'Sel apung kompartemen ganda anti-bocor',
      'Kontroler pencahayaan pendekatan optik otomatis',
      'Peredam gelombang pasif & tambat empat titik',
    ],
    closedLoop: {
      energi: 'Lampu dek mandiri bertenaga surya & tautan kabel ke Shallow Hub',
      air: 'Drainase air hujan dek dengan perangkap hidrokarbon sederhana',
      pangan: 'Jalur transit kargo/benih cepat (tanpa gudang jangka panjang)',
      limbah: 'Penanganan residu operasional non-medis di dermaga utama',
    },
  },
  hub: {
    id: 'hub',
    shortLabel: 'HUB Pusat',
    code: 'HUB',
    title: 'Central HUB · Komando & Buoyancy Control',
    zone: 'Deep Vault',
    hullType: 'Bola tekan HY-steel/titanium/CFRP · pelapis anekoik',
    role: 'Simpul kendali pusat Deep Vault yang mengelola navigasi tekanan, kendali daya apung variabel (variable buoyancy), bus daya, inti perutean AI, serta koneksi radial ke 4 unit utama.',
    highlights: [
      '4 terowongan tekan radial + cincin rangka struktural penghubung unit',
      'Louver pelindung hidrolik otomatis menutup saat Instant Lockdown',
      'Tahan peredaman kolom air & terpisah secara geologis dari pantai',
    ],
    internalSubsystems: [
      'Meja komando holografik batimetri 3D & kontrol ballast',
      'Tulang punggung routing serat optik AI berlapis ganda',
      'Poros distribusi daya DC menengah & bus pendingin tertutup',
    ],
    closedLoop: {
      energi: 'Bus daya utama DC tegangan menengah & pengalih beban otomatis',
      air: 'Manifold distribusi air tawar & loop pendingin air laut tertutup',
      pangan: 'Distribusi logistik melalui koridor hub (tanpa produksi utama)',
      limbah: 'Sensor kualitas udara/CO₂ & pengatur sirkulasi menuju Unit 4',
    },
  },
  'unit-1': {
    id: 'unit-1',
    shortLabel: 'Unit 1',
    code: 'U1',
    title: 'Unit 1 · Riset & Sensor (Tsunameter)',
    zone: 'Deep Vault',
    hullType: 'Silinder ujung hemisferis · HY-steel/titanium anekoik',
    role: 'Laboratorium bioteknologi kelautan, teluk uji lingkar tertutup, serta simpul cable-based tsunameter untuk deteksi dini anomali tekanan kolom air dan gelombang tsunami.',
    highlights: [
      'Tripod tsunameter berbasis kabel terhubung umbilical berlapis baja',
      'Teluk uji bioteknologi laut dalam & array hidrofon presisi tinggi',
      'Tautan optik serat ke jaringan ring/mesh nasional & AI routing',
    ],
    internalSubsystems: [
      'Rak server akuisisi seismik & pemrosesan sinyal akustik',
      'Meja optik spektrometri & teluk uji bioteknologi tertutup',
      'Panel patch serat optik bawah laut bertekanan',
    ],
    closedLoop: {
      energi: 'Suplai teratur dari bus HUB dengan UPS instrumen lokal',
      air: 'Air pendingin rak instrumen dalam loop tertutup bebas kebocoran',
      pangan: 'Tidak memproduksi pangan; konsumsi terhitung pada beban kru jaga',
      limbah: 'Limbah laboratorium non-B3 medis dinetralkan & dikompaksi di Unit 4',
    },
  },
  'unit-2': {
    id: 'unit-2',
    shortLabel: 'Unit 2',
    code: 'U2',
    title: 'Unit 2 · Evakuasi Selektif & Hunian',
    zone: 'Deep Vault',
    hullType: 'Silinder ujung hemisferis · airlock & hyperbaric docking pod',
    role: 'Ruang hunian selektif dengan pencahayaan sirkadian, elemen biofilik, airlock, serta hyperbaric docking pod khusus transfer tekanan penyelam. Dirancang TANPA klinik medis atau klinik terapi hiperbarik.',
    highlights: [
      'Hyperbaric docking pod murni untuk transfer tekanan (bukan klinik)',
      'Pencahayaan sirkadian hangat-biofilik di dalam interior irisan cangkang',
      'Bukan untuk evakuasi massal; kapasitas terbatas sesuai parameter terkunci',
    ],
    internalSubsystems: [
      'Kuartir hunian modular dengan lampu sirkadian & panel biofilik',
      'Sekat kedap airlock & sistem scrubber CO₂ sirkulasi tertutup',
      'Kontrol transfer tekanan manual tanpa peralatan klinik medis',
    ],
    closedLoop: {
      energi: 'Sistem HVAC, scrubber CO₂, dan pencahayaan sirkadian hemat daya',
      air: 'Sirkulasi ulang kondensat & pasokan air bersih dari Unit 4',
      pangan: 'Area konsumsi terintegrasi dengan hasil mikroalga Unit 3',
      limbah: 'Greywater & sampah domestik organik ke Unit 4 (tanpa limbah B3 medis)',
    },
  },
  'unit-3': {
    id: 'unit-3',
    shortLabel: 'Unit 3',
    code: 'U3',
    title: 'Unit 3 · Pangan & Bank Benih Kriogenik',
    zone: 'Deep Vault',
    hullType: 'Silinder ujung hemisferis · fotobioreaktor & krio-vault',
    role: 'Sistem ketahanan pangan lingkar tertutup berbasis fotobioreaktor mikroalga, rak kecambah/hidroponik, dan bank benih kriogenik (< -150°C) dengan catatan perbedaan benih ortodoks vs rekalsitran.',
    highlights: [
      'Array tabung fotobioreaktor mikroalga ber-LED hijau (±80–442 L/orang)',
      'Rak kecambah & hidroponik bertingkat untuk gizi mikro cepat',
      'Krio-vault < -150°C: benih ortodoks (krio panjang) vs rekalsitran (kultur jaringan)',
    ],
    internalSubsystems: [
      'Kolom vertikal fotobioreaktor mikroalga spektrum terkendali',
      'Rak hidroponik/kecambah LED & loop pemulihan uap air',
      'Drum penyimpanan dewar kriogenik (< -150°C) terisolasi ganda',
    ],
    closedLoop: {
      energi: 'Beban puncak terkelola untuk pendingin kriogenik & pencahayaan alga',
      air: 'Media kultur tertutup bersirkulasi ulang dengan pemulihan kondensat',
      pangan: 'Output utama biomassa mikroalga, kecambah & arsip benih < -150°C',
      limbah: 'Biomassa sisa & nutrien didaur ulang menjadi umpan kultur & biogas',
    },
  },
  'unit-4': {
    id: 'unit-4',
    shortLabel: 'Unit 4',
    code: 'U4',
    title: 'Unit 4 · Daya, Data Faraday & Dok Otonom',
    zone: 'Deep Vault',
    hullType: 'Silinder ujung hemisferis · sangkar Faraday & hanggar AUV/ROV',
    role: 'Bank baterai/fuel cell, brankas data cold-storage berlapis Faraday tahan EMP, unit desalinasi SWRO & pengolahan limbah tertutup (tanpa B3 medis), serta dok untuk cargo AUV, ROV restorasi karang, dan kapsul transfer.',
    highlights: [
      'Bank baterai/fuel cell modular + brankas data cold-storage Faraday EMP-proof',
      'SWRO & pengolahan limbah terpisah (greywater/blackwater, nitrifikasi N–P, biogas)',
      'Dok otonom: cargo AUV, ROV restorasi karang & kapsul transfer',
    ],
    internalSubsystems: [
      'Blade baterai/fuel cell berpendingin dielektrik & pengisi induktif',
      'Monolit penyimpanan data dingin berlapis perisai tembaga Faraday',
      'Membran SWRO, nitrifikasi N–P, biogas & penangkapan CO₂ tertutup',
    ],
    closedLoop: {
      energi: 'Cadangan baterai/fuel cell untuk mode Instant Lockdown',
      air: 'Desalinasi SWRO, dispersi brine terpantau & kontrol biofouling',
      pangan: 'Mensuplai air bersih hasil pemurnian ke Unit 2 & Unit 3',
      limbah: 'Aliran terpisah greywater/blackwater, biogas, tanpa limbah B3 medis',
    },
  },
  'leo-buoy': {
    id: 'leo-buoy',
    shortLabel: 'Buoy LEO',
    code: 'LEO',
    title: 'LEO Pop-Up Buoy (Burst Singkat)',
    zone: 'Lapisan Komunikasi',
    hullType: 'Pelampung spar titanium · tautan burst satelit LEO',
    role: 'Pelampung komunikasi satelit orbit rendah (LEO) yang melakukan burst singkat ke permukaan saat jendela aman terbuka, dan otomatis ditarik turun di bawah thermocline selama Instant Lockdown.',
    highlights: [
      'Uplink burst singkat ke konstelasi satelit LEO saat dibutuhkan',
      'Winch otomatis menarik pelampung menjauhi permukaan saat Lockdown',
      'Cadangan multi-moda bersama UWOC (450–520 nm), Akustik & MI/VLF-ELF',
    ],
    internalSubsystems: [
      'Antena phased-array LEO terkompensasi goyangan gelombang',
      'Winch Kevlar-serat bermotor torsi tinggi kedap air',
      'Transponder cadangan optik-akustik-MI di bawah thermocline',
    ],
    closedLoop: {
      energi: 'Daya suplai umbilical tegangan rendah & baterai lokal kedap tekan',
      air: 'Tidak berlaku (instrumen tersegel tekanan dalam)',
      pangan: 'Tidak berlaku',
      limbah: 'Tidak berlaku (tanpa limbah operasional)',
    },
  },
};

export interface ScenarioPreset {
  id: ScenarioId;
  label: string;
  shortLabel: string;
  systemMode: SystemMode;
  cableCut: boolean;
  helipadOn: boolean;
  leoOn: boolean;
  targetN?: number;
  summary: string;
}

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'damai',
    label: 'Damai (Operasi Dual-Use Normal)',
    shortLabel: 'Damai Normal',
    systemMode: 'damai',
    cableCut: false,
    helipadOn: true,
    leoOn: true,
    summary: 'Shallow Hub aktif, riset kelautan, blue carbon & OTEC berjalan normal.',
  },
  {
    id: 'tsunami',
    label: 'Gempa/Megathrust + Tsunami',
    shortLabel: 'Gempa + Tsunami',
    systemMode: 'pemulihan',
    cableCut: false,
    helipadOn: true,
    leoOn: true,
    summary: 'Cable-based tsunameter siaga penuh, evakuasi selektif & floating helipad aktif.',
  },
  {
    id: 'lockdown',
    label: 'Instant Lockdown & Badai/EMP',
    shortLabel: 'Lockdown + EMP',
    systemMode: 'lockdown',
    cableCut: false,
    helipadOn: false,
    leoOn: true,
    summary: 'Segel otomatis, thermocline peredam kolom air, Faraday EMP-proof aktif, buoy ditarik turun.',
  },
  {
    id: 'sabotage',
    label: 'Sabotase / Kabel Putus (AI Reroute)',
    shortLabel: 'Kabel Putus',
    systemMode: 'pemulihan',
    cableCut: true,
    helipadOn: true,
    leoOn: true,
    summary: 'Trunk utara terputus; AI mengalihkan ke wet-mate selatan + UWOC/Akustik/MI/LEO burst.',
  },
  {
    id: 'flood',
    label: 'Krisis Pedalaman / Banjir Bandang',
    shortLabel: 'Banjir Bandang',
    systemMode: 'damai',
    cableCut: false,
    helipadOn: true,
    leoOn: true,
    summary: 'Transfer udara modular (helikopter berat/eVTOL/amfibi) & logistik benih/air aktif.',
  },
  {
    id: 'overcapacity',
    label: 'Lonjakan Evakuasi (Over-Capacity)',
    shortLabel: 'Over-Capacity',
    systemMode: 'pemulihan',
    cableCut: false,
    helipadOn: true,
    leoOn: true,
    targetN: 650,
    summary: 'N melebihi kapasitas desain; tampilkan bottleneck O₂/hunian/airlock & opsi realokasi.',
  },
];

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'map',
    label: 'Peta Indonesia',
    position: [0, 32, 34],
    target: [0, 0, 1],
  },
  {
    id: 'overview',
    label: 'Overview Simpul',
    position: [-4, 17, 57],
    target: [2, -8.5, 0],
  },
  {
    id: 'depth',
    label: 'Potongan Kedalaman',
    position: [2, -6.5, 58],
    target: [2, -10.5, 0],
  },
  {
    id: 'vault',
    label: 'Detail 1 HUB + 4 Unit',
    position: [29, -4.5, 29.5],
    target: [20, -15.0, 2],
  },
  {
    id: 'comms',
    label: 'Jaringan & AI Reroute',
    position: [2, 6, 44],
    target: [3, -10.0, 0],
  },
];

export const DISCLAIMER_TEXT =
  'Simulasi konseptual PKM-GFT ARCH-SHIELD — parameter N, X, Y bersifat simulatif sebelum dikunci; bukan klaim stealth mutlak atau evakuasi massal.';
