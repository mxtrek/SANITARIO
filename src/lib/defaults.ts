import { createDefaultDxfSettings } from './dxfExport';
import { ARTEFACTOS_CATALOGO, MESES_ES } from './normativa';
import { createBlankPendientesState, createExamplePendientesState } from './pendientesCalc';
import type { ArtefactoEntry, EettConfig, ProjectData } from './types';

function currentMonthYear(): string {
  const now = new Date();
  return `${MESES_ES[now.getMonth()]} ${now.getFullYear()}`;
}

export function createDefaultEettConfig(overrides?: Partial<EettConfig>): EettConfig {
  return {
    formatoNormas: 'tabla',
    marcaTuberia: 'VINILIT sanitario',
    longitudTuboM: 6,
    tipoUnionTuberia: 'uniones cementales',
    solucionCamarasInspeccion: 'prefab_hormigon',
    solucionDesgrasadoras: 'prefab_infraplast',
    detalleDesgrasadorasPrefab: '',
    incluirAguasGrises: false,
    modeloFiltroAguasGrises: 'aqua2use_ug_gwdd',
    nombreFiltroAguasGrisesCustom: '',
    incluirEstanqueRiego: false,
    capacidadEstanqueRiegoLitros: 2000,
    incluirCloradoraDecloradora: true,
    incluirDecloracion: true,
    cloracionTabletasMes: 5,
    decloracionTabletasMes: 3,
    solucionTratamiento: 'auto',
    plantaMarca: 'INFRAPLAST',
    plantaRadierTexto: '0,66 m x 0,51 m y espesor 7 cm',
    plantaLineaAireDiamMm: 40,
    plantaLineaAireMaxM: 5,
    plantaLineaAireMaxCodos: 4,
    plantaRequerimientoElectrico: '50 Hz, 220 V, 1,0 A y 0,25 kW/hr',
    incluirVentilaciones: true,
    alturaVentilacionTechumbreM: 0.6,
    incluirPruebaBolaLuz: false,
    textoDrenExtra: '',
    notasAdicionalesEett: '',
    ...overrides,
  };
}

export function buildEmptyArtefactos(): ArtefactoEntry[] {
  return ARTEFACTOS_CATALOGO.map((a) => ({
    id: a.id,
    nombre: a.nombre,
    sigla: a.sigla,
    siglaTabla2: a.siglaTabla2,
    cantidad: 0,
    activoEnTabla1: a.defaultEnTabla1,
  }));
}

