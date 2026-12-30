import { fmtInt, fmtNum, formatTratamientoElementoTexto } from './calculations';
import type {
  EettCamaraInspeccionSolucion,
  EettConfig,
  EettDesgrasadoraSolucion,
  EettFiltroAguasGrisesModelo,
  EettTratamientoSolucion,
  ProjectData,
} from './types';

export interface EettTextRun {
  text: string;
  bold?: boolean;
}

export type EettBlock =
  | { type: 'sectionHeading'; number: string; title: string }
  | { type: 'subHeading'; number: string; title: string }
  | { type: 'plainHeading'; title: string }
  | { type: 'paragraph'; runs: EettTextRun[]; uppercaseEmphasis?: boolean }
  | { type: 'bullets'; items: string[]; indent?: number }
  | {
      type: 'letterList';
      items: Array<{
        letter: string;
        text: string;
        subBullets?: string[];
        tableAfter?: {
          headers: string[];
          rows: string[][];
          colWidths?: number[];
          captionAfter?: string;
        };
      }>;
    }
  | {
      type: 'table';
      headers: string[];
      rows: string[][];
      colWidths?: number[];
      compactWidth?: boolean;
      centerAll?: boolean;
      borderless?: boolean;
      compactRows?: boolean;
      hideHeader?: boolean;
    };

export interface EettCatalogPreset {
  id: string;
  nombre: string;
  referencia: string;
  descripcion: string;
  eettPatch: Partial<EettConfig>;
  projectHint?: Partial<Pick<ProjectData, 'incluirCamaraContacto' | 'camarasPrefabs'>>;
}

export const EETT_CATALOGO_PRESETS: EettCatalogPreset[] = [
  {
    id: 'fosa_estandar_drenes',
    nombre: 'Fosa Séptica Prefabricada + Cámaras Prefab + Drenes',
    referencia: 'Modelo tipo Lote 13 (Puertecillo)',
    descripcion:
      'Cámaras de inspección y desgrasadora/cortadora prefabricadas (instalación tipo fosa), fosa séptica prefabricada Rotoplastic, drenes absorbentes y ventilaciones PVC.',
    eettPatch: {
      formatoNormas: 'tabla',
      solucionCamarasInspeccion: 'prefab_pead',
      solucionDesgrasadoras: 'prefab_tipo_fosa',
      incluirAguasGrises: false,
      incluirEstanqueRiego: false,
      incluirCloradoraDecloradora: false,
      solucionTratamiento: 'fosa_rotoplastic',
      incluirVentilaciones: true,
    },
    projectHint: {
      camarasPrefabs: true,
    },
  },
  {
    id: 'fosa_aguas_grises_riego',
    nombre: 'Fosa Séptica + Aguas Grises (Aqua 2 Use) + Cloradora + Riego',
    referencia: 'Modelo tipo Lote 22 (Quintero)',
    descripcion:
      'Cámaras de inspección prefabricadas de hormigón, desgrasadora/cortadora in situ, filtro aguas grises Aqua 2 Use UG GWDD, cámara cloradora/decloradora, estanque de riego y fosa Rotoplastic.',
    eettPatch: {
      formatoNormas: 'tabla',
      solucionCamarasInspeccion: 'prefab_hormigon',
      solucionDesgrasadoras: 'in_situ',
      incluirAguasGrises: true,
      modeloFiltroAguasGrises: 'aqua2use_ug_gwdd',
      incluirEstanqueRiego: true,
      incluirCloradoraDecloradora: true,
      incluirDecloracion: true,
      cloracionTabletasMes: 5,
      decloracionTabletasMes: 3,
      solucionTratamiento: 'fosa_rotoplastic',
      incluirVentilaciones: true,
    },
    projectHint: {
      camarasPrefabs: true,
      incluirCamaraContacto: true,
    },
  },
  {
    id: 'planta_aquablock_infraplast',
    nombre: 'Planta de Tratamiento Aeróbica (Aquablock) + Infraplast + Cloración',
    referencia: 'Modelo tipo Lote 3 (Los Pinos - Reñaca)',
    descripcion:
      'Cámaras de inspección prefabricadas de hormigón, desgrasadoras y cortadora verticales Infraplast, cámara cloradora/decloradora, planta aeróbica con soplador/radier/acometida eléctrica y drenes.',
    eettPatch: {
      formatoNormas: 'tabla',
      solucionCamarasInspeccion: 'prefab_hormigon',
      solucionDesgrasadoras: 'prefab_infraplast',
      incluirAguasGrises: false,
      incluirEstanqueRiego: false,
      incluirCloradoraDecloradora: true,
      incluirDecloracion: true,
      cloracionTabletasMes: 5,
      decloracionTabletasMes: 3,
      solucionTratamiento: 'planta_aquablock',
      plantaMarca: 'INFRAPLAST',
      incluirVentilaciones: true,
    },
    projectHint: {
      camarasPrefabs: true,
      incluirCamaraContacto: true,
    },
  },
  {
    id: 'obra_tradicional_in_situ',
    nombre: 'Obra Tradicional In Situ (Hormigón / Albañilería)',
    referencia: 'Solución constructiva en obra',
    descripcion:
      'Cámaras de inspección, desgrasadora/cortadora y fosa séptica construidas in situ en albañilería u hormigón armado impermeabilizado con estuco alisado.',
    eettPatch: {
      formatoNormas: 'tabla',
      solucionCamarasInspeccion: 'in_situ',
      solucionDesgrasadoras: 'in_situ',
      incluirAguasGrises: false,
      incluirEstanqueRiego: false,
      incluirCloradoraDecloradora: false,
      solucionTratamiento: 'fosa_in_situ',
      incluirVentilaciones: true,
    },
    projectHint: {
      camarasPrefabs: false,
    },
  },
];

export const CATALOGO_CAMARAS_INSPECCION: Array<{
  value: EettCamaraInspeccionSolucion;
  label: string;
  desc: string;
}> = [
  {
    value: 'prefab_hormigon',
    label: 'Prefabricadas de hormigón (con emplantillado, banqueta y canaleta)',
    desc: 'Tabla de dimensiones con diámetro, tapa Ø 0,60 m, base H-5 / H-10 y canaleta pendiente 3%.',
  },
  {
    value: 'prefab_pead',
    label: 'Prefabricadas de polietileno / PEAD (instalación tipo fosa)',
    desc: 'Tabla de dimensiones mínimas y montaje sobre cama de arena igual que la fosa prefabricada.',
  },
  {
    value: 'in_situ',
    label: 'Construidas in situ (albañilería u hormigón estucado)',
    desc: 'Muros 0,15/0,20 m, escalines > 1,0 m, enfierradura Ø 6 mm y estuco mortero 340 kg/cem/m³.',
  },
];

export const CATALOGO_DESGRASADORAS: Array<{
  value: EettDesgrasadoraSolucion;
  label: string;
  desc: string;
}> = [
  {
    value: 'prefab_infraplast',
    label: 'Estanque prefabricado vertical (tipo Infraplast)',
    desc: 'Especifica estanques verticales prefabricados según volúmenes de cada cámara del proyecto.',
  },
  {
    value: 'prefab_tipo_fosa',
    label: 'Prefabricadas impermeables (instalación tipo fosa)',
    desc: 'Cámaras prefabricadas impermeables a líquidos y gases montadas bajo condiciones de fosa.',
  },
  {
    value: 'in_situ',
    label: 'Construidas in situ (albañilería / hormigón impermeabilizado)',
    desc: 'Tapa 0,60×0,60 m, base H-5/H-10, muros 0,15/0,20 m, escalines, Fe Ø 6 mm y estuco alisado.',
  },
];

export const CATALOGO_TRATAMIENTO_EETT: Array<{
  value: EettTratamientoSolucion;
  label: string;
  desc: string;
}> = [
  {
    value: 'auto',
    label: 'Automático (según Paso 2 y Paso 4)',
    desc: 'Selecciona automáticamente la especificación de Planta Aeróbica, Fosa Prefabricada o Fosa In Situ.',
  },
  {
    value: 'fosa_rotoplastic',
    label: 'Fosa Séptica Prefabricada (Rotoplastic / PEAD)',
    desc: 'Excavación +20 cm, cama arena 20 cm, llenado con agua, losa ACMA si terraplén > 50 cm.',
  },
  {
    value: 'planta_aquablock',
    label: 'Planta de Tratamiento Compacta (Lodos Activados / Aquablock)',
    desc: 'Losa soporte + 10 cm arena, compactación hidráulica, radier soplador, línea aire y acometida eléctrica.',
  },
  {
    value: 'fosa_in_situ',
    label: 'Fosa Séptica In Situ (Hormigón Armado / Albañilería)',
    desc: 'Excavación, emplantillado, muros impermeabilizados, tabiques separadores y losa con tapas herméticas.',
  },
];

export const CATALOGO_FILTRO_AGUAS_GRISES: Array<{
  value: EettFiltroAguasGrisesModelo;
  label: string;
}> = [
  { value: 'aqua2use_ug_gwdd', label: 'AQUA 2 USE MODELO UG GWDD (Enterrado)' },
  { value: 'prefab_generico', label: 'Filtro prefabricado de aguas grises con mallas filtrantes' },
  { value: 'personalizado', label: 'Otro modelo (especificar manualmente)' },
];

