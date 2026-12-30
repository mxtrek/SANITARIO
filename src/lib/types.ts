import type { DxfExportSettings } from './dxfExport';
import type { PendientesSheetState } from './pendientesCalc';

export type ClaseArtefacto = 1 | 2 | 3;

export type TipoSolucion = 'particular' | 'publica';

export type TipoTratamiento =
  | 'planta_prefabricada'
  | 'fosa_prefabricada'
  | 'fosa_obra'
  | 'ninguno';

export type TipoInfiltracion = 'dren' | 'pozo' | 'ambos' | 'ninguno';

export type TipoCamaraInspeccion = 'rectangular' | 'circular';

export type FormatoPapel = 'letter' | 'a4';

export type TipografiaDoc = 'narrow' | 'arial' | 'calibri' | 'verdana' | 'times' | 'cambria' | 'courier';

export type ArtefactoId =
  | 'wc'
  | 'lo'
  | 'lp'
  | 'lvaj'
  | 'bo'
  | 'bll'
  | 'lvo'
  | 'mlav'
  | 'bd'
  | 'ur'
  | 'urp'
  | 'urm'
  | 'lc'
  | 'pba';

export interface ArtefactoEntry {
  id: ArtefactoId;
  nombre: string;
  sigla: string;
  siglaTabla2: string;
  cantidad: number;
  claseOverride?: ClaseArtefacto; // Optional per-row class override
  activoEnTabla1: boolean;
}

export interface ArtefactoCamaraItem {
  id: ArtefactoId;
  nombre: string;
  sigla: string;
  cantidad: number;
  gastoUnitario: number; // lt/min
}

export interface CamaraDesgrasadora {
  id: string;
  numero: number;
  recinto: string; // e.g., "COCINA", "QUINCHO"
  dotacionLabel: string; // e.g., "Vivienda", "Restaurante"
  crm: number; // e.g., 1.2 (QMC = Q * 1.2)
  concentracionGrasas: number; // mg/lt (C), default 150
  duracionJornada: number; // hrs (J), default 12
  minutosRetencion: number; // min, default 30 (Q * 0.03)
  modoVolumen: 'rectangular' | 'geometrico' | 'directo';
  ancho: number; // m, e.g., 0.60
  largo: number; // m, e.g., 1.20
  profLiquido: number; // m, e.g., 0.70
  alturaAguas: number; // m (legacy / conical)
  diametroInferior: number; // m
  diametroSuperior: number; // m
  volumenDirecto: number; // m3 (when modoVolumen === 'directo')
  profundidadProyectada: number; // m
  artefactos: ArtefactoCamaraItem[];
}

export interface CamaraCortadoraJabon {
  id: string;
  recinto: string; // e.g., "LOGGIA"
  dotacionLabel: string;
  crm: number;
  concentracionGrasas: number; // mg/lt (C)
  duracionJornada: number; // hrs (J)
  minutosRetencion: number; // min
  modoVolumen: 'rectangular' | 'geometrico' | 'directo';
  ancho: number; // m, e.g., 0.70
  largo: number; // m, e.g., 1.50
  profLiquido: number; // m, e.g., 0.70
  alturaAguas: number; // m
  diametroInferior: number; // m
  diametroSuperior: number; // m
  volumenDirecto: number; // m3
  profundidadProyectada: number; // m
  artefactos: ArtefactoCamaraItem[];
}

export interface AnalisisPlanoResultado {
  counts: Record<ArtefactoId, number>;
  notes: string;
  detectedZones: Array<{
    zone: string;
    items: Array<{ sigla: string; nombre: string; cantidad: number }>;
  }>;
  fileNames: string[];
  timestamp: string;
}

export type DocumentoActivo = 'memoria' | 'eett';

export type EettCamaraInspeccionSolucion =
  | 'prefab_hormigon'
  | 'prefab_pead'
  | 'in_situ';

export type EettDesgrasadoraSolucion =
  | 'in_situ'
  | 'prefab_tipo_fosa'
  | 'prefab_infraplast';

export type EettTratamientoSolucion =
  | 'auto'
  | 'fosa_rotoplastic'
  | 'planta_aquablock'
  | 'fosa_in_situ';

export type EettFiltroAguasGrisesModelo =
  | 'aqua2use_ug_gwdd'
  | 'prefab_generico'
  | 'personalizado';

