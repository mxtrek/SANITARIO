import type { ArtefactoId, ClaseArtefacto } from './types';

export interface ArtefactoSpec {
  id: ArtefactoId;
  nombre: string;
  sigla: string;
  siglaTabla2: string;
  availableClasses: ClaseArtefacto[];
  ueh: Record<ClaseArtefacto, number>;
  dmd: Record<ClaseArtefacto, number>; // Diámetro mínimo descarga (mm)
  gastoDefaultEsval: number; // lt/min (Anexo 3 / OC-03)
  defaultEnTabla1: boolean;
  descripcionClase?: string;
}

/**
 * RIDAA Anexo N°5 y Manual de Proyectos Tabla 5.3.1
 * Unidades de Equivalencia Hidráulica (U.E.H.) y Diámetro Mínimo de Descarga (mm)
 */
export const ARTEFACTOS_CATALOGO: ArtefactoSpec[] = [
  {
    id: 'wc',
    nombre: 'Inodoro',
    sigla: 'WC',
    siglaTabla2: 'Wc',
    availableClasses: [1, 2, 3],
    ueh: { 1: 3, 2: 5, 3: 6 },
    dmd: { 1: 100, 2: 100, 3: 100 },
    gastoDefaultEsval: 10,
    defaultEnTabla1: true,
  },
  {
    id: 'lo',
    nombre: 'Lavamanos',
    sigla: 'Lo',
    siglaTabla2: 'Lo',
    availableClasses: [1, 2, 3],
    ueh: { 1: 1, 2: 2, 3: 2 },
    dmd: { 1: 38, 2: 38, 3: 38 },
    gastoDefaultEsval: 8,
    defaultEnTabla1: true,
  },
  {
    id: 'lp',
    nombre: 'Lavaplatos',
    sigla: 'Lp',
    siglaTabla2: 'Lp',
    availableClasses: [1, 2, 3],
    ueh: { 1: 3, 2: 3, 3: 8 },
    dmd: { 1: 50, 2: 50, 3: 75 },
    gastoDefaultEsval: 12,
    defaultEnTabla1: true,
    descripcionClase: 'Clase 3 corresponde a lavaplatos de restaurantes',
  },
  {
    id: 'lvaj',
    nombre: 'Maquina Lavavajillas',
    sigla: 'Lvaj',
    siglaTabla2: 'Lvaj',
    availableClasses: [1, 2, 3],
    ueh: { 1: 3, 2: 3, 3: 6 },
    dmd: { 1: 50, 2: 50, 3: 75 },
    gastoDefaultEsval: 15,
    defaultEnTabla1: true,
  },
  {
    id: 'bo',
    nombre: 'Baño Tina',
    sigla: 'B°',
    siglaTabla2: 'B°',
    availableClasses: [1, 2, 3],
    ueh: { 1: 3, 2: 4, 3: 4 },
    dmd: { 1: 50, 2: 50, 3: 50 },
    gastoDefaultEsval: 15,
    defaultEnTabla1: true,
  },
  {
    id: 'bll',
    nombre: 'Baño Lluvia',
    sigla: 'B°ll',
    siglaTabla2: 'Bll',
    availableClasses: [1, 2, 3],
    ueh: { 1: 2, 2: 6, 3: 6 },
    dmd: { 1: 50, 2: 50, 3: 50 },
    gastoDefaultEsval: 10,
    defaultEnTabla1: true,
    descripcionClase: 'Clase 2-3 corresponde a baño lluvia múltiple / ml',
  },
  {
    id: 'lvo',
    nombre: 'Lavadero',
    sigla: 'Lvo',
    siglaTabla2: 'Lv',
    availableClasses: [1, 2, 3],
    ueh: { 1: 3, 2: 6, 3: 6 },
    dmd: { 1: 50, 2: 75, 3: 75 },
    gastoDefaultEsval: 15,
    defaultEnTabla1: true,
  },
  {
    id: 'mlav',
    nombre: 'Maquina Lavadora',
    sigla: 'MLav',
    siglaTabla2: 'Mlv',
    availableClasses: [1, 2, 3],
    ueh: { 1: 3, 2: 6, 3: 6 },
    dmd: { 1: 50, 2: 75, 3: 75 },
    gastoDefaultEsval: 15,
    defaultEnTabla1: true,
  },
  {
    id: 'bd',
    nombre: 'Bidet',
    sigla: 'Bd',
    siglaTabla2: 'Bd',
    availableClasses: [1, 2, 3],
    ueh: { 1: 1, 2: 2, 3: 2 },
    dmd: { 1: 50, 2: 50, 3: 50 },
    gastoDefaultEsval: 6,
    defaultEnTabla1: false,
  },
  {
    id: 'lc',
    nombre: 'Lavacopas',
    sigla: 'Lc',
    siglaTabla2: 'Lc',
    availableClasses: [1, 2, 3],
    ueh: { 1: 3, 2: 6, 3: 6 },
    dmd: { 1: 50, 2: 75, 3: 75 },
    gastoDefaultEsval: 12,
    defaultEnTabla1: false,
  },
  {
    id: 'ur',
    nombre: 'Urinario',
    sigla: 'Ur',
    siglaTabla2: 'Ur',
    availableClasses: [2, 3],
    ueh: { 1: 1, 2: 1, 3: 1 },
    dmd: { 1: 38, 2: 38, 3: 38 },
    gastoDefaultEsval: 6,
    defaultEnTabla1: false,
    descripcionClase: 'Aplicable en Clase 2 y 3 (Anexo N°5 RIDAA)',
  },
  {
    id: 'urp',
    nombre: 'Urinario Pedestal',
    sigla: 'UrP',
    siglaTabla2: 'UrP',
    availableClasses: [2, 3],
    ueh: { 1: 3, 2: 3, 3: 3 },
    dmd: { 1: 75, 2: 75, 3: 75 },
    gastoDefaultEsval: 6,
    defaultEnTabla1: false,
    descripcionClase: 'Aplicable en Clase 2 y 3 (Anexo N°5 RIDAA)',
  },
  {
    id: 'urm',
    nombre: 'Urinario tubería perforada / ml',
    sigla: 'UrM',
    siglaTabla2: 'UrM',
    availableClasses: [2, 3],
    ueh: { 1: 5, 2: 5, 3: 5 },
    dmd: { 1: 75, 2: 75, 3: 75 },
    gastoDefaultEsval: 10,
    defaultEnTabla1: false,
    descripcionClase: 'Por metro lineal en Clase 2 y 3',
  },
  {
    id: 'pba',
    nombre: 'Pileta con Botagua',
    sigla: 'PBA',
    siglaTabla2: 'PBA',
    availableClasses: [1, 2, 3],
    ueh: { 1: 3, 2: 3, 3: 3 },
    dmd: { 1: 50, 2: 50, 3: 50 },
    gastoDefaultEsval: 10,
    defaultEnTabla1: false,
  },
];