export function createExampleProject(): ProjectData {
  const templateCounts: Record<string, number> = {
    wc: 7,
    lo: 8,
    bll: 6,
    lp: 2,
    lvaj: 1,
    mlav: 1,
    lvo: 1,
  };

  return {
    codigoProyecto: 'ARCH_08/01/2020-IMP_22/04/2019',
    identificacionLote: 'LOTE 3',
    propietario: 'OSCAR MAURICIO OPAZO LARA',
    direccion: 'CALLE RANCO N.° 1527',
    sector: 'LOS PINOS - REÑACA',
    comuna: 'VIÑA DEL MAR',
    mesAnio: 'MAYO 2026',
    tipoInstalacionId: 'casa_habitacion',
    tipoInstalacionTexto: 'vivienda',
    numeroUsuarios: 6,
    etiquetaUsuarios: 'PERSONAS',
    materialRed: 'PVC',
    formatoPapel: 'letter',
    tipografia: 'narrow',

    proyectista: 'MAX AMPUERO SIMPSON',
    proyectistaTitulo: 'PROYECTISTA',
    proyectistaEmail: 'mampuero@runbox.com',
    proyectistaTelefono: '+56 9 95972274',
    logoTexto: 'M|A|S|',
    logoImageDataUrl: null,
    firmaImageDataUrl: null,
    incluirQR: true,
    incluirTabla3CuatroPorCiento: false,

    tipoSolucion: 'particular',
    incluirCamarasInspeccion: true,
    tipoCamaraInspeccion: 'rectangular',
    profundidadMaxCamara: 'hasta_1',
    camarasPrefabs: true,

    incluirDesgrasadoras: true,
    desgrasadoras: [
      {
        id: 'dg-1',
        numero: 1,
        recinto: 'COCINA',
        dotacionLabel: 'Vivienda',
        crm: 1.2,
        concentracionGrasas: 150,
        duracionJornada: 12,
        minutosRetencion: 30,
        modoVolumen: 'rectangular',
        ancho: 0.8,
        largo: 1.5,
        profLiquido: 0.8,
        alturaAguas: 0.8,
        diametroInferior: 0.97,
        diametroSuperior: 1.12,
        volumenDirecto: 0.96,
        profundidadProyectada: 0.96,
        artefactos: [
          { id: 'lp', nombre: 'Lavaplatos', sigla: 'Lp', cantidad: 1, gastoUnitario: 12 },
          { id: 'lvaj', nombre: 'Maquina Lavavajillas', sigla: 'Mlvaj', cantidad: 1, gastoUnitario: 15 },
        ],
      },
      {
        id: 'dg-2',
        numero: 2,
        recinto: 'QUINCHO',
        dotacionLabel: 'Vivienda',
        crm: 1.2,
        concentracionGrasas: 150,
        duracionJornada: 12,
        minutosRetencion: 30,
        modoVolumen: 'rectangular',
        ancho: 0.6,
        largo: 1.2,
        profLiquido: 0.7,
        alturaAguas: 0.7,
        diametroInferior: 0.9,
        diametroSuperior: 1.08,
        volumenDirecto: 0.5,
        profundidadProyectada: 0.84,
        artefactos: [
          { id: 'lp', nombre: 'Lavaplatos', sigla: 'Lp', cantidad: 1, gastoUnitario: 12 },
        ],
      },
    ],

    incluirCortadoraJabon: true,
    cortadoraJabon: {
      id: 'cj-1',
      recinto: 'LOGGIA',
      dotacionLabel: 'Vivienda',
      crm: 1.2,
      concentracionGrasas: 150,
      duracionJornada: 12,
      minutosRetencion: 30,
      modoVolumen: 'rectangular',
      ancho: 0.8,
      largo: 1.5,
      profLiquido: 0.8,
      alturaAguas: 0.8,
      diametroInferior: 0.97,
      diametroSuperior: 1.12,
      volumenDirecto: 0.96,
      profundidadProyectada: 0.96,
      artefactos: [
        { id: 'lvo', nombre: 'Lavadero', sigla: 'Lv', cantidad: 1, gastoUnitario: 15 },
        { id: 'mlav', nombre: 'Maquina Lavadora', sigla: 'Mlv', cantidad: 1, gastoUnitario: 15 },
      ],
    },

    tipoTratamiento: 'planta_prefabricada',
    modeloTratamiento: 'AQUABLOCK 10',
    sistemaTratamientoDescripcion:
      'El sistema de tratamiento es de lodos activados por aireación extendida.',
    dotacion: 250,
    porcentajeLodos: 20,
    volumenUtilDisponibleLitros: 3000,
    capacidadTotalTratamientoLitros: 3000,
    frecuenciaLimpiezaTratamiento: 'una vez al año',

    incluirCamaraContacto: true,
    retencionMinCamaraContacto: 30,
    volumenProyectadoCamaraContacto: 100,

    tipoInfiltracion: 'dren',
    calicatasMinutos: [10],
    tasaManualOverride: false,
    tasaDrenManual: 70,
    tasaPozoManual: 95,

    profundidadUtilDren: 1.75,
    largoCadaDren: 7.5,
    numeroDrenes: 2,

    diametroUtilPozo: 1.5,
    profundidadProyectadaPozo: 2.5,

    empresaSanitaria: 'ESVAL S.A.',
    diametroUnionDomiciliaria: 110,
    cotaColectorInfo: '',

    clasePrincipal: 1,
    permitirClasesMixtas: false,
    artefactos: ARTEFACTOS_CATALOGO.map((a) => ({
      id: a.id,
      nombre: a.nombre,
      sigla: a.sigla,
      siglaTabla2: a.siglaTabla2,
      cantidad: templateCounts[a.id] ?? 0,
      activoEnTabla1: a.defaultEnTabla1,
    })),

    artefactosValidados: true,
    validacionCheckbox: true,
    validacionFecha: null,
    ultimoAnalisisPlano: null,

    notas: [
      'La solución de aguas lluvias es independiente del sistema de alcantarillado.',
      'En un radio de 20 metros en torno al pozo no podrá haber captación de aguas.',
    ],
    conclusionesExtra: '',
    eett: createDefaultEettConfig({
      solucionCamarasInspeccion: 'prefab_hormigon',
      solucionDesgrasadoras: 'prefab_infraplast',
      incluirCloradoraDecloradora: true,
      solucionTratamiento: 'auto',
    }),
    pendientes: createExamplePendientesState(),
    dxfSettings: createDefaultDxfSettings(),
  };
}

