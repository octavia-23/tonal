export type PortId =
  | 'lmc-8.4'
  | 'lmc-8.4-r17'
  | 'lmc-8.3'
  | 'agc-9.2'
  | 'agc-9.1'
  | 'agc-8.8'
  | 'agc-8.4'
  | 'bsg-9.2'
  | 'bsg-8.9'
  | 'sgcam-8.5'
  | 'sgcam-8.4'

export interface GcamPortSpec {
  id: PortId
  name: string
  developer: string
  version: string
  extension: '.xml' | '.agc'
  rootTag: 'map' | 'set'
  valueFormat: 'text' | 'attr'
  supportsLut: boolean
  xmlFolderTemplate: string
  importHint: string
  minAndroid: string
  downloadUrl: string
}

export const GCAM_PORTS: GcamPortSpec[] = [
  {
    id: 'lmc-8.4',
    name: 'LMC 8.4 R18',
    developer: 'Hasli',
    version: '8.4.300 R18',
    extension: '.xml',
    rootTag: 'map',
    valueFormat: 'text',
    supportsLut: false,
    xmlFolderTemplate: '/Internal Storage/LMC8.4/',
    importHint: 'Double-tap the dark space beside the shutter button, choose the XML, and tap Import.',
    minAndroid: 'Android 11+',
    downloadUrl: 'https://www.celsoazevedo.com/files/android/google-camera/dev-hasli/f/dl14/',
  },
  {
    id: 'lmc-8.4-r17',
    name: 'LMC 8.4 R17',
    developer: 'Hasli',
    version: '8.4.300 R17',
    extension: '.xml',
    rootTag: 'map',
    valueFormat: 'text',
    supportsLut: false,
    xmlFolderTemplate: '/Internal Storage/LMC8.4/',
    importHint: 'Place XML in /LMC8.4/, double-tap beside the shutter, and restore.',
    minAndroid: 'Android 11+',
    downloadUrl: 'https://www.celsoazevedo.com/files/android/google-camera/dev-hasli/f/dl13/',
  },
  {
    id: 'lmc-8.3',
    name: 'LMC 8.3 R4FE',
    developer: 'Hasli',
    version: '8.3.252 R4FE',
    extension: '.xml',
    rootTag: 'map',
    valueFormat: 'text',
    supportsLut: false,
    xmlFolderTemplate: '/Internal Storage/LMC8.3/',
    importHint: 'Place XML in /LMC8.3/ (widely used for older Snapdragon 7xx/8xx devices).',
    minAndroid: 'Android 10+',
    downloadUrl: 'https://www.celsoazevedo.com/files/android/google-camera/dev-hasli/f/dl21/',
  },
  {
    id: 'agc-9.2',
    name: 'AGC 9.2 V14',
    developer: 'BigKaka',
    version: '9.2.14 V14.0',
    extension: '.agc',
    rootTag: 'set',
    valueFormat: 'attr',
    supportsLut: true,
    xmlFolderTemplate: '/Internal Storage/Download/AGC.9.2/configs/',
    importHint: 'Place optional .cube LUTs in /Download/AGC.9.2/luts/ then load the .agc config.',
    minAndroid: 'Android 13+',
    downloadUrl: 'https://www.celsoazevedo.com/files/android/google-camera/dev-BigKaka/f/dl80/',
  },
  {
    id: 'agc-9.1',
    name: 'AGC 9.1 V15',
    developer: 'BigKaka',
    version: '9.1.24 V15',
    extension: '.agc',
    rootTag: 'set',
    valueFormat: 'attr',
    supportsLut: true,
    xmlFolderTemplate: '/Internal Storage/Download/AGC.9.1/configs/',
    importHint: 'Open AGC Settings → Configs → Load Configs and select the .agc file.',
    minAndroid: 'Android 12+',
    downloadUrl: 'https://www.celsoazevedo.com/files/android/google-camera/dev-BigKaka/f/dl62/',
  },
  {
    id: 'agc-8.8',
    name: 'AGC 8.8 V12',
    developer: 'BigKaka',
    version: '8.8.224 V12.0',
    extension: '.agc',
    rootTag: 'set',
    valueFormat: 'attr',
    supportsLut: true,
    xmlFolderTemplate: '/Internal Storage/Download/AGC.8.8/configs/',
    importHint: 'Load from AGC 8.8 Configs menu; LUT profiles stored in /Download/AGC.8.8/luts/.',
    minAndroid: 'Android 11+',
    downloadUrl: 'https://www.celsoazevedo.com/files/android/google-camera/dev-BigKaka/f/dl96/',
  },
  {
    id: 'agc-8.4',
    name: 'AGC 8.4 V15.1',
    developer: 'BigKaka',
    version: '8.4.300 V15.1',
    extension: '.agc',
    rootTag: 'set',
    valueFormat: 'attr',
    supportsLut: true,
    xmlFolderTemplate: '/Internal Storage/Download/AGC.8.4/configs/',
    importHint: 'Classic AGC 8.4 build with mature libpatcher & LUT toolkit support.',
    minAndroid: 'Android 11+',
    downloadUrl: 'https://www.celsoazevedo.com/files/android/google-camera/dev-BigKaka/f/dl89/',
  },
  {
    id: 'bsg-9.2',
    name: 'BSG MGC 9.2',
    developer: 'BSG',
    version: '9.2.113 V29',
    extension: '.xml',
    rootTag: 'map',
    valueFormat: 'text',
    supportsLut: false,
    xmlFolderTemplate: '/Internal Storage/Download/MGC_9.2/',
    importHint: 'Open BSG Settings → Configs → Load and pick the XML file.',
    minAndroid: 'Android 12+',
    downloadUrl: 'https://www.celsoazevedo.com/files/android/google-camera/dev-bsg/f/dl229/',
  },
  {
    id: 'bsg-8.9',
    name: 'BSG MGC 8.9',
    developer: 'BSG',
    version: '8.9.097 V25',
    extension: '.xml',
    rootTag: 'map',
    valueFormat: 'text',
    supportsLut: false,
    xmlFolderTemplate: '/Internal Storage/Download/MGC_8.9/',
    importHint: 'Stable broad-compatibility build for Exynos, Dimensity, and Snapdragon.',
    minAndroid: 'Android 11+',
    downloadUrl: 'https://www.celsoazevedo.com/files/android/google-camera/dev-bsg/f/dl197/',
  },
  {
    id: 'sgcam-8.5',
    name: 'SGCam 8.5 V24',
    developer: 'Shamim',
    version: '8.5.300 V24',
    extension: '.xml',
    rootTag: 'map',
    valueFormat: 'text',
    supportsLut: false,
    xmlFolderTemplate: '/Internal Storage/SGCAM/8.5.300/XML/',
    importHint: 'Double-tap around the shutter button, select the XML, and tap Import twice if needed.',
    minAndroid: 'Android 11+',
    downloadUrl: 'https://www.celsoazevedo.com/files/android/google-camera/dev-shamim/f/dl79/',
  },
  {
    id: 'sgcam-8.4',
    name: 'SGCam 8.4 V43',
    developer: 'Shamim',
    version: '8.4.400 V43',
    extension: '.xml',
    rootTag: 'map',
    valueFormat: 'text',
    supportsLut: false,
    xmlFolderTemplate: '/Internal Storage/SGCAM/8.4.400/XML/',
    importHint: 'Place XML under /SGCAM/8.4.400/XML/ and import from the shutter area.',
    minAndroid: 'Android 10+',
    downloadUrl: 'https://www.celsoazevedo.com/files/android/google-camera/dev-shamim/f/dl28/',
  },
]