export const ARTEFACTO_BY_ID: Record<ArtefactoId, ArtefactoSpec> = ARTEFACTOS_CATALOGO.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ArtefactoId, ArtefactoSpec>
);

export const DESCRIPCION_CLASES: Record<ClaseArtefacto, string> = {
  1: 'Viviendas unifamiliares, departamentos, baños privados de hoteles y oficinas.',
  2: 'Servicios comunes de oficinas, fábricas y residenciales.',
  3: 'Escuelas, hoteles, edificios públicos, teatros, aeropuertos, estadios, terminales y restaurantes.',
};

/**
 * RIDAA Anexo N°6-B: Capacidad de Tuberías Horizontales (UEH máximas)
 */
export const TABLA_TUBERIAS_PRINCIPALES = [
  { d: 75, i1: 90, i2: 125, i3: 150, i4: 180 },
  { d: 100, i1: 450, i2: 630, i3: 780, i4: 900 },
  { d: 125, i1: 850, i2: 1200, i3: 1430, i4: 1700 },
  { d: 150, i1: 1350, i2: 1900, i3: 2300, i4: 2700 },
  { d: 175, i1: 2100, i2: 2900, i3: 3500, i4: 4150 },
  { d: 200, i1: 2800, i2: 3900, i3: 4750, i4: 5600 },
  { d: 250, i1: 4900, i2: 6800, i3: 8300, i4: 9800 },
  { d: 300, i1: 8000, i2: 11200, i3: 13600, i4: 16800 },
];