export function createBlankProject(): ProjectData {
  return {
    codigoProyecto: '',
    identificacionLote: '',
    propietario: '',
    direccion: '',
    sector: '',
    comuna: '',
    mesAnio: currentMonthYear(),
    tipoInstalacionId: 'casa_habitacion',
    tipoInstalacionTexto: 'vivienda',
    numeroUsuarios: 4,
    etiquetaUsuarios: 'PERSONAS',
    materialRed: 'PVC',
    formatoPapel: 'letter',
    tipografia: 'narrow',

    proyectista: '',
    proyectistaTitulo: 'PROYECTISTA',
    proyectistaEmail: '',
    proyectistaTelefono: '',
    logoTexto: 'M|A|S|',
    logoImageDataUrl: null,
    firmaImageDataUrl: null,
    incluirQR: true,
    incluirTabla3CuatroPorCiento: false,

    tipoSolucion: 'particular',
    incluirCamarasInspeccion: true,
    tipoCamaraInspeccion: 'rectangular',
    profundidadMaxCamara: 'hasta_1',
    camarasPrefabs: true,

    incluirDesgrasadoras: true,
    desgrasadoras: [
      {
        id: 'dg-1',
        numero: 1,
        recinto: 'COCINA',
        dotacionLabel: 'Vivienda',
        crm: 1.2,
        concentracionGrasas: 150,
        duracionJornada: 12,
        minutosRetencion: 30,
        modoVolumen: 'rectangular',
        ancho: 0.6,
        largo: 1.2,
        profLiquido: 0.7,
        alturaAguas: 0.7,
        diametroInferior: 0.9,
        diametroSuperior: 1.08,
        volumenDirecto: 0.5,
        profundidadProyectada: 0.84,
        artefactos: [
          { id: 'lp', nombre: 'Lavaplatos', sigla: 'Lp', cantidad: 1, gastoUnitario: 12 },
        ],
      },
    ],

    incluirCortadoraJabon: false,
    cortadoraJabon: {
      id: 'cj-1',
      recinto: 'LOGGIA',
      dotacionLabel: 'Vivienda',
      crm: 1.2,
      concentracionGrasas: 150,
      duracionJornada: 12,
      minutosRetencion: 30,
      modoVolumen: 'rectangular',
      ancho: 0.7,
      largo: 1.5,
      profLiquido: 0.7,
      alturaAguas: 0.7,
      diametroInferior: 0.97,
      diametroSuperior: 1.12,
      volumenDirecto: 0.74,
      profundidadProyectada: 0.84,
      artefactos: [
        { id: 'mlav', nombre: 'Maquina Lavadora', sigla: 'Mlv', cantidad: 2, gastoUnitario: 15 },
      ],
    },

    tipoTratamiento: 'fosa_prefabricada',
    modeloTratamiento: 'FOSA 2500 L',
    sistemaTratamientoDescripcion:
      'Fosa séptica prefabricada impermeable con cámara de sedimentación y digestión anaeróbica.',
    dotacion: 250,
    porcentajeLodos: 20,
    volumenUtilDisponibleLitros: 2500,
    capacidadTotalTratamientoLitros: 2500,
    frecuenciaLimpiezaTratamiento: 'una vez al año',

    incluirCamaraContacto: false,
    retencionMinCamaraContacto: 30,
    volumenProyectadoCamaraContacto: 100,

    tipoInfiltracion: 'dren',
    calicatasMinutos: [10],
    tasaManualOverride: false,
    tasaDrenManual: 70,
    tasaPozoManual: 95,

    profundidadUtilDren: 1.5,
    largoCadaDren: 6.0,
    numeroDrenes: 2,

    diametroUtilPozo: 1.5,
    profundidadProyectadaPozo: 2.5,

    empresaSanitaria: '',
    diametroUnionDomiciliaria: 110,
    cotaColectorInfo: '',

    clasePrincipal: 1,
    permitirClasesMixtas: false,
    artefactos: buildEmptyArtefactos(),

    artefactosValidados: false,
    validacionCheckbox: false,
    validacionFecha: null,
    ultimoAnalisisPlano: null,

    notas: [
      'La solución de aguas lluvias es independiente del sistema de alcantarillado.',
      'En un radio de 20 metros en torno al pozo no podrá haber captación de aguas.',
    ],
    conclusionesExtra: '',
    eett: createDefaultEettConfig({
      solucionCamarasInspeccion: 'prefab_pead',
      solucionDesgrasadoras: 'prefab_tipo_fosa',
      incluirCloradoraDecloradora: false,
      solucionTratamiento: 'auto',
    }),
    pendientes: createBlankPendientesState(),
    dxfSettings: createDefaultDxfSettings(),
  };
}