export const PORT_MAP = new Map<string, GcamPortSpec>(
  GCAM_PORTS.map((port) => [port.id, port]),
)

export function getPortByIdOrName(input: string): GcamPortSpec {
  const norm = input.trim().toLowerCase()
  const exact = PORT_MAP.get(norm)
  if (exact) return exact
  if (norm.includes('agc') && norm.includes('9.2')) return PORT_MAP.get('agc-9.2')!
  if (norm.includes('agc') && norm.includes('8.8')) return PORT_MAP.get('agc-8.8')!
  if (norm.includes('agc') && norm.includes('8.4')) return PORT_MAP.get('agc-8.4')!
  if (norm.includes('agc')) return PORT_MAP.get('agc-9.1')!
  if (norm.includes('lmc') && norm.includes('8.3')) return PORT_MAP.get('lmc-8.3')!
  if (norm.includes('lmc') && norm.includes('r17')) return PORT_MAP.get('lmc-8.4-r17')!
  if (norm.includes('bsg') && norm.includes('8.9')) return PORT_MAP.get('bsg-8.9')!
  if (norm.includes('bsg') || norm.includes('mgc')) return PORT_MAP.get('bsg-9.2')!
  if (norm.includes('sgcam') && norm.includes('8.4')) return PORT_MAP.get('sgcam-8.4')!
  if (norm.includes('sgcam') || norm.includes('shamim')) return PORT_MAP.get('sgcam-8.5')!
  return PORT_MAP.get('lmc-8.4')!
}