export const TABLA_TUBERIAS_SECUNDARIAS = [
  { d: 32, i1: 1, i2: 2, i3: 3, i4: 3 },
  { d: 38, i1: 3, i2: 5, i3: 6, i4: 7 },
  { d: 50, i1: 6, i2: 21, i3: 23, i4: 26 },
  { d: 75, i1: 36, i2: 42, i3: 47, i4: 50 },
  { d: 100, i1: 180, i2: 216, i3: 230, i4: 250 },
  { d: 125, i1: 400, i2: 480, i3: 520, i4: 560 },
  { d: 150, i1: 600, i2: 790, i3: 870, i4: 940 },
  { d: 175, i1: 1130, i2: 1350, i3: 1470, i4: 1580 },
  { d: 200, i1: 1600, i2: 1920, i3: 2080, i4: 2240 },
  { d: 250, i1: 2700, i2: 3240, i3: 3520, i4: 3780 },
  { d: 300, i1: 4200, i2: 5000, i3: 5500, i4: 6000 },
];

export interface DotacionSpec {
  id: string;
  label: string;
  textoGeneralidades: string;
  etiquetaUsuarios: string;
  unidadDotacion: string;
  rangoTexto: string;
  defaultDotacion: number;
  min: number;
  max: number;
  claseSugerida: ClaseArtefacto;
  normaNota?: string;
}

/**
 * RIDAA Anexo N°4 modificado por Resolución Exenta SISS N°2244 del 25 de julio de 2007
 */
export const DOTACIONES_ANEXO_4: DotacionSpec[] = [
  {
    id: 'casa_habitacion',
    label: 'Casa Habitación (Vivienda)',
    textoGeneralidades: 'vivienda',
    etiquetaUsuarios: 'PERSONAS',
    unidadDotacion: 'LT/HAB/DIA',
    rangoTexto: '80 - 450 L/hab/día',
    defaultDotacion: 250,
    min: 80,
    max: 450,
    claseSugerida: 1,
    normaNota: 'Res. Exenta SISS N°2244/2007 (antes 150-450)',
  },
  {
    id: 'vivienda_social',
    label: 'Vivienda Social',
    textoGeneralidades: 'vivienda social',
    etiquetaUsuarios: 'PERSONAS',
    unidadDotacion: 'LT/HAB/DIA',
    rangoTexto: '70 L/hab/día',
    defaultDotacion: 70,
    min: 70,
    max: 70,
    claseSugerida: 1,
    normaNota: 'Incorporado por Res. Exenta SISS N°2244/2007',
  },
  {
    id: 'depto_independiente',
    label: 'Edificio de Departamentos (arranque independiente)',
    textoGeneralidades: 'edificio de departamentos',
    etiquetaUsuarios: 'HABITANTES',
    unidadDotacion: 'LT/HAB/DIA',
    rangoTexto: '80 - 300 L/hab/día',
    defaultDotacion: 200,
    min: 80,
    max: 300,
    claseSugerida: 1,
    normaNota: 'Res. Exenta SISS N°2244/2007 (antes 200-300)',
  },
  {
    id: 'depto_unico',
    label: 'Edificio de Departamentos (arranque único)',
    textoGeneralidades: 'edificio de departamentos',
    etiquetaUsuarios: 'HABITANTES',
    unidadDotacion: 'LT/HAB/DIA',
    rangoTexto: '450 L/hab/día',
    defaultDotacion: 450,
    min: 450,
    max: 450,
    claseSugerida: 1,
  },
  {
    id: 'oficina_comercio',
    label: 'Locales Comerciales y Oficinas',
    textoGeneralidades: 'oficina / local comercial',
    etiquetaUsuarios: 'EMPLEADOS',
    unidadDotacion: 'LT/EMP/DIA',
    rangoTexto: '150 L/empleado/día (mín. 10 L/m²/día)',
    defaultDotacion: 150,
    min: 100,
    max: 250,
    claseSugerida: 2,
  },
  {
    id: 'industrial',
    label: 'Locales Industriales (operario por turno)',
    textoGeneralidades: 'instalación industrial',
    etiquetaUsuarios: 'OPERARIOS',
    unidadDotacion: 'LT/OP/DIA',
    rangoTexto: '150 L/operario/día',
    defaultDotacion: 150,
    min: 100,
    max: 250,
    claseSugerida: 2,
  },
  {
    id: 'educacional_ext',
    label: 'Establecimiento Educacional (externo)',
    textoGeneralidades: 'establecimiento educacional',
    etiquetaUsuarios: 'ALUMNOS',
    unidadDotacion: 'LT/ALUM/DIA',
    rangoTexto: '50 L/alumno ext./día',
    defaultDotacion: 50,
    min: 50,
    max: 200,
    claseSugerida: 3,
  },
  {
    id: 'educacional_mp',
    label: 'Establecimiento Educacional (medio pupilo)',
    textoGeneralidades: 'establecimiento educacional',
    etiquetaUsuarios: 'ALUMNOS',
    unidadDotacion: 'LT/ALUM/DIA',
    rangoTexto: '100 L/alumno mp./día',
    defaultDotacion: 100,
    min: 50,
    max: 200,
    claseSugerida: 3,
  },
  {
    id: 'restaurante',
    label: 'Bares, Restaurantes y Fuentes de Soda',
    textoGeneralidades: 'restaurante / local gastronómico',
    etiquetaUsuarios: 'M2 RECINTO',
    unidadDotacion: 'LT/M2/DIA',
    rangoTexto: '40 L/m²/día',
    defaultDotacion: 40,
    min: 30,
    max: 100,
    claseSugerida: 3,
  },
  {
    id: 'hotel_residencial',
    label: 'Hoteles y Residenciales',
    textoGeneralidades: 'hotel / residencial',
    etiquetaUsuarios: 'CAMAS',
    unidadDotacion: 'LT/CAMA/DIA',
    rangoTexto: '200 L/cama/día',
    defaultDotacion: 200,
    min: 150,
    max: 300,
    claseSugerida: 3,
  },
  {
    id: 'clinica_dispensario',
    label: 'Dispensarios y Policlínicos',
    textoGeneralidades: 'dispensario / policlínico',
    etiquetaUsuarios: 'M2 RECINTO',
    unidadDotacion: 'LT/M2/DIA',
    rangoTexto: '100 L/m²/día',
    defaultDotacion: 100,
    min: 80,
    max: 150,
    claseSugerida: 3,
  },
  {
    id: 'hospital',
    label: 'Establecimiento Hospitalario',
    textoGeneralidades: 'establecimiento hospitalario',
    etiquetaUsuarios: 'CAMAS',
    unidadDotacion: 'LT/CAMA/DIA',
    rangoTexto: '1.300 - 2.000 L/cama/día',
    defaultDotacion: 1500,
    min: 1300,
    max: 2000,
    claseSugerida: 3,
  },
];

