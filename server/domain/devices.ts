import type { PortId } from './ports'

export interface DeviceRecord {
  id: string
  name: string
  brand: string
  codename: string
  releaseYear: number
  sensor: string
  sensorFamily: string
  sensorSize: string
  ispFamily: 'Snapdragon' | 'Tensor' | 'Dimensity' | 'Exynos'
  soc: string
  recommendedPort: PortId
  supportedPorts: PortId[]
  auxIds: {
    main: string
    ultrawide: string
    telephoto?: string
    periscope?: string
  }
  auxTopology: 'dual' | 'triple-tele' | 'quad-periscope'
  noiseModelKey: string
  awbModel: string
  interfaceDevice: string
  blackLevel: string
  notes: string
}

/**
 * 46 curated real-world Android smartphones grouped into 13 verified primary
 * sensor families for deterministic Camera2 safety and cross-device pooling.
 */
export const DEVICE_CATALOG: DeviceRecord[] = [
  // ─── 1. 1-Inch Sony (IMX989 / LYT-900) ───
  {
    id: 'xiaomi-14-ultra', name: 'Xiaomi 14 Ultra', brand: 'Xiaomi', codename: 'aurora', releaseYear: 2024,
    sensor: 'Sony LYT-900 (1-type)', sensorFamily: '1-Inch Sony', sensorSize: '1.0"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 3', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'agc-9.1', 'lmc-8.4', 'bsg-9.2', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3', periscope: '4' }, auxTopology: 'quad-periscope',
    noiseModelKey: 'LYT900_X14U_v2', awbModel: 'LeicaAuthentic_1in', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Quad rear layout; massive natural optical falloff allows very low sharpening (0.45–0.65).',
  },
  {
    id: 'xiaomi-13-ultra', name: 'Xiaomi 13 Ultra', brand: 'Xiaomi', codename: 'ishtar', releaseYear: 2023,
    sensor: 'Sony IMX989 (1-type)', sensorFamily: '1-Inch Sony', sensorSize: '1.0"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 2', recommendedPort: 'lmc-8.4',
    supportedPorts: ['lmc-8.4', 'lmc-8.4-r17', 'agc-9.1', 'agc-9.2', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3', periscope: '4' }, auxTopology: 'quad-periscope',
    noiseModelKey: 'IMX989_X13U_v3', awbModel: 'LeicaAuthentic_1in', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Pools directly with Xiaomi 14 Ultra for low-sharpness natural-grain 1-inch looks.',
  },
  {
    id: 'xiaomi-13-pro', name: 'Xiaomi 13 Pro', brand: 'Xiaomi', codename: 'nuwa', releaseYear: 2023,
    sensor: 'Sony IMX989 (1-type)', sensorFamily: '1-Inch Sony', sensorSize: '1.0"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 2', recommendedPort: 'agc-8.4',
    supportedPorts: ['agc-8.4', 'agc-9.1', 'lmc-8.4', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX989_X13P_v2', awbModel: 'LeicaAuthentic_1in', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Same IMX989 main sensor as 13 Ultra; floating tele ID maps to 3.',
  },
  {
    id: 'oppo-find-x6-pro', name: 'Oppo Find X6 Pro', brand: 'Oppo', codename: 'PGEM10', releaseYear: 2023,
    sensor: 'Sony IMX989 (1-type)', sensorFamily: '1-Inch Sony', sensorSize: '1.0"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 2', recommendedPort: 'agc-8.8',
    supportedPorts: ['agc-8.8', 'agc-9.1', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX989_FX6P_v2', awbModel: 'Hasselblad_1in', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Clean RAW10 dynamic range; shares 1-inch curves with Xiaomi 13/14 Ultra.',
  },
  {
    id: 'vivo-x100-pro', name: 'Vivo X100 Pro', brand: 'Vivo', codename: 'PD2324', releaseYear: 2024,
    sensor: 'Sony IMX989 (1-type)', sensorFamily: '1-Inch Sony', sensorSize: '1.0"',
    ispFamily: 'Dimensity', soc: 'Dimensity 9300', recommendedPort: 'agc-9.1',
    supportedPorts: ['agc-9.1', 'bsg-9.2', 'bsg-8.9'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX989_X100P_v1', awbModel: 'Zeiss_1in', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Keep Sabre sharpening restrained (0.50–0.65) on Dimensity 9300 ISP.',
  },

  // ─── 2. Sony LYT-808 / LYT-818 ───
  {
    id: 'oneplus-12', name: 'OnePlus 12', brand: 'OnePlus', codename: 'waffle', releaseYear: 2024,
    sensor: 'Sony LYT-808', sensorFamily: 'LYT-808 / 818', sensorSize: '1/1.43"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 3', recommendedPort: 'lmc-8.4',
    supportedPorts: ['lmc-8.4', 'agc-9.1', 'agc-9.2', 'bsg-9.2', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'LYT808_OP12_v3', awbModel: 'LYT808_D65_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Full Camera2 RAW access on all 3 rear lenses; 16-bit HDR+ pipeline stable.',
  },
  {
    id: 'oneplus-13', name: 'OnePlus 13', brand: 'OnePlus', codename: 'dodge', releaseYear: 2025,
    sensor: 'Sony LYT-808', sensorFamily: 'LYT-808 / 818', sensorSize: '1/1.43"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Elite', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'agc-9.1', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'LYT808_OP13_v1', awbModel: 'LYT808_D65_Neutral', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Shares LYT-808 primary response with OnePlus 12; slightly lower high-ISO chroma noise.',
  },
  {
    id: 'oppo-find-x7', name: 'Oppo Find X7', brand: 'Oppo', codename: 'PHZ110', releaseYear: 2024,
    sensor: 'Sony LYT-808', sensorFamily: 'LYT-808 / 818', sensorSize: '1/1.43"',
    ispFamily: 'Dimensity', soc: 'Dimensity 9300', recommendedPort: 'agc-9.1',
    supportedPorts: ['agc-9.1', 'bsg-9.2', 'bsg-8.9'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'LYT808_FindX7_v1', awbModel: 'LYT808_WarmBase', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Same LYT-808 silicon as OnePlus 12; slightly softer luma denoise recommended.',
  },
  {
    id: 'realme-gt5-pro', name: 'Realme GT 5 Pro', brand: 'Realme', codename: 'RMX3888', releaseYear: 2024,
    sensor: 'Sony LYT-808', sensorFamily: 'LYT-808 / 818', sensorSize: '1/1.43"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 3', recommendedPort: 'lmc-8.4',
    supportedPorts: ['lmc-8.4', 'agc-9.1', 'bsg-9.2'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'LYT808_GT5Pro_v2', awbModel: 'LYT808_D65_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Near drop-in aesthetic compatibility with OnePlus 12 presets.',
  },
  {
    id: 'vivo-x200-pro', name: 'Vivo X200 Pro', brand: 'Vivo', codename: 'PD2405', releaseYear: 2025,
    sensor: 'Sony LYT-818', sensorFamily: 'LYT-808 / 818', sensorSize: '1/1.28"',
    ispFamily: 'Dimensity', soc: 'Dimensity 9400', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'bsg-9.2'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'LYT818_X200P_v1', awbModel: 'Zeiss_LYT818', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Stacked dual-conversion-gain Lytia sibling with exceptional night latitude.',
  },

  // ─── 3. OmniVision OV50H / OVX9000 / OVH9000 ───
  {
    id: 'xiaomi-15', name: 'Xiaomi 15', brand: 'Xiaomi', codename: 'dada', releaseYear: 2025,
    sensor: 'Light Fusion 900', sensorFamily: 'OV50H / OVX9000', sensorSize: '1/1.31"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Elite', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'agc-9.1', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'LF900_Xiaomi15_v1', awbModel: 'LeicaAuthentic_Base', interfaceDevice: 'Pixel 9 Pro', blackLevel: '64',
    notes: 'Directly inherits Xiaomi 14 Light Fusion 900 response and Leica color curves.',
  },
  {
    id: 'xiaomi-14', name: 'Xiaomi 14', brand: 'Xiaomi', codename: 'houji', releaseYear: 2024,
    sensor: 'Light Fusion 900 (OVX9000)', sensorFamily: 'OV50H / OVX9000', sensorSize: '1/1.31"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 3', recommendedPort: 'agc-9.1',
    supportedPorts: ['agc-9.1', 'agc-9.2', 'lmc-8.4', 'bsg-9.2', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'OVX9000_Xiaomi14_v2', awbModel: 'LeicaAuthentic_Base', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Strong dual-conversion-gain highlights; ideal base for Leica muted warm profiles.',
  },
  {
    id: 'iqoo-12', name: 'iQOO 12', brand: 'iQOO', codename: 'PD2307', releaseYear: 2024,
    sensor: 'OmniVision OV50H', sensorFamily: 'OV50H / OVX9000', sensorSize: '1/1.3"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 3', recommendedPort: 'agc-9.1',
    supportedPorts: ['agc-9.1', 'agc-9.2', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'OV50H_iQOO12_v2', awbModel: 'OV50H_Neutral', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Same OV50H silicon family as Xiaomi 14; slightly stronger chroma denoise recommended.',
  },
  {
    id: 'motorola-edge-50-ultra', name: 'Motorola Edge 50 Ultra', brand: 'Motorola', codename: 'eqs', releaseYear: 2024,
    sensor: 'OmniVision OV50H', sensorFamily: 'OV50H / OVX9000', sensorSize: '1/1.3"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8s Gen 3', recommendedPort: 'agc-9.1',
    supportedPorts: ['agc-9.1', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'OV50H_Edge50U_v1', awbModel: 'OV50H_Neutral', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Shares OV50H highlights with Xiaomi 14 and iQOO 12; neutral Pantone color base.',
  },
  {
    id: 'honor-magic-6-pro', name: 'Honor Magic 6 Pro', brand: 'Honor', codename: 'BVL-AN16', releaseYear: 2024,
    sensor: 'OmniVision OVH9000', sensorFamily: 'OV50H / OVX9000', sensorSize: '1/1.3"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 3', recommendedPort: 'bsg-9.2',
    supportedPorts: ['bsg-9.2', 'agc-9.1'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'OVH9000_HM6P_v1', awbModel: 'OV50H_Neutral', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Custom OVH9000 HDR sensor with variable f/1.4–2.0 aperture.',
  },
  {
    id: 'vivo-x100', name: 'Vivo X100', brand: 'Vivo', codename: 'PD2309', releaseYear: 2024,
    sensor: 'Sony IMX920', sensorFamily: 'OV50H / OVX9000', sensorSize: '1/1.49"',
    ispFamily: 'Dimensity', soc: 'Dimensity 9300', recommendedPort: 'agc-9.1',
    supportedPorts: ['agc-9.1', 'bsg-9.2'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX920_X100_v1', awbModel: 'ZeissNatural_Base', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Grouped by high-DR tuning curve; Dimensity ISP prefers lower Sabre strength.',
  },

  // ─── 4. Sony IMX890 (50MP, 1/1.56") ───
  {
    id: 'nothing-phone-2', name: 'Nothing Phone (2)', brand: 'Nothing', codename: 'pong', releaseYear: 2023,
    sensor: 'Sony IMX890', sensorFamily: 'IMX890', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8+ Gen 1', recommendedPort: 'lmc-8.4',
    supportedPorts: ['lmc-8.4', 'lmc-8.4-r17', 'agc-9.1', 'bsg-9.2', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'IMX890_NP2_Clean', awbModel: 'IMX890_WarmBias', interfaceDevice: 'Pixel 6 Pro', blackLevel: '64',
    notes: 'Dual rear layout only — telephoto aux keys are stripped automatically on merge.',
  },
  {
    id: 'oneplus-12r', name: 'OnePlus 12R', brand: 'OnePlus', codename: 'aston', releaseYear: 2024,
    sensor: 'Sony IMX890', sensorFamily: 'IMX890', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 2', recommendedPort: 'lmc-8.4',
    supportedPorts: ['lmc-8.4', 'agc-9.1', 'agc-9.2', 'bsg-9.2', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'IMX890_OP12R_v2', awbModel: 'IMX890_D65', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Macro ID omitted for stability; matches Nothing Phone (2) tuning curves.',
  },
  {
    id: 'oneplus-11', name: 'OnePlus 11', brand: 'OnePlus', codename: 'salami', releaseYear: 2023,
    sensor: 'Sony IMX890', sensorFamily: 'IMX890', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 2', recommendedPort: 'agc-9.1',
    supportedPorts: ['lmc-8.4', 'agc-9.1', 'agc-8.8', 'bsg-9.2', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX890_OP11_v3', awbModel: 'IMX890_D65', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Clean RAW10 on all 3 lenses; shares IMX890 main response with 12R and NP2.',
  },
  {
    id: 'realme-gt-6', name: 'Realme GT 6', brand: 'Realme', codename: 'RMX3851', releaseYear: 2024,
    sensor: 'Sony IMX890', sensorFamily: 'IMX890', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8s Gen 3', recommendedPort: 'bsg-9.2',
    supportedPorts: ['bsg-9.2', 'agc-9.1', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX890_GT6_v1', awbModel: 'IMX890_D65', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Large community config pool shared directly with OnePlus 11/12R.',
  },
  {
    id: 'realme-12-pro-plus', name: 'Realme 12 Pro+', brand: 'Realme', codename: 'RMX3840', releaseYear: 2024,
    sensor: 'Sony IMX890', sensorFamily: 'IMX890', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 7s Gen 2', recommendedPort: 'bsg-8.9',
    supportedPorts: ['bsg-8.9', 'bsg-9.2', 'agc-8.8', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX890_R12PP_v1', awbModel: 'IMX890_D65', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Strong periscope + IMX890 pairing; BSG 8.9/9.2 handles aux switching cleanly.',
  },

  // ─── 5. Sony LYT-700 / IMX906 / IMX921 / IMX800 ───
  {
    id: 'oneplus-13r', name: 'OnePlus 13R', brand: 'OnePlus', codename: 'giulia', releaseYear: 2025,
    sensor: 'Sony LYT-700', sensorFamily: 'LYT-700 / IMX906', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 3', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'agc-9.1', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'LYT700_OP13R_v1', awbModel: 'LYT700_Neutral', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: '1/1.56" Lytia successor to IMX890 with improved shadow color retention.',
  },
  {
    id: 'motorola-edge-50-pro', name: 'Motorola Edge 50 Pro', brand: 'Motorola', codename: 'macan', releaseYear: 2024,
    sensor: 'Sony LYT-700C', sensorFamily: 'LYT-700 / IMX906', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 7 Gen 3', recommendedPort: 'bsg-9.2',
    supportedPorts: ['bsg-9.2', 'agc-9.1', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'LYT700C_Edge50P_v1', awbModel: 'LYT700_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Wide f/1.4 lens benefits from slight highlight rolloff (0.93) in daylight.',
  },
  {
    id: 'galaxy-a55', name: 'Galaxy A55', brand: 'Samsung', codename: 'a55x', releaseYear: 2024,
    sensor: 'Sony IMX906', sensorFamily: 'LYT-700 / IMX906', sensorSize: '1/1.56"',
    ispFamily: 'Exynos', soc: 'Exynos 1480', recommendedPort: 'bsg-8.9',
    supportedPorts: ['bsg-8.9', 'agc-8.4', 'sgcam-8.4'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'IMX906_A55_v1', awbModel: 'Exynos_Natural', interfaceDevice: 'Pixel 6 Pro', blackLevel: '64',
    notes: 'Exynos builds prefer BSG 8.9 or SGCam 8.4 for crash-free viewfinder.',
  },
  {
    id: 'iqoo-13', name: 'iQOO 13', brand: 'iQOO', codename: 'PD2408', releaseYear: 2025,
    sensor: 'Sony IMX921', sensorFamily: 'LYT-700 / IMX906', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Elite', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'bsg-9.2'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX921_iQOO13_v1', awbModel: 'IMX921_Neutral', interfaceDevice: 'Pixel 9 Pro', blackLevel: '64',
    notes: 'Very clean VCS-tuned 1/1.56" sensor; shares tone curves with LYT-700/IMX906.',
  },
  {
    id: 'xiaomi-13', name: 'Xiaomi 13', brand: 'Xiaomi', codename: 'fuxi', releaseYear: 2023,
    sensor: 'Sony IMX800', sensorFamily: 'LYT-700 / IMX906', sensorSize: '1/1.49"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 2', recommendedPort: 'lmc-8.4',
    supportedPorts: ['lmc-8.4', 'agc-8.8', 'agc-9.1', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX800_Xiaomi13_v2', awbModel: 'LeicaAuthentic_Base', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Popular compact Leica flagship with mature LMC 8.4 & AGC community configs.',
  },

  // ─── 6. Sony IMX766 / IMX789 (50MP/48MP, Classic GCam Workhorse) ───
  {
    id: 'nothing-phone-1', name: 'Nothing Phone (1)', brand: 'Nothing', codename: 'spacewar', releaseYear: 2022,
    sensor: 'Sony IMX766', sensorFamily: 'IMX766 / 789', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 778G+', recommendedPort: 'lmc-8.4',
    supportedPorts: ['lmc-8.4', 'lmc-8.3', 'agc-8.4', 'sgcam-8.4'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'IMX766_NP1_v3', awbModel: 'IMX766_Neutral', interfaceDevice: 'Pixel 6 Pro', blackLevel: '64',
    notes: 'Huge library of proven community configs across LMC 8.4 and SGCam 8.4.',
  },
  {
    id: 'redmi-note-12-pro', name: 'Redmi Note 12 Pro', brand: 'Redmi', codename: 'ruby', releaseYear: 2023,
    sensor: 'Sony IMX766', sensorFamily: 'IMX766 / 789', sensorSize: '1/1.56"',
    ispFamily: 'Dimensity', soc: 'Dimensity 1080', recommendedPort: 'bsg-8.9',
    supportedPorts: ['bsg-8.9', 'agc-8.4', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'IMX766_RN12P_v2', awbModel: 'IMX766_Neutral', interfaceDevice: 'Pixel 6 Pro', blackLevel: '64',
    notes: 'Massive global install base; Dimensity builds run smoothest on BSG 8.9.',
  },
  {
    id: 'asus-zenfone-10', name: 'Asus Zenfone 10', brand: 'Asus', codename: 'AI2302', releaseYear: 2023,
    sensor: 'Sony IMX766', sensorFamily: 'IMX766 / 789', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 2', recommendedPort: 'agc-8.8',
    supportedPorts: ['agc-8.8', 'agc-9.1', 'lmc-8.4', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'IMX766_ZF10_v2', awbModel: 'IMX766_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Gimbal-stabilized IMX766 handles longer Night Sight shutters cleanly.',
  },
  {
    id: 'oneplus-10-pro', name: 'OnePlus 10 Pro', brand: 'OnePlus', codename: 'negroni', releaseYear: 2022,
    sensor: 'Sony IMX789', sensorFamily: 'IMX766 / 789', sensorSize: '1/1.43"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 1', recommendedPort: 'agc-8.4',
    supportedPorts: ['agc-8.4', 'lmc-8.4', 'lmc-8.3', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX789_OP10P_v3', awbModel: 'Hasselblad_D65', interfaceDevice: 'Pixel 6 Pro', blackLevel: '64',
    notes: 'Very mature custom XML scene; 48MP IMX789 responds well to muted Leica curves.',
  },

  // ─── 7. Sony LYT-600 / IMX882 (50MP, 1/1.95") ───
  {
    id: 'poco-f6', name: 'POCO F6', brand: 'POCO', codename: 'peridot', releaseYear: 2024,
    sensor: 'Sony IMX882 / LYT-600', sensorFamily: 'LYT-600 / IMX882', sensorSize: '1/1.95"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8s Gen 3', recommendedPort: 'lmc-8.4',
    supportedPorts: ['lmc-8.4', 'agc-9.1', 'bsg-9.2', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'IMX882_PocoF6_v2', awbModel: 'IMX882_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Smaller 1/1.95" sensor benefits from higher HDR+ frame counts (14–20) at night.',
  },
  {
    id: 'oneplus-nord-4', name: 'OnePlus Nord 4', brand: 'OnePlus', codename: 'avalon', releaseYear: 2024,
    sensor: 'Sony LYT-600', sensorFamily: 'LYT-600 / IMX882', sensorSize: '1/1.95"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 7+ Gen 3', recommendedPort: 'agc-9.1',
    supportedPorts: ['agc-9.1', 'lmc-8.4', 'bsg-9.2'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'LYT600_Nord4_v1', awbModel: 'IMX882_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Shares exact LYT-600 silicon with POCO F6 and Realme GT 6T.',
  },
  {
    id: 'redmi-note-14-pro', name: 'Redmi Note 14 Pro', brand: 'Redmi', codename: 'malachite', releaseYear: 2025,
    sensor: 'Sony LYT-600', sensorFamily: 'LYT-600 / IMX882', sensorSize: '1/1.96"',
    ispFamily: 'Dimensity', soc: 'Dimensity 7300 Ultra', recommendedPort: 'bsg-9.2',
    supportedPorts: ['bsg-9.2', 'bsg-8.9', 'agc-9.1'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'LYT600_RN14P_v1', awbModel: 'IMX882_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Wide f/1.5 optics help overcome 1/1.96" sensor size in dim interiors.',
  },
  {
    id: 'realme-gt-6t', name: 'Realme GT 6T', brand: 'Realme', codename: 'RMX3853', releaseYear: 2024,
    sensor: 'Sony LYT-600', sensorFamily: 'LYT-600 / IMX882', sensorSize: '1/1.95"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 7+ Gen 3', recommendedPort: 'lmc-8.4',
    supportedPorts: ['lmc-8.4', 'agc-9.1', 'bsg-9.2'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'LYT600_GT6T_v1', awbModel: 'IMX882_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Nearly identical Camera2 stack to OnePlus Nord 4.',
  },

  // ─── 8. Samsung ISOCELL HP2 (200MP, 1/1.3") ───
  {
    id: 'galaxy-s25-ultra', name: 'Galaxy S25 Ultra', brand: 'Samsung', codename: 'pa3q', releaseYear: 2025,
    sensor: 'Samsung ISOCELL HP2', sensorFamily: 'ISOCELL HP2', sensorSize: '1/1.3"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Elite', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'bsg-9.2'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '52', periscope: '54' }, auxTopology: 'quad-periscope',
    noiseModelKey: 'HP2_S25U_v1', awbModel: 'SamsungHP2_Neutral', interfaceDevice: 'Pixel 9 Pro', blackLevel: '64',
    notes: 'Shares exact HP2 sensor & Samsung aux IDs (52/54) with S24/S23 Ultra.',
  },
  {
    id: 'galaxy-s24-ultra', name: 'Galaxy S24 Ultra', brand: 'Samsung', codename: 'e3q', releaseYear: 2024,
    sensor: 'Samsung ISOCELL HP2', sensorFamily: 'ISOCELL HP2', sensorSize: '1/1.3"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 3', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'agc-9.1', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '52', periscope: '54' }, auxTopology: 'quad-periscope',
    noiseModelKey: 'HP2_S24U_v3', awbModel: 'SamsungHP2_Neutral', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Uses Samsung aux lens IDs (52/54) — never overwrite these from non-Samsung XMLs.',
  },
  {
    id: 'galaxy-s23-ultra', name: 'Galaxy S23 Ultra', brand: 'Samsung', codename: 'dm3q', releaseYear: 2023,
    sensor: 'Samsung ISOCELL HP2', sensorFamily: 'ISOCELL HP2', sensorSize: '1/1.3"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 2', recommendedPort: 'agc-8.4',
    supportedPorts: ['agc-8.4', 'agc-8.8', 'agc-9.1', 'lmc-8.4', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '52', periscope: '54' }, auxTopology: 'quad-periscope',
    noiseModelKey: 'HP2_S23U_v4', awbModel: 'SamsungHP2_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Arguably the richest Galaxy GCam community library (EGOIST / JavaSaBr / BigKaka).',
  },

  // ─── 9. Samsung ISOCELL HP3 (200MP, 1/1.4") ───
  {
    id: 'redmi-note-13-pro', name: 'Redmi Note 13 Pro', brand: 'Redmi', codename: 'garnet', releaseYear: 2024,
    sensor: 'Samsung ISOCELL HP3', sensorFamily: 'ISOCELL HP3', sensorSize: '1/1.4"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 7s Gen 2', recommendedPort: 'lmc-8.4',
    supportedPorts: ['lmc-8.4', 'agc-9.1', 'bsg-9.2', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'HP3_RN13P_v2', awbModel: 'SamsungHP3_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Popular 200MP binned sensor; keep Sabre gentle to avoid high-frequency ringing.',
  },

  // ─── 10. Samsung ISOCELL GN1 / GNV / GNK (1/1.31" Pixel Flagships) ───
  {
    id: 'pixel-9-pro', name: 'Pixel 9 Pro', brand: 'Google', codename: 'caiman', releaseYear: 2024,
    sensor: 'Samsung ISOCELL GNK', sensorFamily: 'GN1 / GNV / GNK', sensorSize: '1/1.31"',
    ispFamily: 'Tensor', soc: 'Google Tensor G4', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'bsg-9.2'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '4' }, auxTopology: 'triple-tele',
    noiseModelKey: 'GNK_Pixel9Pro_Stock', awbModel: 'TensorG4_Natural', interfaceDevice: 'Pixel 9 Pro', blackLevel: '64',
    notes: 'Updated GNK pixel architecture with cleaner indoor skin tones.',
  },
  {
    id: 'pixel-8-pro', name: 'Pixel 8 Pro', brand: 'Google', codename: 'husky', releaseYear: 2023,
    sensor: 'Samsung ISOCELL GNV (1/1.31")', sensorFamily: 'GN1 / GNV / GNK', sensorSize: '1/1.31"',
    ispFamily: 'Tensor', soc: 'Google Tensor G3', recommendedPort: 'bsg-9.2',
    supportedPorts: ['bsg-9.2', 'agc-9.1', 'agc-9.2'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '4' }, auxTopology: 'triple-tele',
    noiseModelKey: 'GNV_Pixel8Pro_Stock', awbModel: 'TensorG3_Natural', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Native Google Camera pipeline; excels at lifted shadow portrait curves.',
  },
  {
    id: 'pixel-7', name: 'Pixel 7', brand: 'Google', codename: 'panther', releaseYear: 2022,
    sensor: 'Samsung ISOCELL GN1', sensorFamily: 'GN1 / GNV / GNK', sensorSize: '1/1.31"',
    ispFamily: 'Tensor', soc: 'Google Tensor G2', recommendedPort: 'agc-8.4',
    supportedPorts: ['agc-8.4', 'agc-8.8', 'bsg-8.9', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'GN1_Pixel7_Stock', awbModel: 'TensorG2_Natural', interfaceDevice: 'Pixel 7', blackLevel: '64',
    notes: 'Classic 1/1.31" GN1 lineage; pairs seamlessly with Pixel 8/9 look curves.',
  },

  // ─── 11. Samsung ISOCELL GN3 / GN5 / GN9 (1/1.56") ───
  {
    id: 'galaxy-s24', name: 'Galaxy S24', brand: 'Samsung', codename: 'e1q', releaseYear: 2024,
    sensor: 'Samsung ISOCELL GN3', sensorFamily: 'GN3 / GN5 / GN9', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 3', recommendedPort: 'agc-9.1',
    supportedPorts: ['agc-9.1', 'agc-9.2', 'bsg-9.2'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '52' }, auxTopology: 'triple-tele',
    noiseModelKey: 'GN3_S24_v2', awbModel: 'SamsungGN3_Neutral', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Samsung aux tele ID is 52 — isolated strictly during look transplants.',
  },
  {
    id: 'galaxy-s23', name: 'Galaxy S23', brand: 'Samsung', codename: 'dm1q', releaseYear: 2023,
    sensor: 'Samsung ISOCELL GN5', sensorFamily: 'GN3 / GN5 / GN9', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 2', recommendedPort: 'agc-8.4',
    supportedPorts: ['agc-8.4', 'agc-8.8', 'lmc-8.4', 'sgcam-8.5'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '52' }, auxTopology: 'triple-tele',
    noiseModelKey: 'GN5_S23_v3', awbModel: 'SamsungGN3_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Compact Samsung favorite with well-tested low-sharpening configs.',
  },
  {
    id: 'nothing-phone-2a', name: 'Nothing Phone (2a)', brand: 'Nothing', codename: 'pacman', releaseYear: 2024,
    sensor: 'Samsung ISOCELL GN9', sensorFamily: 'GN3 / GN5 / GN9', sensorSize: '1/1.56"',
    ispFamily: 'Dimensity', soc: 'Dimensity 7200 Pro', recommendedPort: 'bsg-8.9',
    supportedPorts: ['bsg-8.9', 'bsg-9.2', 'agc-9.1'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'GN9_NP2a_v1', awbModel: 'Dimensity_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Shares 1/1.56" Samsung GN tuning behavior; BSG 8.9/9.2 avoids Dimensity viewfinder drops.',
  },
  {
    id: 'galaxy-a54', name: 'Galaxy A54', brand: 'Samsung', codename: 'a54x', releaseYear: 2023,
    sensor: 'Samsung ISOCELL GN5 / IMX768', sensorFamily: 'GN3 / GN5 / GN9', sensorSize: '1/1.56"',
    ispFamily: 'Exynos', soc: 'Exynos 1380', recommendedPort: 'bsg-8.9',
    supportedPorts: ['bsg-8.9', 'sgcam-8.4'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'GN5_A54_v1', awbModel: 'Exynos_Natural', interfaceDevice: 'Pixel 6 Pro', blackLevel: '64',
    notes: 'Stick to BSG 8.9 or SGCam 8.4 for Exynos stability.',
  },

  // ─── 12. OmniVision OV64B (64MP, 1/2.0" Value Flagship) ───
  {
    id: 'poco-f5', name: 'POCO F5', brand: 'POCO', codename: 'marble', releaseYear: 2023,
    sensor: 'OmniVision OV64B', sensorFamily: 'OV64B', sensorSize: '1/2.0"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 7+ Gen 2', recommendedPort: 'lmc-8.4',
    supportedPorts: ['lmc-8.4', 'lmc-8.4-r17', 'agc-8.4', 'sgcam-8.5', 'bsg-8.9'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'OV64B_PocoF5_v3', awbModel: 'OV64B_Neutral', interfaceDevice: 'Pixel 6 Pro', blackLevel: '64',
    notes: 'One of the largest GCam communities; higher chroma denoise recommended indoors.',
  },
  {
    id: 'poco-x6-pro', name: 'POCO X6 Pro', brand: 'POCO', codename: 'duchamp', releaseYear: 2024,
    sensor: 'OmniVision OV64B', sensorFamily: 'OV64B', sensorSize: '1/2.0"',
    ispFamily: 'Dimensity', soc: 'Dimensity 8300 Ultra', recommendedPort: 'bsg-9.2',
    supportedPorts: ['bsg-9.2', 'bsg-8.9', 'agc-9.1'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'OV64B_X6Pro_v1', awbModel: 'OV64B_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Same OV64B silicon as POCO F5; BSG 9.2 runs best on Dimensity 8300 Ultra.',
  },

  // ─── 13. Sony IMX787 (64MP, 1/1.73" Pixel A-Series) ───
  {
    id: 'pixel-8a', name: 'Pixel 8a', brand: 'Google', codename: 'akita', releaseYear: 2024,
    sensor: 'Sony IMX787', sensorFamily: 'IMX787', sensorSize: '1/1.73"',
    ispFamily: 'Tensor', soc: 'Google Tensor G3', recommendedPort: 'bsg-9.2',
    supportedPorts: ['bsg-9.2', 'agc-9.2'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'IMX787_Pixel8a_Stock', awbModel: 'TensorG3_Natural', interfaceDevice: 'Pixel 8a', blackLevel: '64',
    notes: 'Shares exact IMX787 optics with Pixel 7a on newer Tensor G3 pipeline.',
  },
  {
    id: 'pixel-7a', name: 'Pixel 7a', brand: 'Google', codename: 'lynx', releaseYear: 2023,
    sensor: 'Sony IMX787', sensorFamily: 'IMX787', sensorSize: '1/1.73"',
    ispFamily: 'Tensor', soc: 'Google Tensor G2', recommendedPort: 'agc-8.8',
    supportedPorts: ['agc-8.8', 'bsg-8.9', 'bsg-9.2'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'IMX787_Pixel7a_Stock', awbModel: 'TensorG2_Natural', interfaceDevice: 'Pixel 7a', blackLevel: '64',
    notes: 'Pools directly with Pixel 8a for identical IMX787 color & noise behavior.',
  },

  // ─── 14. Sony IMX582 (48MP, 1/2.0" Alioth Classics) ───
  {
    id: 'poco-f3', name: 'POCO F3 / Mi 11X', brand: 'POCO', codename: 'alioth', releaseYear: 2021,
    sensor: 'Sony IMX582 (48MP)', sensorFamily: 'IMX582 / IMX586', sensorSize: '1/2.0"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 870', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'agc-9.1', 'agc-8.8', 'agc-8.4', 'lmc-8.4', 'bsg-9.2'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX582_Alioth_v4', awbModel: 'IMX582_Alioth_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Massive Telegram GCam scene (Poco F3/K40/Mi 11X). Wide AGC 8.8–9.2 & LMC 8.4 lib community.',
  },

  // ─── 15. Samsung ISOCELL GW1 (64MP, 1/1.72" MIATOLL) ───
  {
    id: 'redmi-note-9-pro-max', name: 'Redmi Note 9 Pro Max', brand: 'Xiaomi', codename: 'excalibur', releaseYear: 2020,
    sensor: 'ISOCELL GW1 (64MP)', sensorFamily: 'ISOCELL GW1 / GW3', sensorSize: '1/1.72"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 720G', recommendedPort: 'agc-8.4',
    supportedPorts: ['agc-8.4', 'lmc-8.4', 'sgcam-8.4', 'bsg-8.9'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'GW1_Miatoll_v3', awbModel: 'GW1_Miatoll_Daylight', interfaceDevice: 'Pixel 5', blackLevel: '64',
    notes: 'MIATOLL unified family (Note 9S/9 Pro/9 Pro Max/Poco M2 Pro) with mature AGC 8.4 sky/daylight configs.',
  },

  // ─── 16. Samsung ISOCELL HMX (108MP, 1/1.33") ───
  {
    id: 'mi-note-10-pro', name: 'Mi Note 10 Pro', brand: 'Xiaomi', codename: 'tucana', releaseYear: 2019,
    sensor: 'ISOCELL HMX (108MP)', sensorFamily: 'ISOCELL HMX / HM2', sensorSize: '1/1.33"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 730G', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'agc-9.1', 'agc-8.8', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3', periscope: '4' }, auxTopology: 'quad-periscope',
    noiseModelKey: 'HMX_Tucana_v2', awbModel: 'HMX_Neutral', interfaceDevice: 'Pixel 6 Pro', blackLevel: '64',
    notes: 'Five-lens camera array with 92mm eq. telephoto; benefits from restrained sharpening and AGC 9.2 RC14 libs.',
  },

  // ─── 17. Recent Flagship & Midrange Additions (pooling into verified sensor families) ───
  {
    id: 'xiaomi-15-ultra', name: 'Xiaomi 15 Ultra', brand: 'Xiaomi', codename: 'xuanyuan', releaseYear: 2025,
    sensor: 'Sony LYT-900 (1-type)', sensorFamily: '1-Inch Sony', sensorSize: '1.0"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Elite', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'agc-9.1', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3', periscope: '4' }, auxTopology: 'quad-periscope',
    noiseModelKey: 'LYT900_X15U_v1', awbModel: 'LeicaAuthentic_1in', interfaceDevice: 'Pixel 9 Pro', blackLevel: '64',
    notes: 'Shares 1-inch LYT-900 primary optics with Xiaomi 14 Ultra; strong JavaSaBr & M24 AGC 9.2 community.',
  },
  {
    id: 'oppo-find-x8-pro', name: 'Oppo Find X8 Pro', brand: 'Oppo', codename: 'PKC110', releaseYear: 2024,
    sensor: 'Sony LYT-808', sensorFamily: 'LYT-808 / 818', sensorSize: '1/1.43"',
    ispFamily: 'Dimensity', soc: 'Dimensity 9400', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'bsg-9.2', 'agc-9.1'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3', periscope: '4' }, auxTopology: 'quad-periscope',
    noiseModelKey: 'LYT808_FX8P_v1', awbModel: 'Hasselblad_LYT808', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Pools directly with OnePlus 12/13 primary LYT-808 curves; keep sharpening moderate on Dimensity 9400.',
  },
  {
    id: 'vivo-x200-ultra', name: 'Vivo X200 Ultra', brand: 'Vivo', codename: 'PD2454', releaseYear: 2025,
    sensor: 'Sony LYT-818', sensorFamily: 'LYT-808 / 818', sensorSize: '1/1.28"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Elite', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3', periscope: '4' }, auxTopology: 'quad-periscope',
    noiseModelKey: 'LYT818_X200U_v1', awbModel: 'Zeiss_LYT818', interfaceDevice: 'Pixel 9 Pro', blackLevel: '64',
    notes: '35mm main LYT-818 optic with clean RAW dynamic range; pools with Vivo X200 Pro & OnePlus 12/13.',
  },
  {
    id: 'galaxy-s25', name: 'Galaxy S25', brand: 'Samsung', codename: 'pa1q', releaseYear: 2025,
    sensor: 'ISOCELL GN3 (50MP)', sensorFamily: 'GN3 / GN5 / GN9', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Elite', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'agc-8.4', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'GN3_S25_v1', awbModel: 'Samsung_GN3', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Exact GN3 sensor lineage from S23/S24; use ruler/scan3d package variant for full aux lens access.',
  },
  {
    id: 'pixel-9', name: 'Pixel 9', brand: 'Google', codename: 'tokay', releaseYear: 2024,
    sensor: 'ISOCELL GNV (50MP)', sensorFamily: 'GN1 / GNV / GNK', sensorSize: '1/1.31"',
    ispFamily: 'Tensor', soc: 'Google Tensor G4', recommendedPort: 'bsg-9.2',
    supportedPorts: ['bsg-9.2', 'agc-9.2'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'GNV_Pixel9_Stock', awbModel: 'TensorG4_Natural', interfaceDevice: 'Pixel 9', blackLevel: '64',
    notes: 'Pools directly with Pixel 8 Pro / 9 Pro on main 1/1.31" GNV silicon; pairs well with BSG 9.2.',
  },
  {
    id: 'pixel-9a', name: 'Pixel 9a', brand: 'Google', codename: 'tegu', releaseYear: 2025,
    sensor: 'Sony GN8 / 48MP', sensorFamily: 'IMX787', sensorSize: '1/2.0"',
    ispFamily: 'Tensor', soc: 'Google Tensor G4', recommendedPort: 'bsg-9.2',
    supportedPorts: ['bsg-9.2', 'agc-9.2'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'Pixel9a_Stock', awbModel: 'TensorG4_Natural', interfaceDevice: 'Pixel 9a', blackLevel: '64',
    notes: 'Pools with Pixel A-series (7a/8a) for natural skin tone and Tensor G4 HDR+ tuning.',
  },
  {
    id: 'nothing-phone-3a', name: 'Nothing Phone (3a)', brand: 'Nothing', codename: 'asteroids', releaseYear: 2025,
    sensor: 'ISOCELL GN9 / 50MP', sensorFamily: 'GN3 / GN5 / GN9', sensorSize: '1/1.57"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 7s Gen 3', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'GN9_NP3a_v1', awbModel: 'Nothing_Neutral', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Pools directly with Nothing Phone (2a) and Galaxy S23/S24 GN-series configs.',
  },
  {
    id: 'poco-f7', name: 'POCO F7', brand: 'POCO', codename: 'onyx', releaseYear: 2025,
    sensor: 'Sony LYT-600 / IMX882', sensorFamily: 'LYT-600 / IMX882', sensorSize: '1/1.95"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8s Gen 4', recommendedPort: 'agc-8.8',
    supportedPorts: ['agc-8.8', 'agc-9.2', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'LYT600_PocoF7_v1', awbModel: 'LYT600_Neutral', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Global POCO F7 / Redmi Turbo 4 Pro (25053PC47G / 25053RT47C) on f/1.5 LYT-600 optics.',
  },
  {
    id: 'poco-f7-pro', name: 'POCO F7 Pro', brand: 'POCO', codename: 'zorn', releaseYear: 2025,
    sensor: 'Light Fusion 800 (OV50E)', sensorFamily: 'OV50H / OVX9000', sensorSize: '1/1.55"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 3', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'agc-9.1', 'bsg-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'OV50E_F7Pro_v1', awbModel: 'OV50H_Balanced', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'OmniVision dual-gain architecture pools cleanly with Xiaomi 14/15 and Honor OV50H looks.',
  },
  {
    id: 'xiaomi-14t-pro', name: 'Xiaomi 14T Pro', brand: 'Xiaomi', codename: 'rothko', releaseYear: 2024,
    sensor: 'Light Fusion 900 (OVX9000)', sensorFamily: 'OV50H / OVX9000', sensorSize: '1/1.31"',
    ispFamily: 'Dimensity', soc: 'Dimensity 9300+', recommendedPort: 'bsg-9.2',
    supportedPorts: ['bsg-9.2', 'agc-9.2', 'agc-9.1'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'OVX9000_14TP_v1', awbModel: 'Leica_OV50H', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Exact Light Fusion 900 sensor shared with Xiaomi 14/15; prefer BSG 9.2 or AGC 9.2 on Dimensity 9300+.',
  },
  {
    id: 'poco-x7-pro', name: 'POCO X7 Pro', brand: 'POCO', codename: 'rodin', releaseYear: 2025,
    sensor: 'Sony LYT-600 / IMX882', sensorFamily: 'LYT-600 / IMX882', sensorSize: '1/1.95"',
    ispFamily: 'Dimensity', soc: 'Dimensity 8400 Ultra', recommendedPort: 'agc-9.2',
    supportedPorts: ['agc-9.2', 'bsg-9.2', 'agc-8.8'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'LYT600_X7Pro_v1', awbModel: 'LYT600_Dimensity', interfaceDevice: 'Pixel 8 Pro', blackLevel: '64',
    notes: 'Global POCO X7 Pro (2412DPC0AG) on f/1.5 LYT-600 optics; pools cleanly with POCO F7 and F6.',
  },
  {
    id: 'xiaomi-12', name: 'Xiaomi 12', brand: 'Xiaomi', codename: 'cupid', releaseYear: 2022,
    sensor: 'Sony IMX766', sensorFamily: 'IMX766 / 789', sensorSize: '1/1.56"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 8 Gen 1', recommendedPort: 'agc-8.8',
    supportedPorts: ['agc-8.8', 'agc-8.4', 'agc-9.2', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '3' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX766_Cupid_v2', awbModel: 'IMX766_Neutral', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Compact Xiaomi 12 (2201123G) on classic Sony IMX766 optics; broad AGC 8.4/8.8 and LMC 8.4 library.',
  },
  {
    id: 'galaxy-s20-fe', name: 'Galaxy S20 FE 5G', brand: 'Samsung', codename: 'r8q', releaseYear: 2020,
    sensor: 'Samsung S5K2LD / IMX555', sensorFamily: 'GN3 / GN5 / GN9', sensorSize: '1/1.76"',
    ispFamily: 'Snapdragon', soc: 'Snapdragon 865', recommendedPort: 'agc-8.4',
    supportedPorts: ['agc-8.4', 'agc-8.8', 'lmc-8.4', 'bsg-8.9'],
    auxIds: { main: '0', ultrawide: '2', telephoto: '52' }, auxTopology: 'triple-tele',
    noiseModelKey: 'IMX555_S20FE_v3', awbModel: 'Samsung_Neutral', interfaceDevice: 'Pixel 6 Pro', blackLevel: '64',
    notes: 'Community favorite Snapdragon 865 (SM-G781B); strong Kodak & EGOIST AGC 8.4 support.',
  },
  {
    id: 'redmi-note-13-pro-plus', name: 'Redmi Note 13 Pro+', brand: 'Xiaomi', codename: 'zircon', releaseYear: 2024,
    sensor: 'ISOCELL HP3 (200MP)', sensorFamily: 'ISOCELL HP3', sensorSize: '1/1.4"',
    ispFamily: 'Dimensity', soc: 'Dimensity 7200 Ultra', recommendedPort: 'bsg-9.2',
    supportedPorts: ['bsg-9.2', 'agc-9.1', 'lmc-8.4'],
    auxIds: { main: '0', ultrawide: '2' }, auxTopology: 'dual',
    noiseModelKey: 'HP3_RN13PP_v1', awbModel: 'HP3_Natural', interfaceDevice: 'Pixel 7 Pro', blackLevel: '64',
    notes: 'Exact 200MP ISOCELL HP3 silicon shared with Redmi Note 13 Pro; keep sharpening restrained.',
  },
]

export const DEVICE_MAP = new Map<string, DeviceRecord>(
  DEVICE_CATALOG.map((d) => [d.id, d]),
)

export function getSensorFamilies(): { family: string; count: number; sensorSize: string }[] {
  const map = new Map<string, { count: number; sensorSize: string }>()
  for (const d of DEVICE_CATALOG) {
    const existing = map.get(d.sensorFamily)
    if (existing) existing.count += 1
    else map.set(d.sensorFamily, { count: 1, sensorSize: d.sensorSize })
  }
  return Array.from(map.entries()).map(([family, meta]) => ({
    family,
    count: meta.count,
    sensorSize: meta.sensorSize,
  }))
}