export const NORMAS_MATERIALES_ROWS: [string, string][] = [
  [
    'NCH 259, Of. 72',
    'Cobre: Cobre aleado y aleaciones de cobre. Tubos sin costura. Terminología, especificaciones generales y métodos de ensayos.',
  ],
  [
    'NCH 951E, Of. 74',
    'Cobre. Cobre aleado. Tubos sin costura. Tipos K, L, M. Especificaciones particulares.',
  ],
  ['NCH 96, Of. 80', 'Accesorios de unión para tubos de cobre. Partes 1 al 37.'],
  [
    'NCH 700E, Of. 69',
    'Llaves y Válvulas de uso domiciliario para agua potable. Especificaciones.',
  ],
  ['NCH 1644, Of. 79', 'Cobre y aleaciones, tubos soldados. Requisitos generales y ensayes.'],
  ['NCH 399', 'Tubos de policloruro de vinilo (PVC), rígido para conducción de fluidos a presión.'],
  ['NCH 815E, Of. 71', 'Tubos de policloruro de vinilo rígido. Métodos de ensaye.'],
  [
    'NCh 1635, Of. 94',
    'Tubos de policloruro de vinilo (PVC) rígido para instalaciones sanitarias de alcantarillado domiciliario. Requisitos.',
  ],
];

export const NORMAS_SEGURIDAD_ROWS: [string, string][] = [
  ['NCh 347', 'Prescripciones de Seguridad en la Demolición.'],
  ['NCh 349', 'Prescripciones de Seguridad en Excavaciones.'],
  ['NCh 350', 'Instalaciones Eléctricas Provisionales en la construcción.'],
  ['NCh 351', 'Prescripciones Generales de Seguridad para Escalas Portátiles de Madera.'],
  ['NCh 436', 'Prescripciones Generales acerca de Prevención de Accidentes del Trabajo.'],
  ['NCh 438', 'Protecciones de Uso Personal.'],
  ['NCh 439', 'Señales para Prevención de Accidentes en la Industria.'],
  ['NCh 502', 'Guantes de Seguridad. Terminología y Clasificación.'],
  ['NCh 721', 'Protección Personal. Calzado de Seguridad. Terminología y Clasificación.'],
  ['NCh 1301', 'Protección Personal. Anteojos Protectores contra Impactos. Requisitos.'],
  ['NCh 1331-1', 'Protección Personal. Protectores contra el Ruido.'],
  ['NCh 1331', 'Protección Personal. Parte 2: Procedimiento para la Protección contra el ruido.'],
  ['NCh 1411-1', 'Prevención de Riesgos. Parte 1. Letreros de Seguridad.'],
  ['NCh 1619', 'Protección Auditiva. Molestias provocadas por el Ruido a la Comunidad.'],
];

export const NORMAS_SUELOS_ROWS: [string, string][] = [
  ['NCh 1515', 'Mecánica de Suelos. Determinación de la humedad.'],
  ['NCh 1516', 'Mecánica de Suelos. Determinación de la densidad en el terreno. Método del cono de arena.'],
  ['NCh 1517-1', 'Mecánica de Suelos. Límite de consistencia. Parte 1. Determinación del Límite plástico.'],
  [
    'NCh 1534-1',
    'Mecánica de Suelos. Relaciones humedad-densidad. Parte 1. Métodos de compactación con pisón de 2,5 Kg. y 460 mm de caída.',
  ],
  [
    'NCh 1534-2',
    'Mecánica de Suelos. Relaciones humedad-densidad. Parte 2. Métodos de compactación con pisón de 4,5 Kg. y 460 mm de caída.',
  ],
  ['NCh 1726', 'Mecánica de Suelos. Determinación de la densidad relativa.'],
  ['NCh D421', 'Preparación de muestras.'],
  ['NCh D422', 'Determinación de la granulometría.'],
  ['ASTM C127 y D854', 'Determinación del peso específico.'],
];

function numberWordEs(n: number): string {
  const words: Record<number, string> = {
    1: 'UN',
    2: 'DOS',
    3: 'TRES',
    4: 'CUATRO',
    5: 'CINCO',
    6: 'SEIS',
  };
  return words[n] ?? String(n);
}

export function resolveEffectiveTratamientoSolucion(
  project: ProjectData
): Exclude<EettTratamientoSolucion, 'auto'> {
  if (project.eett.solucionTratamiento !== 'auto') {
    return project.eett.solucionTratamiento;
  }
  if (project.tipoTratamiento === 'planta_prefabricada') return 'planta_aquablock';
  if (project.tipoTratamiento === 'fosa_obra') return 'fosa_in_situ';
  return 'fosa_rotoplastic';
}

export function buildAutoInfraplastDetail(project: ProjectData): string {
  const parts: string[] = [];
  if (project.incluirDesgrasadoras && project.desgrasadoras.length > 0) {
    for (const dg of project.desgrasadoras) {
      const volL = Math.round((dg.ancho * dg.largo * dg.profLiquido) * 1000);
      const capComercial = volL <= 650 ? 650 : volL <= 1200 ? 1200 : Math.ceil(volL / 100) * 100;
      const label =
        project.desgrasadoras.length > 1
          ? `Cámara Desgrasadora N°${dg.numero} (${dg.recinto || 'Cocina'})`
          : `Cámara Desgrasadora (${dg.recinto || 'Cocina'})`;
      parts.push(`de ${fmtInt(capComercial)} litros en el caso de la ${label}`);
    }
  }
  if (project.tipoSolucion === 'particular' && project.incluirCortadoraJabon) {
    const cj = project.cortadoraJabon;
    const volL = Math.round((cj.ancho * cj.largo * cj.profLiquido) * 1000);
    const capComercial = volL <= 650 ? 650 : volL <= 1200 ? 1200 : Math.ceil(volL / 100) * 100;
    parts.push(`de ${fmtInt(capComercial)} litros en el caso de la Cámara Cortadora de Jabón`);
  }
  if (parts.length === 0) {
    return 'un estanque prefabricado vertical marca Infraplast de capacidad conforme a planos de detalle';
  }
  if (parts.length === 1) {
    return `un estanque prefabricado vertical marca Infraplast ${parts[0]}`;
  }
  const last = parts.pop();
  return `estanques prefabricados verticales marca Infraplast ${parts.join(', ')} y ${last}`;
}

export function buildEettObjetivosSummary(project: ProjectData): {
  tituloSolucion: string;
  elementosTexto: string;
} {
  const isPart = project.tipoSolucion === 'particular';
  const eett = project.eett;
  const elems: string[] = [];

  // Desgrasadoras y Cortadora de Jabón
  const hasDg = project.incluirDesgrasadoras && project.desgrasadoras.length > 0;
  const hasCj = isPart && project.incluirCortadoraJabon;
  const dgSuffix = eett.solucionDesgrasadoras === 'in_situ' ? 'IN SITU' : 'PREFABRICADA';
  const dgSuffixPl = eett.solucionDesgrasadoras === 'in_situ' ? 'IN SITU' : 'PREFABRICADAS';

  if (hasDg && hasCj) {
    const dgLabel = project.desgrasadoras.length > 1 ? 'CÁMARAS DESGRASADORAS' : 'CÁMARA DESGRASADORA';
    elems.push(`${dgLabel} Y CORTADORA DE JABÓN ${dgSuffixPl}`);
  } else if (hasDg) {
    elems.push(
      project.desgrasadoras.length > 1
        ? `CÁMARAS DESGRASADORAS ${dgSuffixPl}`
        : `CÁMARA DESGRASADORA ${dgSuffix}`
    );
  } else if (hasCj) {
    elems.push(`CÁMARA CORTADORA DE JABÓN ${dgSuffix}`);
  }

  // Cámaras de inspección
  if (project.incluirCamarasInspeccion) {
    elems.push(
      eett.solucionCamarasInspeccion === 'in_situ'
        ? 'CÁMARAS DE INSPECCIÓN IN SITU'
        : 'CÁMARAS DE INSPECCIÓN PREFABRICADAS'
    );
  }

  // Aguas grises
  if (isPart && eett.incluirAguasGrises) {
    elems.push('SISTEMA DE SEPARACIÓN Y TRATAMIENTO DE AGUAS GRISES');
  }

  // Cloradora / Decloradora
  if (isPart && eett.incluirCloradoraDecloradora) {
    elems.push(
      eett.incluirDecloracion ? 'CÁMARA CLORADORA Y DECLORADORA' : 'CÁMARA CLORADORA'
    );
  }

  // Tratamiento primario (nombre, tipo y capacidad total según paso Cálculos)
  if (isPart && project.tipoTratamiento !== 'ninguno') {
    const eff = resolveEffectiveTratamientoSolucion(project);
    const tipoEfectivo =
      eff === 'planta_aquablock'
        ? 'planta_prefabricada'
        : eff === 'fosa_in_situ'
        ? 'fosa_obra'
        : 'fosa_prefabricada';
    const tratTxt = formatTratamientoElementoTexto(project, tipoEfectivo);
    if (tratTxt) {
      elems.push(tratTxt);
    }
  }

  // Disposición final
  if (isPart) {
    if (project.tipoInfiltracion === 'dren' || project.tipoInfiltracion === 'ambos') {
      const n = Math.max(1, Math.round(project.numeroDrenes));
      const largoTxt = fmtNum(project.largoCadaDren, 1);
      elems.push(
        n === 1
          ? `UN DREN ABSORBENTE DE ${largoTxt} METROS DE LARGO`
          : `${numberWordEs(n)} DRENES ABSORBENTES DE ${largoTxt} METROS DE LARGO CADA UNO`
      );
    }
    if (project.tipoInfiltracion === 'pozo' || project.tipoInfiltracion === 'ambos') {
      elems.push(
        `POZO ABSORBENTE DE Ø ${fmtNum(project.diametroUtilPozo, 2)} M Y ${fmtNum(
          project.profundidadProyectadaPozo,
          2
        )} M DE PROFUNDIDAD`
      );
    }
  } else {
    const emp = project.empresaSanitaria.trim()
      ? ` DE ${project.empresaSanitaria.trim().toUpperCase()}`
      : '';
    elems.push(
      `UNIÓN DOMICILIARIA DE Ø ${project.diametroUnionDomiciliaria} MM A COLECTOR PÚBLICO${emp}`
    );
  }

  let joined = '';
  if (elems.length === 0) {
    joined = 'RED DE ALCANTARILLADO INTERIOR Y EXTERIOR';
  } else if (elems.length === 1) {
    joined = elems[0];
  } else {
    const last = elems[elems.length - 1];
    joined = `${elems.slice(0, -1).join(', ')} Y ${last}`;
  }

  if (eett.incluirVentilaciones) {
    joined += ', CON SUS RESPECTIVAS VENTILACIONES';
  }

  return {
    tituloSolucion: isPart
      ? 'SOLUCIÓN PARTICULAR DE ALCANTARILLADO'
      : 'CONEXIÓN A RED PÚBLICA DE ALCANTARILLADO',
    elementosTexto: joined,
  };
}