/**
 * NCh2702.Of2002 - Dimensiones interiores de cámaras de inspección domiciliarias
 */
export const CAMARAS_NCH2702 = {
  circular: {
    hasta_1: { diametro: '0,60 m', ultima: '0,80 m', texto: 'diámetro interior de 0,60 m (última cámara 0,80 m)' },
    '1_a_2': { diametro: '0,80 m', ultima: '1,00 m', texto: 'diámetro interior de 0,80 m (última cámara 1,00 m)' },
    mayor_2: { diametro: '1,00 m', ultima: '1,20 m', texto: 'diámetro interior de 1,00 m (última cámara 1,20 m)' },
  },
  rectangular: {
    hasta_1: { dim: '0,60 x 0,60 m', ultima: '0,80 x 0,80 m', texto: '0,60 m x 0,60 m (última cámara 0,80 m x 0,80 m)' },
    '1_a_2': { dim: '1,00 x 0,70 m', ultima: '1,00 x 0,90 m', texto: '1,00 m x 0,70 m (última cámara 1,00 m x 0,90 m)' },
    mayor_2: { dim: '1,00 x 0,75 m', ultima: '1,20 x 0,95 m', texto: '1,00 m x 0,75 m (última cámara 1,20 m x 0,95 m)' },
  },
};

/**
 * Tabla Prueba de Absorción para Infiltración (Reglamento Alcantarillados Particulares)
 * Exact values transcribed from attached prueba_de_absorcion_1_9dd8981a.jpg
 */