export interface EettConfig {
  formatoNormas: 'tabla' | 'lista';
  marcaTuberia: string;
  longitudTuboM: number;
  tipoUnionTuberia: string;
  solucionCamarasInspeccion: EettCamaraInspeccionSolucion;
  solucionDesgrasadoras: EettDesgrasadoraSolucion;
  detalleDesgrasadorasPrefab: string;
  incluirAguasGrises: boolean;
  modeloFiltroAguasGrises: EettFiltroAguasGrisesModelo;
  nombreFiltroAguasGrisesCustom: string;
  incluirEstanqueRiego: boolean;
  capacidadEstanqueRiegoLitros: number;
  incluirCloradoraDecloradora: boolean;
  incluirDecloracion: boolean;
  cloracionTabletasMes: number;
  decloracionTabletasMes: number;
  solucionTratamiento: EettTratamientoSolucion;
  plantaMarca: string;
  plantaRadierTexto: string;
  plantaLineaAireDiamMm: number;
  plantaLineaAireMaxM: number;
  plantaLineaAireMaxCodos: number;
  plantaRequerimientoElectrico: string;
  incluirVentilaciones: boolean;
  alturaVentilacionTechumbreM: number;
  incluirPruebaBolaLuz: boolean;
  textoDrenExtra: string;
  notasAdicionalesEett: string;
}

export interface ProjectData {
  // Identificación y cabecera
  codigoProyecto: string;
  identificacionLote: string; // e.g. "LOTE 3"
  propietario: string;
  direccion: string; // e.g. "CALLE RANCO N.° 1527"
  sector: string; // e.g. "LOS PINOS - REÑACA"
  comuna: string; // e.g. "VIÑA DEL MAR"
  mesAnio: string; // e.g. "MAYO 2026"
  tipoInstalacionId: string; // matches DOTACIONES_ANEXO_4 id
  tipoInstalacionTexto: string; // e.g. "vivienda"
  numeroUsuarios: number;
  etiquetaUsuarios: string; // e.g. "PERSONAS" | "HABITANTES" | "EMPLEADOS" | "ALUMNOS"
  materialRed: string; // e.g. "PVC"
  formatoPapel: FormatoPapel;
  tipografia: TipografiaDoc;

  // Proyectista y branding
  proyectista: string;
  proyectistaTitulo: string;
  proyectistaEmail: string;
  proyectistaTelefono: string;
  logoTexto: string; // e.g. "M|A|S|"
  logoImageDataUrl: string | null;
  firmaImageDataUrl: string | null;
  incluirQR: boolean;
  incluirTabla3CuatroPorCiento: boolean;

  // Solución y módulos activos
  tipoSolucion: TipoSolucion;
  incluirCamarasInspeccion: boolean;
  tipoCamaraInspeccion: TipoCamaraInspeccion;
  profundidadMaxCamara: 'hasta_1' | '1_a_2' | 'mayor_2';
  camarasPrefabs: boolean;

  incluirDesgrasadoras: boolean;
  desgrasadoras: CamaraDesgrasadora[];

  incluirCortadoraJabon: boolean;
  cortadoraJabon: CamaraCortadoraJabon;

  tipoTratamiento: TipoTratamiento;
  modeloTratamiento: string; // e.g. "AQUABLOCK 10"
  sistemaTratamientoDescripcion: string;
  dotacion: number; // L/hab/dia (or unit)
  porcentajeLodos: number; // default 20
  volumenUtilDisponibleLitros: number; // e.g. 3000 (or 2200 useful for Rotoplastic 2500)
  capacidadTotalTratamientoLitros?: number; // e.g. 2500 total capacity
  frecuenciaLimpiezaTratamiento: string; // e.g. "una vez al año"

  incluirCamaraContacto: boolean;
  retencionMinCamaraContacto: number; // default 30 min
  volumenProyectadoCamaraContacto: number; // default 100 lt

  tipoInfiltracion: TipoInfiltracion;
  // Prueba de infiltración
  calicatasMinutos: number[]; // 1 to 3 tests, e.g. [10]
  tasaManualOverride: boolean;
  tasaDrenManual: number; // L/m2/dia
  tasaPozoManual: number; // L/m2/dia

  // Dren absorbente
  profundidadUtilDren: number; // m, e.g. 1.75
  largoCadaDren: number; // m, e.g. 7.5
  numeroDrenes: number; // e.g. 2

  // Pozo absorbente
  diametroUtilPozo: number; // m, e.g. 1.5
  profundidadProyectadaPozo: number; // m, e.g. 2.5

  // Conexión pública (si tipoSolucion === 'publica')
  empresaSanitaria: string;
  diametroUnionDomiciliaria: number; // mm, default 110 / 100
  cotaColectorInfo: string;

  // Tabla 1 y Tabla 2 (Artefactos y Clase)
  clasePrincipal: ClaseArtefacto;
  permitirClasesMixtas: boolean;
  artefactos: ArtefactoEntry[];

  // Validación obligatoria de Tabla 2
  artefactosValidados: boolean;
  validacionCheckbox: boolean;
  validacionFecha: string | null;
  ultimoAnalisisPlano: AnalisisPlanoResultado | null;

  // Notas y texto adicional
  notas: string[];
  conclusionesExtra: string;

  // Especificaciones Técnicas (EETT)
  eett: EettConfig;

  // Planilla de Pendientes de Cámaras
  pendientes: PendientesSheetState;

  // Preferencias de exportación DXF de tablas
  dxfSettings: DxfExportSettings;
}