export interface EettDocumentModel {
  docTitle: string;
  headerTitle: string;
  coverLines: string[];
  blocks: EettBlock[];
}

export function buildEettDocument(project: ProjectData): EettDocumentModel {
  const isPart = project.tipoSolucion === 'particular';
  const eett = project.eett;

  const docTitle = isPart
    ? 'ESPECIFICACIONES TÉCNICAS - SISTEMA DE ALCANTARILLADO PARTICULAR'
    : 'ESPECIFICACIONES TÉCNICAS - SISTEMA DE ALCANTARILLADO DOMICILIARIO';

  const headerTitle = isPart
    ? 'PROYECTO DE ALCANTARILLADO PARTICULAR'
    : 'PROYECTO DE ALCANTARILLADO DOMICILIARIO';

  const coverLines: string[] = [];
  if (project.identificacionLote.trim()) coverLines.push(project.identificacionLote.trim().toUpperCase());
  if (project.direccion.trim()) coverLines.push(project.direccion.trim().toUpperCase());
  if (project.sector.trim()) coverLines.push(project.sector.trim().toUpperCase());
  if (project.comuna.trim()) coverLines.push(`COMUNA DE ${project.comuna.trim().toUpperCase()}`);
  if (project.mesAnio.trim()) coverLines.push(project.mesAnio.trim().toUpperCase());
  if (project.proyectista.trim()) {
    coverLines.push(
      `${(project.proyectistaTitulo || 'PROYECTISTA').trim().toUpperCase()}: ${project.proyectista
        .trim()
        .toUpperCase()}`
    );
  }

  const ubicacion = [
    project.identificacionLote.trim(),
    project.direccion.trim(),
    project.sector.trim(),
    project.comuna.trim() ? `COMUNA DE ${project.comuna.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ')
    .toUpperCase();

  const summary = buildEettObjetivosSummary(project);
  const blocks: EettBlock[] = [];

  // DISPOSICIONES GENERALES
  blocks.push({ type: 'plainHeading', title: 'DISPOSICIONES GENERALES' });
  blocks.push({ type: 'plainHeading', title: 'OBJETIVOS DEL PROYECTO' });

  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: `El presente documento se refiere a los trabajos relacionados con las instalaciones del sistema de alcantarillado del proyecto de ${
          project.tipoInstalacionTexto || 'vivienda'
        } ubicado en ${ubicacion || 'el emplazamiento señalado en planos'}.`,
      },
    ],
  });

  blocks.push({
    type: 'paragraph',
    runs: [
      { text: 'El proyecto considera una ' },
      { text: summary.tituloSolucion, bold: true },
      { text: ', incorporando: ' },
      { text: `${summary.elementosTexto}. `, bold: true },
      { text: `La red será de ${project.materialRed || 'PVC'} y el número de usuarios total es de ` },
      {
        text: `${project.numeroUsuarios} ${(project.etiquetaUsuarios || 'PERSONAS').toUpperCase()}.`,
        bold: true,
      },
    ],
  });

  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Las instalaciones se materializarán según el proyecto, las Especificaciones Técnicas, los Estándares Técnicos y las Normas vigentes para instalaciones domiciliarias de alcantarillado (RIDAA). Se debe tener presente que cualquier modificación de los trazados de la red deberá contar con el V° B° de la Inspección Técnica.',
      },
    ],
  });

  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Asimismo, debe entenderse que estas especificaciones contemplan solo los aspectos más importantes de la instalación, sin entrar en descripción de detalles. No obstante, el Contratista será responsable por una óptima ejecución del sistema general y de incluir todos los elementos menores no especificados, asegurando que cumplan con las normas y estándares técnicos aplicables.',
      },
    ],
  });

  // 1.1 DISCREPANCIA ENTRE DOCUMENTOS
  blocks.push({ type: 'subHeading', number: '1.1.', title: 'DISCREPANCIA ENTRE DOCUMENTOS' });
  blocks.push({
    type: 'paragraph',
    runs: [{ text: 'En caso de discrepancia entre los documentos se considerará:' }],
  });
  blocks.push({
    type: 'letterList',
    items: [
      {
        letter: 'a)',
        text: 'En los planos, las cotas prevalecen sobre el dibujo y los planos de detalles sobre los generales.',
      },
      {
        letter: 'b)',
        text: 'Los planos priman sobre las especificaciones.',
      },
      {
        letter: 'c)',
        text: 'Cualquier anotación o indicación en los planos y que no esté señalada en las especificaciones, o viceversa, se considerará especificada en ambos documentos.',
      },
    ],
  });

  // 1.2 CONSIDERACIONES GENERALES
  blocks.push({ type: 'subHeading', number: '1.2.', title: 'CONSIDERACIONES GENERALES' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'El contratista no podrá realizar trabajos nocturnos que originen ruidos en áreas residenciales. Se consideran como tales, entre otros, los siguientes:',
      },
    ],
  });
  blocks.push({
    type: 'letterList',
    items: [
      { letter: 'a)', text: 'Roturas de Pavimentos' },
      { letter: 'b)', text: 'Trabajo de excavación con equipos mecanizados' },
      { letter: 'c)', text: 'Colocación de Hormigones' },
      { letter: 'd)', text: 'Compactación de Rellenos' },
    ],
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'La I.T.O. calificará la ejecución de otros trabajos que pudieran ser origen de ruidos molestos.',
      },
    ],
  });

  // 2. NORMAS
  blocks.push({ type: 'sectionHeading', number: '2.', title: 'NORMAS' });
  blocks.push({ type: 'subHeading', number: '2.1.', title: 'MATERIALES' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Los materiales deberán cumplir con las normas INN que se indican. Estos deberán ser de la mejor calidad y de primer uso, en perfecto estado de conservación.',
      },
    ],
  });

  if (eett.formatoNormas === 'tabla') {
    blocks.push({
      type: 'table',
      headers: ['Norma', 'Descripción'],
      rows: NORMAS_MATERIALES_ROWS,
      colWidths: [22, 78],
      borderless: true,
      compactRows: true,
    });
  } else {
    blocks.push({
      type: 'bullets',
      items: NORMAS_MATERIALES_ROWS.map(([n, d]) => `${n} : ${d}`),
    });
  }

  blocks.push({ type: 'subHeading', number: '2.2.', title: 'SEGURIDAD' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'En la ejecución de los trabajos, el contratista deberá tomar las medidas de seguridad necesarias para la protección de su propio personal, de los transeúntes y de la propiedad ajena, considerando las prescripciones indicadas en las siguientes Normas INN.',
      },
    ],
  });

  if (eett.formatoNormas === 'tabla') {
    blocks.push({
      type: 'table',
      headers: ['Norma', 'Descripción'],
      rows: NORMAS_SEGURIDAD_ROWS,
      colWidths: [22, 78],
      borderless: true,
      compactRows: true,
    });
  } else {
    blocks.push({
      type: 'bullets',
      items: NORMAS_SEGURIDAD_ROWS.map(([n, d]) => `${n} : ${d}`),
    });
  }

  // 3. MATERIALES
  blocks.push({ type: 'sectionHeading', number: '3.', title: 'MATERIALES' });
  blocks.push({ type: 'subHeading', number: '3.1.', title: 'CALIDAD DE LOS MATERIALES' });
  blocks.push({
    type: 'letterList',
    items: [
      {
        letter: 'a)',
        text: 'Todos los materiales serán suministrados por el Contratista los que deberán ser de primer uso y contar con certificación de calidad por parte de un Organismo o Persona Natural, calificados por el INN y aceptado por la Superintendencia de Servicios Sanitarios.',
      },
      {
        letter: 'b)',
        text: 'Cualquier material que no cumpla con lo señalado anteriormente o que, con la certificación solicitada, a juicio de la Inspección, podrá rechazarse por ésta.',
      },
    ],
  });

  // 4. INTERFERENCIAS CON OBRAS Y SERVICIOS
  blocks.push({
    type: 'sectionHeading',
    number: '4.',
    title: 'INTERFERENCIAS CON OBRAS Y SERVICIOS',
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'El contratista deberá verificar la existencia de postaciones, árboles, canalizaciones de superficies y subterráneas y otros ductos que interfieran con las obras, para que se tomen medidas necesarias para evitar accidentes, interrupciones e interferencias con otros servicios. Serán de entera responsabilidad del contratista todas las reparaciones por daño a instalaciones existentes.',
      },
    ],
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'El contratista informará a todas las empresas de servicios, que puedan verse afectadas, el inicio de los trabajos en la vía pública.',
      },
    ],
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'El Contratista deberá considerar la ejecución a su costo, de todas aquellas modificaciones necesarias para resolver las interferencias entre las tuberías proyectadas y otras instalaciones y que no hayan sido contempladas en el Proyecto.',
      },
    ],
  });

  blocks.push({ type: 'subHeading', number: '4.1.', title: 'MODIFICACIONES A LAS ESPECIFICACIONES' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Sólo se considerarán válidas aquellas modificaciones a las especificaciones del Proyecto que sean comunicadas por la I.T.O. al Contratista, quien lo hará por escrito.',
      },
    ],
  });

  blocks.push({ type: 'subHeading', number: '4.2.', title: 'AUTORIZACIONES O APROBACIONES' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Las autorizaciones o aprobaciones de la Inspección no eximen al Contratista de su responsabilidad.',
      },
    ],
  });

  blocks.push({ type: 'subHeading', number: '4.3.', title: 'PLANOS DE CONSTRUCCIÓN' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'El Contratista deberá entregar al mandante, una vez terminadas las obras, un juego completo de los planos de construcción, dibujados de acuerdo con las normativas vigentes y a las exigencias del mandante.',
      },
    ],
  });

  // 5. INSTALACIÓN DE FAENAS
  blocks.push({ type: 'sectionHeading', number: '5.', title: 'INSTALACIÓN DE FAENAS' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'El contratista deberá considerar en sus costos todos los gastos de instalaciones de faenas como oficinas, bodegas, etc., de acuerdo con las necesidades y disposiciones vigentes.',
      },
    ],
  });

  blocks.push({ type: 'subHeading', number: '5.1.', title: 'DESPEJE DE TERRENO' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'El contratista deberá limpiar el área de trabajo, eliminando todo material desechable que interfiera con la ejecución de las obras, los que serán llevados a un botadero debidamente autorizado.',
      },
    ],
  });

  blocks.push({ type: 'subHeading', number: '5.2.', title: 'REPLANTEO DE OBRAS' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Una vez entregado el terreno al contratista, este deberá reconocer el trazado, ubicando y verificando puntos de referencia y demás elementos indicados en el proyecto; para ello, el contratista replanteará los ejes y obras especiales según los planos respectivos.',
      },
    ],
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'La inspección técnica de obras, I.T.O., autorizará la iniciación de las obras sólo si ha recibido a conformidad las faenas de replanteo; por lo tanto, será responsabilidad del contratista comunicar a ella y proponer soluciones oportunamente por cualquier interferencia o cambio en los trazados que pueda significar retraso en la iniciación de las obras.',
      },
    ],
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Todo cambio será autorizado expresamente por la I.T.O. y las modificaciones incluidas en los planos de construcción.',
      },
    ],
  });

  // 6. INSPECCIÓN TÉCNICA DE LA OBRA
  blocks.push({ type: 'sectionHeading', number: '6.', title: 'INSPECCIÓN TÉCNICA DE LA OBRA' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'La Inspección de obra controlará los trabajos ejecutados y podrá rechazar las partidas no realizadas según las Especificaciones y los Planos del Proyecto.',
      },
    ],
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'El Contratista deberá proveer las facilidades necesarias para que la Inspección pueda obtener la información que requiera en relación con el desarrollo de los trabajos.',
      },
    ],
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'La Inspección podrá solicitar, adicionalmente a lo establecido en las Especificaciones, todos aquellos ensayos y/o pruebas que, a su juicio, considere necesarios para asegurar un mejor control de las obras y garantizar su correcta ejecución.',
      },
    ],
  });

  // 7. TRAZADO
  blocks.push({ type: 'sectionHeading', number: '7.', title: 'TRAZADO' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'El replanteo de los trabajos de alcantarillado se ceñirá estrictamente a lo establecido en el proyecto y a las presentes especificaciones técnicas. Toda modificación en lo que a replanteo se refiere será autorizada por la I.T.O., quien tendrá la responsabilidad de analizarlo, desde el punto de vista técnico e hidráulico, para su aprobación.',
      },
    ],
  });

  // 8. MOVIMIENTO DE TIERRAS Y RELLENOS
  blocks.push({
    type: 'sectionHeading',
    number: '8.',
    title: 'MOVIMIENTO DE TIERRAS Y RELLENOS',
  });
  blocks.push({ type: 'subHeading', number: '8.1.', title: 'DESCRIPCIÓN' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'En esta sección se especifican las condiciones que deberán cumplir la obtención, procesamiento, transporte, colocación, compactación y control de los materiales que constituirán los rellenos.',
      },
    ],
  });

  blocks.push({ type: 'subHeading', number: '8.2.', title: 'NORMAS Y REGLAMENTOS' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'La selección de los materiales y el control de la ejecución de los rellenos requiere de la aplicación de procedimientos normalizados, los que se efectuarán siguiendo las prescripciones de las siguientes normas:',
      },
    ],
  });

  if (eett.formatoNormas === 'tabla') {
    blocks.push({
      type: 'table',
      headers: ['Norma', 'Título'],
      rows: NORMAS_SUELOS_ROWS,
      colWidths: [22, 78],
      borderless: true,
      compactRows: true,
    });
  } else {
    blocks.push({
      type: 'bullets',
      items: NORMAS_SUELOS_ROWS.map(([n, d]) => `${n} : ${d}`),
    });
  }

  blocks.push({ type: 'subHeading', number: '8.3.', title: 'EJECUCIÓN' });
  blocks.push({
    type: 'paragraph',
    runs: [{ text: 'Los materiales deberán cumplir las condiciones generales siguientes:' }],
  });
  blocks.push({
    type: 'bullets',
    items: [
      'Su granulometría deberá estar dentro de los límites indicados sin concentraciones de partículas entre tamaños sucesivos.',
      'Deberán estar libres de contaminación extraña, en particular de materia orgánica, sales solubles y productos de desechos.',
      'No deberán poseer características de comportamiento singular (arcillas expansivas o limos colapsables).',
    ],
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Tipos de materiales de relleno: Para la ejecución de los rellenos se considerarán los siguientes tipos de materiales.',
      },
    ],
  });
  blocks.push({
    type: 'bullets',
    items: [
      'Permeables, que estarán formados por gravas y/o arenas limpias, con un contenido máximo de material bajo la malla ASTM # 200 no superior a 5%.',
      'Impermeable, que estarán constituidos por suelos con un contenido de material bajo la malla # 200 ASTM superior a 12%.',
      'Intermedios: Con porcentaje de finos comprendidos entre 5 y 12%.',
    ],
  });

  blocks.push({ type: 'subHeading', number: '8.4.', title: 'OBTENCIÓN DE LOS MATERIALES DE RELLENOS' });
  blocks.push({
    type: 'letterList',
    items: [
      {
        letter: 'a)',
        text: 'Los materiales empleados para los rellenos podrán provenir de los materiales extraídos de las excavaciones, siempre que éstos cumplan las condiciones establecidas en las cláusulas precedentes.',
      },
      {
        letter: 'b)',
        text: 'En caso de que provenga de empréstitos, éstos deberán ser ubicados por el Contratista y aprobados por la Inspección Técnica, previo informe de un laboratorio autorizado. La sobrecarga existente deberá eliminarse hasta descubrir los materiales apropiados. Los materiales inadecuados se dejarán en zonas que no interfieran con la explotación del empréstito.',
      },
      {
        letter: 'c)',
        text: 'Los materiales obtenidos deberán ser sometidos a procesamiento cuando no cumplan con las granulometrías especificadas. El procedimiento para seguir será fijado por el Contratista y autorizado por la Inspección Técnica.',
      },
      {
        letter: 'd)',
        text: 'Este procedimiento incluirá la eliminación de tamaños inadecuados, que se efectuará antes de colocar los materiales en el relleno. No se permitirá como sistema, la eliminación del sobre tamaño en el sitio mismo en que serán colocados los materiales, salvo cuando se ocupen materiales provenientes de la misma excavación.',
      },
    ],
  });

  blocks.push({
    type: 'subHeading',
    number: '8.5.',
    title: 'COLOCACIÓN Y COMPACTACIÓN DE LOS RELLENOS',
  });
  blocks.push({
    type: 'letterList',
    items: [
      {
        letter: 'a)',
        text: 'Preparación de la zona de colocación: Previamente al comienzo de la colocación de los materiales de relleno deberá efectuarse la preparación de la superficie en que se apoyarán, la cual incluirá las siguientes operaciones:',
        subBullets: [
          'Limpieza de la superficie, eliminando todos los desechos, materiales extraños y todo suelo que contenga materia orgánica, raíces o material contaminado.',
          'Drenaje del agua que fluya al lugar de colocación de los rellenos.',
          'Compactación superficial de las subrasantes hasta lograr la densidad exigida para los rellenos.',
        ],
      },
      {
        letter: 'b)',
        text: 'Humedad: Deberá acondicionarse la humedad de los materiales dentro del rango que se especifica en la cláusula siguiente, regándolos o dejándolos orear si fuese necesario.',
      },
      {
        letter: 'c)',
        text: 'Condiciones generales de colocación:',
        subBullets: [
          'Previamente a la iniciación de los rellenos, el Contratista deberá indicar la secuencia de colocación, para lo cual definirá los sectores en que divide la obra para este objeto. Esta secuencia deberá ser aprobada por la Inspección Técnica, quien autorizará también el inicio de los rellenos.',
          'Los materiales se depositarán en capas aproximadamente horizontales, que abarquen toda la extensión del sector por cubrir.',
          'El avance deberá ser parejo, de modo que no se produzcan desniveles superiores a 0,50 m entre sectores contiguos.',
          'El espesor de las capas se establecerá para lograr la densidad especificada en su espesor con el equipo de compactación que se utilizará.',
          'En los casos que los rellenos queden interrumpidos para ser continuados posteriormente las capas se colocarán en forma escalonada de modo que cada 0,60 m de altura se deje un espacio horizontal de 0,50 m en sus extremos.',
          'En el caso de utilizarse materiales impermeables, la humedad del material de tamaño inferior a la malla N° 4 ASTM deberá estar comprendida en un rango de ± 2 % de la humedad óptima de la misma fracción, definida por el ensayo Proctor Normal.',
          'Rellenos de zanjas para tuberías (condiciones adicionales): El relleno de las zanjas podrá efectuarse con los suelos provenientes de las excavaciones o de empréstitos aprobados para este objeto.',
          'Su tamaño máximo no será mayor de 5 cm hasta 0,30 m sobre el nivel superior de los tubos y de 15 cm entre esta cota y la superficie del terreno adyacente, siempre que este último espesor sea superior a 0,30 m.',
          'El relleno se hará en una primera etapa previa a la prueba hidráulica en capas de un espesor máximo de 0,15 m hasta 0,30 m por sobre el tubo, dejando descubiertas las zonas correspondientes a las juntas.',
          'El material de relleno se depositará simultáneamente en ambos costados de la tubería compactando cada capa hasta lograr la densidad especificada.',
          'En la segunda etapa, después de realizadas las pruebas y obtenida la autorización de la Inspección Técnica se completará el relleno de las zonas descubiertas.',
          'El relleno sobre la primera etapa, hasta la superficie o nivel de término, se hará en capas máximas de 0,20 m de espesor compactadas hasta obtener las densidades especificadas.',
          'En zonas de congestión de tuberías o en que las condiciones de terreno impiden una adecuada compactación, la I.T.O. podrá ordenar que el relleno se haga con hormigón de 127,5 Kg. CEM/m³.',
        ],
      },
      {
        letter: 'd)',
        text: 'Compactación de los Rellenos: Los rellenos deberán compactarse hasta obtener los siguientes valores:',
        subBullets: [
          'Una densidad relativa de 75 % para rellenos permeables.',
          '95 % de la densidad máxima seca determinada según la Norma NCh 1534-2 Proctor Modificado para los materiales impermeables bajo zonas de calzadas y 90 % de la densidad máxima seca determinada según la Norma NCh 1534-1 (Proctor Normal) en otras zonas. Para estas últimas, se aceptará como equivalente 5 a 6 pasadas de equipo compactador.',
        ],
      },
      {
        letter: 'e)',
        text: 'Equipo de Compactación: La compactación se hará utilizando equipos mecánicos. En los sectores de la obra donde las razones de espacio lo hagan necesario se utilizarán compactadores manuales aprobados por la Inspección Técnica.',
      },
      {
        letter: 'f)',
        text: 'Otros procedimientos de Compactación: El uso de cualquier otro procedimiento deberá ser autorizado por la Inspección Técnica quien podrá exigir al Contratista la ejecución de ensayos en sitio previamente a su aprobación. Especial cuidado se tendrá en la compactación de las zonas contiguas a fundaciones, obras adyacentes y taludes de excavaciones, con objeto de producir una buena unión.',
      },
      {
        letter: 'g)',
        text: 'Controles de Calidad: El Contratista deberá considerar la ejecución de su propio control de calidad de los rellenos. Independiente de los controles propios efectuados por el Contratista, éste deberá considerar la ejecución de los siguientes controles mínimos, en las oportunidades y sectores que determine la Inspección Técnica:',
        subBullets: [
          'Determinación de granulometría y de la relación humedad / densidad con la frecuencia indicada a continuación:',
        ],
        tableAfter: {
          headers: ['VOLUMEN (m³)', 'FRECUENCIA DE LOS ENSAYOS'],
          rows: [
            ['0 a 1000', '1 cada 200 m³'],
            ['1001 a 5000', '1 cada 500 m³'],
            ['5001 a 10000', '1 cada 1000 m³'],
            ['Sobre 10000', '1 cada 2000 m³'],
          ],
          colWidths: [45, 55],
          captionAfter: 'O cada vez que se cambie de empréstito de extracción de materiales.',
        },
      },
      {
        letter: 'h)',
        text: 'Determinación de la densidad en sitio para cada capa de relleno efectuada.',
      },
      {
        letter: 'i)',
        text: 'Modificaciones al Control de Calidad: La Inspección Técnica podrá variar las cantidades estipuladas, ajustándolas a las características de la Obra. El laboratorio especializado deberá aprobarse por la Inspección Técnica antes de iniciar los rellenos y estas determinaciones.',
      },
      {
        letter: 'j)',
        text: 'Rellenos Objetados: El Contratista deberá detener la colocación de los rellenos si alguno de los controles antes indicados no cumple los valores estipulados. En particular, una capa colocada no podrá ser recubierta antes de que la Inspección Técnica dé por aceptado el valor de la densidad en sitio controlado para la capa inmediatamente inferior. La ejecución de estos controles deberá ser considerada dentro del programa de construcción de la obra y no será objeto de variaciones de costo ni plazo si ellos conducen al rechazo de los materiales o de los rellenos efectuados.',
      },
    ],
  });

  // 9. SUMINISTRO, INSTALACIÓN Y PRUEBAS DE TUBERÍAS (subnumeración dinámica 9.1, 9.2, ...)
  blocks.push({
    type: 'sectionHeading',
    number: '9.',
    title: 'SUMINISTRO, INSTALACIÓN Y PRUEBAS DE TUBERÍAS',
  });

  let sub9 = 1;
  const next9 = () => `9.${sub9++}.`;

  // 9.1 SUMINISTRO
  blocks.push({ type: 'subHeading', number: next9(), title: 'SUMINISTRO' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: `Los tubos serán de acuerdo con el catálogo, tipo ${
          eett.marcaTuberia.trim() || 'VINILIT sanitario'
        }, de ${eett.longitudTuboM || 6} m de longitud, con ${
          eett.tipoUnionTuberia.trim() || 'uniones cementales'
        }, según las indicaciones de los planos o del catálogo del fabricante. Las piezas especiales de ${
          project.materialRed || 'PVC'
        } deberán corresponder a las indicadas, y su colocación y unión deben regirse de acuerdo con las especificaciones del fabricante, o en su defecto, de los planos.`,
      },
    ],
  });

  // 9.2 PRUEBAS EN FÁBRICA
  blocks.push({ type: 'subHeading', number: next9(), title: 'PRUEBAS EN FÁBRICA' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: `El Contratista presentará a la I.T.O. certificado de garantía de calidad otorgado por el fabricante de productos de ${
          project.materialRed || 'PVC'
        }. La I.T.O. podrá rechazar materiales que, a su juicio, no cumplan con las especificaciones mínimas exigidas. El rechazo total o parcial de materiales será de costo del Contratista.`,
      },
    ],
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Los ensayos por realizar por el fabricante son de hermeticidad y resistencia a la presión hidrostática.',
      },
    ],
  });

  // 9.3 TRANSPORTE INTERNO E INSTALACIÓN
  blocks.push({
    type: 'subHeading',
    number: next9(),
    title: `TRANSPORTE INTERNO E INSTALACIÓN DE TUBERÍAS DE ${
      (project.materialRed || 'PVC').toUpperCase()
    }`,
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Como recomendación general la tubería deberá manipularse con las precauciones debidas para que no sufra daños o golpes. Está prohibido rodar los tubos en terrenos rocosos o con piedras, y es conveniente depositarlos lo más próximos a la zanja para evitar nuevos traslados. Hasta que sean requeridas para su colocación, las uniones deben ser almacenadas en cajas en lugares limpios y secos para protegerlas del frío excesivo.',
      },
    ],
  });

  // 9.X CÁMARAS DE INSPECCIÓN (si están activas)
  if (project.incluirCamarasInspeccion) {
    if (eett.solucionCamarasInspeccion === 'prefab_hormigon') {
      blocks.push({
        type: 'subHeading',
        number: next9(),
        title: 'CÁMARAS DE INSPECCIÓN PREFABRICADAS DE HORMIGÓN',
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'Las cámaras serán PREFABRICADAS DE HORMIGÓN SEGÚN DETALLE, absolutamente impermeables a los líquidos y gases y se construirán en las siguientes dimensiones, o según detalle en caso de cámara DESGRASADORA Y/O CORTADORA DE JABÓN:',
          },
        ],
      });
      blocks.push({
        type: 'table',
        headers: ['Profundidad (m)', 'Largo (m)', 'Ancho (m)', 'Diámetro (m)'],
        rows: [
          ['Hasta 1.00', '0.60', '0.60', '0.60'],
          ['1.00 - 2.00', '1.00', '0.70', '0.80'],
          ['Mayor de 2.00', '1.20', '0.75', '1.00'],
        ],
        colWidths: [28, 24, 24, 24],
        compactWidth: true,
        centerAll: true,
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'La tapa en todos los casos será de diámetro = 0,60 m, deberá ofrecer un cierre hermético y podrá ser de fundición de hierro, hormigón armado, mortero vibrado u otros materiales que cumplan con las exigencias de los estándares técnicos vigentes.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'La cámara deberá tener como base un emplantillado de hormigón de 170 Kg/CEM/m³ (H-5), con un espesor mínimo de 7 cm.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'La banqueta tendrá como mínimo una inclinación hacia la canaleta principal de un 60% (30°). La base será confeccionada en hormigón H-10 y con espesor mínimo de 15 cm.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'La canaleta principal tendrá una pendiente de 3% entre la tubería de entrada y salida. La canaleta tendrá una profundidad igual al diámetro de la tubería principal y las secundarias deben llegar a ella con un desarrollo curvo que permite un normal escurrimiento de las aguas, con caída mínima de 5 cm y máxima de 30 cm.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'En los casos que corresponda, se instalarán todos los codos y piezas especiales de PVC sanitario que estén indicados según el plano de detalle respectivo.',
          },
        ],
      });
    } else if (eett.solucionCamarasInspeccion === 'prefab_pead') {
      blocks.push({
        type: 'subHeading',
        number: next9(),
        title: 'CÁMARAS DE INSPECCIÓN PREFABRICADAS',
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'Las cámaras serán PREFABRICADAS SEGÚN DETALLE, absolutamente impermeables a los líquidos y gases y contarán con las siguientes dimensiones mínimas:',
          },
        ],
      });
      blocks.push({
        type: 'table',
        headers: ['Profundidad (m)', 'Largo (m)', 'Ancho (m)'],
        rows: [
          ['Hasta 1.00', '0.60', '0.60'],
          ['1.00 - 2.00', '1.00', '0.70'],
          ['Mayor de 2.00', '1.20', '0.75'],
        ],
        colWidths: [40, 30, 30],
        compactWidth: true,
        centerAll: true,
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'Serán prefabricadas y se instalarán bajo las mismas condiciones de excavación, cama de arena y relleno de la fosa séptica prefabricada. La tapa deberá quedar a nivel del terreno natural con cierre hermético.',
          },
        ],
      });
    } else {
      // in_situ
      blocks.push({
        type: 'subHeading',
        number: next9(),
        title: 'CÁMARAS DE INSPECCIÓN IN SITU',
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'Las cámaras de inspección serán construidas in situ según NCh2702.Of2002 y planos de detalle, absolutamente impermeables a líquidos y gases, con las siguientes dimensiones interiores mínimas:',
          },
        ],
      });
      blocks.push({
        type: 'table',
        headers: ['Profundidad (m)', 'Largo (m)', 'Ancho (m)', 'Diámetro (m)'],
        rows: [
          ['Hasta 1.00', '0.60', '0.60', '0.60'],
          ['1.00 - 2.00', '1.00', '0.70', '0.80'],
          ['Mayor de 2.00', '1.20', '0.75', '1.00'],
        ],
        colWidths: [28, 24, 24, 24],
        compactWidth: true,
        centerAll: true,
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'En cada cámara su tapa será de 0,60 x 0,60 m (o Ø 0,60 m) con cierre hermético. La cámara deberá tener como base un emplantillado de hormigón de 170 Kg/cem/m³ (H-5) de 7 cm mínimo y base de hormigón H-10 de 15 cm mínimo, con banqueta de 60% (30°) hacia la canaleta principal (pendiente 3%). Los muros podrán ser de albañilería de ladrillo u hormigón con espesor mínimo de 0,15 m hasta 1,20 m de profundidad y de 0,20 m hasta 3,00 m; las cámaras de más de 1,00 m llevarán escalines de fierro galvanizado cada 0,30 m, dos barras de Fe Ø 6 mm cada 4 hiladas de albañilería y cama base armada con enfierradura Ø 6 mm a 20 cm en ambos sentidos. Las paredes y fondo deberán ser estucados con mortero de 340 kg/cem/m³ de 1,0 cm mínimo y alisados con cemento puro.',
          },
        ],
      });
    }
  }

  // 9.X CÁMARA DESGRASADORA Y/O CORTADORA DE JABÓN
  const hasDg = project.incluirDesgrasadoras && project.desgrasadoras.length > 0;
  const hasCj = isPart && project.incluirCortadoraJabon;
  if (hasDg || hasCj) {
    const labelBase =
      hasDg && hasCj
        ? 'CÁMARA DESGRASADORA / CÁMARA CORTADORA DE JABÓN'
        : hasDg
        ? project.desgrasadoras.length > 1
          ? 'CÁMARAS DESGRASADORAS'
          : 'CÁMARA DESGRASADORA'
        : 'CÁMARA CORTADORA DE JABÓN';

    if (eett.solucionDesgrasadoras === 'in_situ') {
      blocks.push({
        type: 'subHeading',
        number: next9(),
        title: `${labelBase} IN SITU`,
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: `Las ${
              hasDg && hasCj
                ? 'cámaras desgrasadoras y cortadora de jabón'
                : hasDg
                ? 'cámaras desgrasadoras'
                : 'cámaras cortadoras de jabón'
            } deberán ser impermeables a líquidos y gases, construidas según las dimensiones interiores especificadas en los planos y memoria de cálculo.`,
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'En cada cámara su tapa será de 0,60 x 0,60 m. La cámara deberá tener como base un emplantillado de hormigón de 170 Kg/cem/m³ (H-5), con un espesor mínimo de 7 cm. La banqueta tendrá como mínimo una inclinación hacia la canaleta principal de un 60% (30°). La base será confeccionada en hormigón H-10 y con espesor mínimo de 15 cm. Los muros podrán ser de albañilería de ladrillo u hormigón y tendrán un espesor mínimo de 0,15 m hasta 1,20 m de profundidad y de 0,20 m hasta 3,00 m; además las cámaras que posean más de 1,00 m de profundidad llevarán escalines de fierro galvanizado cada 0,30 m, dos barras de Fe Ø 6 mm cada 4 hiladas de albañilería y cama base armada con enfierradura de Ø 6 mm a 20 cm en ambos sentidos. Las paredes y el fondo deberán ser estucados con mortero de 340 kg/cem/m³ y alisados con cemento puro con un espesor mínimo de 1,00 cm. La tapa deberá ofrecer un cierre hermético y podrá ser de fundición de hierro, hormigón armado, mortero vibrado u otros materiales conforme a los estándares técnicos vigentes. Se instalarán los codos y piezas especiales de PVC sanitario indicados según detalle.',
          },
        ],
      });
    } else if (eett.solucionDesgrasadoras === 'prefab_tipo_fosa') {
      blocks.push({
        type: 'subHeading',
        number: next9(),
        title: `${labelBase} PREFABRICADA`,
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: `${
              hasDg && hasCj
                ? 'Tanto la CÁMARA DESGRASADORA como la CÁMARA CORTADORA DE JABÓN'
                : hasDg
                ? 'La(s) CÁMARA(S) DESGRASADORA(S)'
                : 'La CÁMARA CORTADORA DE JABÓN'
            } serán absolutamente impermeables a los líquidos y gases, serán prefabricadas y se instalarán bajo las mismas condiciones de excavación, cama de arena, llenado con agua y relleno compactado de la fosa séptica prefabricada. Se instalarán todos los codos y piezas especiales de PVC sanitario según plano de detalle.`,
          },
        ],
      });
    } else {
      // prefab_infraplast
      blocks.push({
        type: 'subHeading',
        number: next9(),
        title: `${labelBase} PREFABRICADA`,
      });
      const detail =
        eett.detalleDesgrasadorasPrefab.trim() || buildAutoInfraplastDetail(project);
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: `Las ${
              hasDg && hasCj
                ? 'cámaras desgrasadoras y cortadora de jabón'
                : hasDg
                ? 'cámaras desgrasadoras'
                : 'cámaras cortadoras de jabón'
            } se instalarán según lo indicado en planos de detalle; para ello se utilizará ${detail}. Se instalarán todos los codos y piezas especiales de PVC sanitario que estén indicados según el detalle respectivo.`,
          },
        ],
      });
    }
  }

  // 9.X FILTRO AGUAS GRISES (opcional)
  if (isPart && eett.incluirAguasGrises) {
    blocks.push({ type: 'subHeading', number: next9(), title: 'FILTRO AGUAS GRISES' });
    const filtroNombre =
      eett.modeloFiltroAguasGrises === 'aqua2use_ug_gwdd'
        ? 'AQUA 2 USE MODELO UG GWDD'
        : eett.modeloFiltroAguasGrises === 'personalizado' &&
          eett.nombreFiltroAguasGrisesCustom.trim()
        ? eett.nombreFiltroAguasGrisesCustom.trim().toUpperCase()
        : 'PREFABRICADO DE AGUAS GRISES CON MALLAS FILTRANTES';
    blocks.push({
      type: 'paragraph',
      runs: [
        { text: 'Se instalará según lo indicado en planos de detalle; para ello se utilizará un filtro ' },
        { text: filtroNombre, bold: true },
        {
          text: '. Se instalarán todos los codos y piezas especiales de PVC sanitario que estén indicados según el detalle respectivo.',
        },
      ],
    });
  }

  // 9.X CÁMARA CLORADORA Y DECLORADORA (si está activa)
  if (isPart && eett.incluirCloradoraDecloradora) {
    blocks.push({
      type: 'subHeading',
      number: next9(),
      title: eett.incluirDecloracion
        ? 'CÁMARA CLORADORA Y DECLORADORA'
        : 'CÁMARA CLORADORA (DESINFECCIÓN)',
    });
    blocks.push({
      type: 'paragraph',
      runs: [
        {
          text: 'Se instalarán según lo indicado en planos de detalle. Las dimensiones de las excavaciones deberán ser 30 cm mayores a las dimensiones de las cámaras. Las cámaras se deben colocar sobre una superficie de arena de espesor mínimo de 20 cm e instalar la cámara bien nivelada en el fondo de la excavación. Luego agregar la arena a los costados. Llenar la excavación con capas sucesivas de 30 cm de altura, adecuadamente compactadas.',
        },
      ],
    });
    blocks.push({
      type: 'paragraph',
      runs: [
        {
          text: `Para cloración se utilizarán tabletas con ingrediente activo de hipoclorito de calcio/cloro al 65%, utilizando ${
            eett.cloracionTabletasMes || 5
          } tabletas al mes.`,
        },
      ],
    });
    if (eett.incluirDecloracion) {
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: `En decloración se utilizan tabletas con ingrediente activo Sulfito de Sodio al 35%, utilizando ${
              eett.decloracionTabletasMes || 3
            } tabletas al mes.`,
          },
        ],
      });
    }
  }

  // 9.X ESTANQUE AGUAS PARA RIEGO (opcional junto a aguas grises)
  if (isPart && eett.incluirAguasGrises && eett.incluirEstanqueRiego) {
    const capTxt =
      eett.capacidadEstanqueRiegoLitros > 0
        ? ` (${fmtInt(eett.capacidadEstanqueRiegoLitros)} LT)`
        : '';
    blocks.push({
      type: 'subHeading',
      number: next9(),
      title: `ESTANQUE AGUAS PARA RIEGO${capTxt}`,
    });
    blocks.push({
      type: 'paragraph',
      runs: [
        {
          text: 'El estanque se instalará conforme a los planos de detalle. Las dimensiones de las excavaciones serán 30 cm mayores que las dimensiones de los estanques. Se colocarán sobre una superficie de arena con un espesor mínimo de 20 cm y se nivelarán adecuadamente en el fondo de la excavación. Seguidamente, se añadirá arena en los costados. La excavación se llenará con capas sucesivas de 30 cm de altura, compactadas adecuadamente.',
        },
      ],
    });
  }

  // 9.X TRATAMIENTO PRIMARIO (Fosa Séptica o Planta de Tratamiento)
  if (isPart && project.tipoTratamiento !== 'ninguno') {
    const eff = resolveEffectiveTratamientoSolucion(project);
    const modelo = (project.modeloTratamiento || '').trim().toUpperCase();
    const volLitrosTxt = `${fmtInt(project.volumenUtilDisponibleLitros)} LT ÚTILES`;

    if (eff === 'planta_aquablock') {
      const marca = (eett.plantaMarca || 'INFRAPLAST').trim().toUpperCase();
      blocks.push({
        type: 'subHeading',
        number: next9(),
        title: `PLANTA DE TRATAMIENTO PREFABRICADA ${modelo || 'AQUABLOCK'}, ${volLitrosTxt}`,
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: `Se instalará la Planta de Tratamiento prefabricada de tipo compacta, MARCA ${marca} MODELO ${
              modelo || 'AQUABLOCK 10'
            }, definida en los planos y memorias de proyecto, que se compone de un módulo de tratamiento en tres etapas, un motor soplador y un tablero eléctrico.`,
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'El sistema de Tratamiento es un proceso biológico de digestión aeróbica con un principio de aireación extendida, con lodos activados.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'Se realizarán las conexiones desde el aireador, registros, entradas y salida de aguas residuales según lo indica el plano de detalle. Las dimensiones de las excavaciones deberán tener un mínimo de 30 cm superior a las dimensiones de la planta. La planta se debe colocar sobre una losa de hormigón para nivelación y soporte del estanque. En el fondo de la excavación, cubrir con una capa de 10 cm de arena para facilitar el asentamiento de la planta.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'Llenar la planta con agua hasta el nivel superior, rellenando todos los compartimientos de manera simultánea para equilibrar las presiones diferenciales sobre las divisiones. Llenar los costados con arena y compactar en forma hidráulica por capas de 30 cm, hasta cubrir la generatriz del estanque por sobre 10 cm. Estas operaciones se hacen en forma simultánea al relleno con agua. Instalar y/o fabricar una cámara de protección y de acceso a las válvulas en caso de que el nivel de relleno sea superior al nivel de estas.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'La tapa de la cámara quedará siempre visible y accesible. Conectar la entrada de la planta con la última cámara y, en su defecto, con la estación elevadora de aguas. Terminar el relleno de la excavación con una capa de tierra para uniformizar la superficie de la excavación con la del terreno natural. La parte superior de la planta tiene accesos de inspección que deben quedar a nivel del terreno natural. El espesor de relleno sobre la planta, por construcción, no debe ser superior a 30 cm; en caso contrario, ver las indicaciones de instalación en profundidad.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        uppercaseEmphasis: true,
        runs: [
          {
            text: 'EN LOS CASOS QUE EL TERRAPLÉN SOBRE LA PLANTA SEA SUPERIOR A 30 CM, SE CONSTRUIRÁ UNA LOSA DE HORMIGÓN Y MALLA ACMA PARA QUE LA REPARTICIÓN DE LAS CARGAS SEA UNIFORME. LA LOSA DEBE CONTAR CON UNA DISTANCIA MÍNIMA DE 10 CM DESDE LA PARTE SUPERIOR DEL ESTANQUE SIN TENER CONTACTO DIRECTO CON ÉSTE. LAS DIMENSIONES DE LA LOSA DEBEN CONSIDERAR 50 CM MÁS POR CADA LADO DE LA EXCAVACIÓN APOYÁNDOSE SOBRE EL TERRENO NATURAL. LOSA DE ESPESOR MÍNIMO DE 8 CM.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'Los elevadores de registro necesarios para conservar el acceso a la planta serán independientes de la losa al intercalar un material que lo aísla del polietileno.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: `El soplador y controlador se instalarán sobre un radier de hormigón de ${
              eett.plantaRadierTexto.trim() || '0,66 m x 0,51 m y espesor 7 cm'
            }, construido en los lugares indicados en planos de planta. El soplador se conectará al módulo de tratamiento aeróbico mediante PVC presión de ${
              eett.plantaLineaAireDiamMm || 40
            } mm, siguiendo las indicaciones de los planos de detalles; el largo máximo de la línea de aire es de ${
              eett.plantaLineaAireMaxM || 5
            } metros y con ${eett.plantaLineaAireMaxCodos || 4} codos como máximo.`,
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: `Se debe proveer de la acometida de energía eléctrica hasta los sopladores y tableros de control, incluyendo el suministro y colocación de un tablero general con llaves de corte, para protección exclusiva de los equipos de tratamiento. Requerimientos de ${
              eett.plantaRequerimientoElectrico.trim() || '50 Hz, 220 V, 1,0 A y 0,25 kW/hr'
            }. La canalización será subterránea y según proyecto eléctrico.`,
          },
        ],
      });
    } else if (eff === 'fosa_in_situ') {
      blocks.push({
        type: 'subHeading',
        number: next9(),
        title: `FOSA SÉPTICA IN SITU (${modelo || 'HORMIGÓN ARMADO'}) — ${volLitrosTxt}`,
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: `Se construirá in situ la fosa séptica impermeable definida en los planos y memoria de cálculo con un volumen útil de ${fmtInt(
              project.volumenUtilDisponibleLitros
            )} litros. La base se ejecutará sobre emplantillado de hormigón H-5 de 7 cm y radier armado de hormigón H-20 de 15 cm mínimo con impermeabilizante integral.`,
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'Los muros serán de hormigón armado o albañilería reforzada de espesor mínimo 0,20 m, estucados interiormente con mortero 340 kg/cem/m³ con aditivo impermeabilizante (tipo Sika-1 o similar) de espesor mínimo 1,5 cm y alisados con cemento puro. Se instalarán tees sanitarias de entrada y salida, tabique divisor interior si corresponde según plano de detalle y losa superior de hormigón armado con tapas de registro herméticas de 0,60 x 0,60 m a nivel del terreno natural.',
          },
        ],
      });
    } else {
      // fosa_rotoplastic (PEAD prefabricada)
      const tituloModelo = modelo
        ? modelo.includes('FOSA')
          ? modelo
          : `FOSA SÉPTICA PREFABRICADA ${modelo}`
        : 'FOSA SÉPTICA PREFABRICADA';
      blocks.push({
        type: 'subHeading',
        number: next9(),
        title: `${tituloModelo} — ${volLitrosTxt}`,
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'Se instalará la fosa séptica definida en los planos y memorias de proyecto siguiendo estas indicaciones.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'Las dimensiones de las excavaciones deberán ser 20 cm más grandes que las dimensiones de la fosa. La fosa se debe colocar sobre una superficie de arena o gravilla fina de espesor mínimo de 20 cm e instalar la fosa bien nivelada en el fondo de la excavación. Llenar la fosa séptica completamente con agua antes de agregar la arena a los costados y encima. Llenar la excavación con capas sucesivas de 30 cm de altura, adecuadamente compactadas.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'Terminar con una capa de tierra para uniformizar la superficie de la excavación con la del terreno natural. La parte superior de las fosas tiene accesos de inspección que deben quedar a nivel del terreno natural.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        uppercaseEmphasis: true,
        runs: [
          {
            text: 'EN CASO DE QUE EL NIVEL DE TERRAPLÉN SOBRE LA FOSA FUESE SUPERIOR A 50 CM SE DEBE HACER UNA LOSA CON HORMIGÓN Y MALLA ACMA PARA QUE LA REPARTICIÓN DE LAS CARGAS SEA UNIFORME. LA LOSA SE DEBE CONSTRUIR DISTANCIADA A LO MENOS DE 10 CM DE LA PARTE SUPERIOR DE LA FOSA YA QUE NO SE DEBE TENER CONTACTO DIRECTO CON ÉSTA. LAS DIMENSIONES DE LA LOSA DEBEN CONSIDERAR A LO MENOS UNOS 50 CM MÁS POR CADA LADO DE LA EXCAVACIÓN PARA QUE LA LOSA SE APOYE SOBRE EL TERRENO NATURAL. EL ESPESOR DE LA LOSA DEBE SER POR LO MENOS DE 8 CM.',
          },
        ],
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: 'La tapa de inspección quedará siempre visible y accesible. Conectar la entrada de la fosa con la última cámara de inspección y, en su defecto, con la estación elevadora de aguas. Los elevadores de registro necesarios para conservar el acceso a la fosa serán independientes de la losa al intercalar un material que lo aísla del polietileno.',
          },
        ],
      });
    }
  }

  // 9.X DISPOSICIÓN FINAL (Drenes / Pozo / Unión Domiciliaria)
  if (isPart) {
    if (project.tipoInfiltracion === 'dren' || project.tipoInfiltracion === 'ambos') {
      const n = Math.max(1, Math.round(project.numeroDrenes));
      blocks.push({
        type: 'subHeading',
        number: next9(),
        title: n > 1 ? 'DRENES ABSORBENTES' : 'DREN ABSORBENTE',
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: `Se proyectaron como sistema de disposición final ${
              n === 1
                ? `un dren absorbente de ${fmtNum(project.largoCadaDren, 1)} m de longitud`
                : `${n} drenes absorbentes de ${fmtNum(project.largoCadaDren, 1)} m de longitud cada uno`
            } y ${fmtNum(
              project.profundidadUtilDren,
              2
            )} m de profundidad útil. Su materialización se realizará respetando lo indicado en los puntos “MOVIMIENTO DE TIERRAS Y RELLENOS”, además de los planos de detalle del proyecto (cama y relleno de ripio/grava limpia, tubería drenante perforada, lámina geotextil y relleno superior).${
              eett.textoDrenExtra.trim() ? ` ${eett.textoDrenExtra.trim()}` : ''
            }`,
          },
        ],
      });
    }

    if (project.tipoInfiltracion === 'pozo' || project.tipoInfiltracion === 'ambos') {
      blocks.push({
        type: 'subHeading',
        number: next9(),
        title: 'POZO ABSORBENTE',
      });
      blocks.push({
        type: 'paragraph',
        runs: [
          {
            text: `Se proyectó como sistema de disposición final un pozo absorbente de diámetro útil ${fmtNum(
              project.diametroUtilPozo,
              2
            )} m y profundidad útil ${fmtNum(
              project.profundidadProyectadaPozo,
              2
            )} m. Su ejecución se ceñirá a los planos de detalle del proyecto, contemplando excavación controlada, revestimiento permeable en albañilería con juntas abiertas o anillos prefabricados perforados, capa filtrante de ripio/bolones y losa tapa superior de hormigón armado con registro de inspección y ventilación.`,
          },
        ],
      });
    }
  } else {
    blocks.push({
      type: 'subHeading',
      number: next9(),
      title: 'UNIÓN DOMICILIARIA A RED PÚBLICA',
    });
    blocks.push({
      type: 'paragraph',
      runs: [
        {
          text: `La descarga final de las aguas servidas se ejecutará mediante unión domiciliaria de PVC sanitario diámetro ${
            project.diametroUnionDomiciliaria || 110
          } mm empalmada al colector público${
            project.empresaSanitaria.trim()
              ? ` administrado por ${project.empresaSanitaria.trim()}`
              : ''
          }, cumpliendo íntegramente las exigencias técnicas, pendientes, pruebas de hermeticidad y recepción final de la empresa sanitaria correspondiente.`,
        },
      ],
    });
  }

  // 9.X VENTILACIONES PVC
  if (eett.incluirVentilaciones) {
    blocks.push({
      type: 'subHeading',
      number: next9(),
      title: `VENTILACIONES ${(project.materialRed || 'PVC').toUpperCase()}`,
    });
    blocks.push({
      type: 'paragraph',
      runs: [
        {
          text: `Se instalarán conforme a las posiciones especificadas en los planos. Se utilizarán piezas de ${
            project.materialRed || 'PVC'
          }, terminando en su extremo superior con un doble codo para evitar la entrada de aguas lluvias y se incluirá una malla mosquitera para impedir el ingreso de insectos. Deberán superar ${fmtNum(
            eett.alturaVentilacionTechumbreM || 0.6,
            2
          )} m sobre la techumbre y ascender por el interior de los muros en el caso de ventilaciones de red interior. En la red exterior, además de lo mencionado anteriormente, las ventilaciones se instalarán sobre una fundación de hormigón según el detalle en plano.`,
        },
      ],
    });
  }

  // 10. PRUEBAS
  blocks.push({ type: 'sectionHeading', number: '10.', title: 'PRUEBAS' });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'El sistema de tuberías de alcantarillado deberá ser sometido a un conjunto de pruebas y verificaciones que se indican a continuación, tales que aseguren su total impermeabilidad, buena ejecución y funcionamiento satisfactorio:',
      },
    ],
  });
  const pruebasItems = [
    { letter: 'a)', text: 'Prueba hidráulica' },
    { letter: 'b)', text: 'Segunda prueba hidráulica' },
  ];
  if (eett.incluirPruebaBolaLuz) {
    pruebasItems.push({ letter: 'c)', text: 'Prueba de bola y prueba de luz' });
    pruebasItems.push({ letter: 'd)', text: 'Prueba de humo (verificación de hermeticidad a gases)' });
  }
  blocks.push({ type: 'letterList', items: pruebasItems });
  blocks.push({
    type: 'paragraph',
    runs: [{ text: 'Todas conforme a lo establecido en el punto 6.2.6 del RIDAA.' }],
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Las pruebas se entregarán a la I.T.O. y se recibirán en conformidad cuando obtengan resultados satisfactorios.',
      },
    ],
  });
  blocks.push({
    type: 'paragraph',
    runs: [
      {
        text: 'Las fallas que delaten las pruebas deberán ser subsanadas por el contratista con cargo a éste y bajo instrucciones de la inspección técnica.',
      },
    ],
  });

  // Notas adicionales específicas EETT si existen
  if (eett.notasAdicionalesEett.trim()) {
    blocks.push({ type: 'sectionHeading', number: '11.', title: 'OBSERVACIONES Y NOTAS ADICIONALES' });
    const lines = eett.notasAdicionalesEett
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 1) {
      blocks.push({ type: 'paragraph', runs: [{ text: lines[0] }] });
    } else {
      blocks.push({ type: 'bullets', items: lines });
    }
  }

  return {
    docTitle,
    headerTitle,
    coverLines,
    blocks,
  };
}