export interface AbsorcionEntry {
  minutos: number;
  pozo: number; // lt/m2/día
  dren: number | null; // lt/m2/día (null above 50 min)
}

export const TABLA_ABSORCION: AbsorcionEntry[] = [
  { minutos: 1, pozo: 210, dren: 170 },
  { minutos: 2, pozo: 190, dren: 142 },
  { minutos: 3, pozo: 165, dren: 125 },
  { minutos: 4, pozo: 148, dren: 105 },
  { minutos: 5, pozo: 135, dren: 95 },
  { minutos: 6, pozo: 124, dren: 90 },
  { minutos: 7, pozo: 115, dren: 84 },
  { minutos: 8, pozo: 107, dren: 78 },
  { minutos: 9, pozo: 101, dren: 74 },
  { minutos: 10, pozo: 95, dren: 70 },
  { minutos: 11, pozo: 92, dren: 66 },
  { minutos: 12, pozo: 88, dren: 63 },
  { minutos: 13, pozo: 85, dren: 60 },
  { minutos: 14, pozo: 82, dren: 57 },
  { minutos: 15, pozo: 78, dren: 55 },
  { minutos: 16, pozo: 75, dren: 53 },
  { minutos: 17, pozo: 72, dren: 50 },
  { minutos: 18, pozo: 70, dren: 48 },
  { minutos: 19, pozo: 67, dren: 46 },
  { minutos: 20, pozo: 65, dren: 44 },
  { minutos: 21, pozo: 62, dren: 43 },
  { minutos: 22, pozo: 60, dren: 41 },
  { minutos: 23, pozo: 58, dren: 39 },
  { minutos: 24, pozo: 56, dren: 38 },
  { minutos: 25, pozo: 54, dren: 37 },
  { minutos: 26, pozo: 52, dren: 36 },
  { minutos: 27, pozo: 51, dren: 35 },
  { minutos: 28, pozo: 49, dren: 34 },
  { minutos: 29, pozo: 47, dren: 33 },
  { minutos: 30, pozo: 46, dren: 32 },
  { minutos: 31, pozo: 45, dren: 31 },
  { minutos: 32, pozo: 44, dren: 30 },
  { minutos: 33, pozo: 43, dren: 30 },
  { minutos: 34, pozo: 42, dren: 29 },
  { minutos: 35, pozo: 41, dren: 29 },
  { minutos: 36, pozo: 40, dren: 28 },
  { minutos: 37, pozo: 40, dren: 28 },
  { minutos: 38, pozo: 39, dren: 27 },
  { minutos: 39, pozo: 38, dren: 27 },
  { minutos: 40, pozo: 37, dren: 26 },
  { minutos: 41, pozo: 37, dren: 26 },
  { minutos: 42, pozo: 36, dren: 25 },
  { minutos: 43, pozo: 36, dren: 25 },
  { minutos: 44, pozo: 35, dren: 25 },
  { minutos: 45, pozo: 35, dren: 25 },
  { minutos: 46, pozo: 35, dren: 25 },
  { minutos: 47, pozo: 35, dren: 25 },
  { minutos: 48, pozo: 35, dren: 25 },
  { minutos: 49, pozo: 34, dren: 25 },
  { minutos: 50, pozo: 34, dren: 25 },
  { minutos: 51, pozo: 34, dren: null },
  { minutos: 52, pozo: 34, dren: null },
  { minutos: 53, pozo: 34, dren: null },
  { minutos: 54, pozo: 34, dren: null },
  { minutos: 55, pozo: 34, dren: null },
  { minutos: 56, pozo: 33, dren: null },
  { minutos: 57, pozo: 33, dren: null },
  { minutos: 58, pozo: 33, dren: null },
  { minutos: 59, pozo: 33, dren: null },
  { minutos: 60, pozo: 33, dren: null },
];

export function lookupAbsorcion(minutos: number): AbsorcionEntry {
  const clamped = Math.max(1, Math.min(60, Math.round(minutos)));
  return TABLA_ABSORCION[clamped - 1];
}

export const PRESETS_TRATAMIENTO = [
  {
    label: 'AQUABLOCK 10 — 3.000 L (Planta de Tratamiento)',
    tipo: 'planta_prefabricada' as const,
    modelo: 'AQUABLOCK 10',
    capacidadTotalLitros: 3000,
    volumenLitros: 3000,
    descripcion: 'El sistema de tratamiento es de lodos activados por aireación extendida.',
  },
  {
    label: 'BIOPLAST / PTAS 2.400 L (Planta Compacta)',
    tipo: 'planta_prefabricada' as const,
    modelo: 'PTAS 2400',
    capacidadTotalLitros: 2400,
    volumenLitros: 2400,
    descripcion: 'Sistema biológico compacto de tratamiento aeróbico de aguas servidas.',
  },
  {
    label: 'PTAS 5.000 L (Planta de Tratamiento)',
    tipo: 'planta_prefabricada' as const,
    modelo: 'PTAS 5000',
    capacidadTotalLitros: 5000,
    volumenLitros: 5000,
    descripcion: 'Sistema de lodos activados por aireación extendida de alta capacidad.',
  },
  {
    label: 'Fosa Séptica Prefabricada 1.200 L',
    tipo: 'fosa_prefabricada' as const,
    modelo: 'FOSA 1200 L',
    capacidadTotalLitros: 1200,
    volumenLitros: 1200,
    descripcion: 'Fosa séptica horizontal prefabricada en polietileno de alta densidad (PEAD) o PRFV.',
  },
  {
    label: 'Fosa Séptica Prefabricada 2.000 L',
    tipo: 'fosa_prefabricada' as const,
    modelo: 'FOSA 2000 L',
    capacidadTotalLitros: 2000,
    volumenLitros: 2000,
    descripcion: 'Fosa séptica prefabricada impermeable con cámara de sedimentación y digestión anaeróbica.',
  },
  {
    label: 'FOSA SEPTICA ROTOPLASTIC 2500 DE 2.200 L ÚTILES',
    tipo: 'fosa_prefabricada' as const,
    modelo: 'ROTOPLASTIC 2500',
    capacidadTotalLitros: 2500,
    volumenLitros: 2200,
    descripcion: 'Fosa séptica prefabricada en polietileno (PEAD) Rotoplastic 2500 con volumen útil de 2.200 litros.',
  },
  {
    label: 'Fosa Séptica Prefabricada 2.500 L',
    tipo: 'fosa_prefabricada' as const,
    modelo: 'FOSA 2500 L',
    capacidadTotalLitros: 2500,
    volumenLitros: 2500,
    descripcion: 'Fosa séptica prefabricada impermeable con cámara de sedimentación y digestión anaeróbica.',
  },
  {
    label: 'Fosa Séptica Prefabricada 3.200 L',
    tipo: 'fosa_prefabricada' as const,
    modelo: 'FOSA 3200 L',
    capacidadTotalLitros: 3200,
    volumenLitros: 3200,
    descripcion: 'Fosa séptica prefabricada de alta capacidad para viviendas o instalaciones comerciales.',
  },
  {
    label: 'Fosa Séptica In Situ (Hormigón / Albañilería)',
    tipo: 'fosa_obra' as const,
    modelo: 'HORMIGÓN ARMADO',
    capacidadTotalLitros: 2500,
    volumenLitros: 2500,
    descripcion: 'Fosa séptica construida en sitio en hormigón armado impermeable con tapas de registro herméticas.',
  },
];

export const PRESETS_DESGRASADORA = [
  { label: '0,36 m³ (0,60 × 1,00 × 0,60 m)', ancho: 0.6, largo: 1.0, profLiquido: 0.6 },
  { label: '0,50 m³ (0,60 × 1,20 × 0,70 m)', ancho: 0.6, largo: 1.2, profLiquido: 0.7 },
  { label: '0,74 m³ (0,70 × 1,50 × 0,70 m)', ancho: 0.7, largo: 1.5, profLiquido: 0.7 },
  { label: '0,96 m³ (0,80 × 1,50 × 0,80 m)', ancho: 0.8, largo: 1.5, profLiquido: 0.8 },
  { label: '1,20 m³ (0,80 × 1,70 × 0,88 m)', ancho: 0.8, largo: 1.7, profLiquido: 0.88 },
  { label: '1,44 m³ (0,80 × 2,00 × 0,90 m)', ancho: 0.8, largo: 2.0, profLiquido: 0.9 },
];

export const MESES_ES = [
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SEPTIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE',
];
