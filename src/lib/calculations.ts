import { ARTEFACTO_BY_ID, lookupAbsorcion } from './normativa';
import type {
  CamaraCortadoraJabon,
  CamaraDesgrasadora,
  ClaseArtefacto,
  ProjectData,
} from './types';

export interface Tabla1Row {
  id: string;
  nombre: string;
  sigla: string;
  clase: ClaseArtefacto;
  ueh: number;
  dmd: number;
}

export interface Tabla2Row {
  id: string;
  nombre: string;
  siglaTabla2: string;
  clase: ClaseArtefacto;
  uehUnitario: number;
  cantidad: number;
  totalUeh: number;
  dmd: number;
}

export interface CamaraCalcResult {
  caudalQ: number; // lt/min
  cmr: number; // kg
  r: number; // kg/día
  frecuenciaDias: number; // CMR / R
  volumenRequeridoM3: number; // m3
  volumenProyectadoM3: number; // m3
  profMinimaM: number; // alturaAguas * 1.2
  profProyectadaM: number;
  cumpleVolumen: boolean;
  cumpleProfundidad: boolean;
  cumpleTodo: boolean;
}

export interface SectionNumbers {
  generalidades: number;
  puntoConexion: number;
  requerimientos: number;
  basesCalculo: number;
  camarasInspeccion: number | null;
  desgrasadoras: number | null;
  cortadoraJabon: number | null;
  tratamiento: number | null;
  camaraContacto: number | null;
  pruebaInfiltracion: number | null;
  infiltracionFinal: number | null;
  conclusiones: number;
  notas: number;
}

export interface ProjectCalculations {
  tabla1: Tabla1Row[];
  tabla2: Tabla2Row[];
  totalArtefactos: number;
  totalUEH: number;
  clasesUsadas: ClaseArtefacto[];
  desgrasadorasCalc: Record<string, CamaraCalcResult>;
  cortadoraJabonCalc: CamaraCalcResult;
  tratamiento: {
    consumoTotalLitros: number;
    volumenLodosLitros: number;
    volumenUtilNecesarioLitros: number;
    volumenUtilNecesarioM3: number;
    volumenUtilDisponibleLitros: number;
    volumenUtilDisponibleM3: number;
    cumple: boolean;
  };
  camaraContacto: {
    volumenDiaLitros: number;
    volumenMinLitros: number;
    retencionMin: number;
    volumenMinimoLitros: number;
    volumenProyectadoLitros: number;
    cumple: boolean;
  };
  infiltracion: {
    promedioMinutos: number;
    tasaDren: number;
    tasaPozo: number;
    drenFueraRango: boolean;
  };
  dren: {
    volumenAguasServidas: number;
    tasaInfiltracion: number;
    supNecesariaExacta: number;
    supNecesariaRedondeada: number;
    supPorDren: number;
    supProyectada: number;
    cumple: boolean;
  };
  pozo: {
    volumenAguasServidas: number;
    tasaInfiltracion: number;
    supNecesariaExacta: number;
    supNecesariaRedondeada: number;
    profundidadUtilMin: number;
    supProyectada: number;
    cumple: boolean;
  };
  sections: SectionNumbers;
}

export function fmtNum(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString('es-CL', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtInt(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('es-CL');
}

function calcTruncatedConeVolume(h: number, dInf: number, dSup: number): number {
  if (h <= 0 || dInf <= 0 || dSup <= 0) return 0;
  return ((Math.PI * h) / 12) * (dSup * dSup + dSup * dInf + dInf * dInf);
}

export function calculateCamaraEsval(cam: CamaraDesgrasadora | CamaraCortadoraJabon): CamaraCalcResult {
  const caudalQ = cam.artefactos.reduce(
    (sum, a) => sum + Math.max(0, a.cantidad) * Math.max(0, a.gastoUnitario),
    0
  );
  const cmr = caudalQ * Math.max(0, cam.crm);
  // R = 0.00006 * C (mg/L) * Q (L/min) * J (hr) -> kg/día (60 min/hr / 10^6 mg/kg = 0.00006)
  const r = 0.00006 * Math.max(0, cam.concentracionGrasas) * caudalQ * Math.max(0, cam.duracionJornada);
  const frecuenciaDias = r > 0 ? cmr / r : 0;
  const volumenRequeridoM3 = (caudalQ * Math.max(0, cam.minutosRetencion)) / 1000;

  const isRectangular =
    'ancho' in cam &&
    (cam.modoVolumen === 'rectangular' || (typeof cam.ancho === 'number' && cam.ancho > 0));

  let volumenProyectadoM3: number;
  let profMinimaM: number;
  let profProyectadaM: number;
  let cumpleProfundidad: boolean;

  if (isRectangular && 'ancho' in cam) {
    const ancho = Math.max(0, cam.ancho || 0.6);
    const largo = Math.max(0, cam.largo || 1.2);
    const profLiq = Math.max(0, cam.profLiquido || 0.7);
    volumenProyectadoM3 = ancho * largo * profLiq;
    profMinimaM = profLiq * 1.2;
    profProyectadaM = profMinimaM;
    cumpleProfundidad = profLiq > 0;
  } else {
    volumenProyectadoM3 =
      cam.modoVolumen === 'directo'
        ? Math.max(0, cam.volumenDirecto)
        : calcTruncatedConeVolume(cam.alturaAguas, cam.diametroInferior, cam.diametroSuperior);
    profMinimaM = cam.alturaAguas * 1.2;
    profProyectadaM = Math.max(0, cam.profundidadProyectada);
    cumpleProfundidad = cam.alturaAguas > 0 ? profProyectadaM + 1e-3 >= profMinimaM : true;
  }

  const cumpleVolumen = caudalQ > 0 ? volumenProyectadoM3 + 1e-6 >= volumenRequeridoM3 : true;

  return {
    caudalQ,
    cmr,
    r,
    frecuenciaDias,
    volumenRequeridoM3,
    volumenProyectadoM3,
    profMinimaM,
    profProyectadaM,
    cumpleVolumen,
    cumpleProfundidad,
    cumpleTodo: cumpleVolumen && cumpleProfundidad,
  };
}

export function computeSectionNumbers(project: ProjectData): SectionNumbers {
  let n = 1;
  const generalidades = n++;
  const puntoConexion = n++;
  const requerimientos = n++;
  const basesCalculo = n++;

  const camarasInspeccion = project.incluirCamarasInspeccion ? n++ : null;
  const isPart = project.tipoSolucion === 'particular';
  const desgrasadoras =
    project.incluirDesgrasadoras && project.desgrasadoras.length > 0 ? n++ : null;
  const cortadoraJabon = isPart && project.incluirCortadoraJabon ? n++ : null;
  const tratamiento = isPart && project.tipoTratamiento !== 'ninguno' ? n++ : null;
  const camaraContacto = isPart && project.incluirCamaraContacto ? n++ : null;
  const needsInfiltracion = isPart && project.tipoInfiltracion !== 'ninguno';
  const pruebaInfiltracion = needsInfiltracion ? n++ : null;
  const infiltracionFinal = needsInfiltracion ? n++ : null;
  const conclusiones = n++;
  const notas = n++;

  return {
    generalidades,
    puntoConexion,
    requerimientos,
    basesCalculo,
    camarasInspeccion,
    desgrasadoras,
    cortadoraJabon,
    tratamiento,
    camaraContacto,
    pruebaInfiltracion,
    infiltracionFinal,
    conclusiones,
    notas,
  };
}

export function calculateProject(project: ProjectData): ProjectCalculations {
  const tabla1: Tabla1Row[] = [];
  const tabla2: Tabla2Row[] = [];
  const clasesSet = new Set<ClaseArtefacto>();

  for (const entry of project.artefactos) {
    const spec = ARTEFACTO_BY_ID[entry.id];
    if (!spec) continue;
    const clase: ClaseArtefacto =
      project.permitirClasesMixtas && entry.claseOverride
        ? entry.claseOverride
        : project.clasePrincipal;
    const effectiveClase: ClaseArtefacto = spec.availableClasses.includes(clase)
      ? clase
      : spec.availableClasses[0];

    const ueh = spec.ueh[effectiveClase];
    const dmd = spec.dmd[effectiveClase];

    if (entry.activoEnTabla1 || entry.cantidad > 0) {
      tabla1.push({
        id: entry.id,
        nombre: entry.nombre,
        sigla: entry.sigla,
        clase: effectiveClase,
        ueh,
        dmd,
      });
    }

    if (entry.cantidad > 0) {
      clasesSet.add(effectiveClase);
      tabla2.push({
        id: entry.id,
        nombre: entry.nombre,
        siglaTabla2: entry.siglaTabla2,
        clase: effectiveClase,
        uehUnitario: ueh,
        cantidad: entry.cantidad,
        totalUeh: ueh * entry.cantidad,
        dmd,
      });
    }
  }

  const totalArtefactos = tabla2.reduce((sum, r) => sum + r.cantidad, 0);
  const totalUEH = tabla2.reduce((sum, r) => sum + r.totalUeh, 0);
  const clasesUsadas = Array.from(clasesSet).sort();

  const desgrasadorasCalc: Record<string, CamaraCalcResult> = {};
  for (const dg of project.desgrasadoras) {
    desgrasadorasCalc[dg.id] = calculateCamaraEsval(dg);
  }
  const cortadoraJabonCalc = calculateCamaraEsval(project.cortadoraJabon);

  // Tratamiento primario (Planta / Fosa)
  const consumoTotalLitros = Math.max(0, project.numeroUsuarios) * Math.max(0, project.dotacion);
  const volumenLodosLitros = (consumoTotalLitros * Math.max(0, project.porcentajeLodos)) / 100;
  const volumenUtilNecesarioLitros = consumoTotalLitros + volumenLodosLitros;
  const volumenUtilNecesarioM3 = volumenUtilNecesarioLitros / 1000;
  const volumenUtilDisponibleLitros = Math.max(0, project.volumenUtilDisponibleLitros);
  const volumenUtilDisponibleM3 = volumenUtilDisponibleLitros / 1000;

  // Cámara de contacto (100% dotación + lodos, tal como plantilla usa 1.800 L)
  const volumenDiaLitros =
    project.tipoTratamiento !== 'ninguno' ? volumenUtilNecesarioLitros : consumoTotalLitros;
  const volumenMinLitros = volumenDiaLitros / 1440;
  const retencionMin = Math.max(1, project.retencionMinCamaraContacto);
  const volumenMinimoLitros = volumenMinLitros * retencionMin;
  const volumenProyectadoLitros = Math.max(0, project.volumenProyectadoCamaraContacto);

  // Prueba de infiltración
  const validCalicatas = project.calicatasMinutos.filter((v) => Number.isFinite(v) && v > 0);
  const promedioMinutos =
    validCalicatas.length > 0
      ? validCalicatas.reduce((s, v) => s + v, 0) / validCalicatas.length
      : 10;
  const entry = lookupAbsorcion(promedioMinutos);
  const drenFueraRango = entry.dren === null;
  const tasaDren = project.tasaManualOverride
    ? Math.max(1, project.tasaDrenManual)
    : entry.dren ?? 25;
  const tasaPozo = project.tasaManualOverride
    ? Math.max(1, project.tasaPozoManual)
    : entry.pozo;

  // Dren absorbente
  const supNecesariaDrenExacta = tasaDren > 0 ? volumenDiaLitros / tasaDren : 0;
  const supNecesariaDrenRed = Math.ceil(supNecesariaDrenExacta);
  const supPorDren = Math.max(0, project.profundidadUtilDren) * Math.max(0, project.largoCadaDren) * 2;
  const supProyectadaDren = supPorDren * Math.max(0, project.numeroDrenes);

  // Pozo absorbente
  const supNecesariaPozoExacta = tasaPozo > 0 ? volumenDiaLitros / tasaPozo : 0;
  const supNecesariaPozoRed = Math.ceil(supNecesariaPozoExacta);
  const perimetroPozo = Math.PI * Math.max(0.1, project.diametroUtilPozo);
  const profundidadUtilMinPozo = supNecesariaPozoExacta / perimetroPozo;
  const supProyectadaPozo = perimetroPozo * Math.max(0, project.profundidadProyectadaPozo);

  return {
    tabla1,
    tabla2,
    totalArtefactos,
    totalUEH,
    clasesUsadas: clasesUsadas.length > 0 ? clasesUsadas : [project.clasePrincipal],
    desgrasadorasCalc,
    cortadoraJabonCalc,
    tratamiento: {
      consumoTotalLitros,
      volumenLodosLitros,
      volumenUtilNecesarioLitros,
      volumenUtilNecesarioM3,
      volumenUtilDisponibleLitros,
      volumenUtilDisponibleM3,
      cumple: volumenUtilDisponibleLitros + 1e-6 >= volumenUtilNecesarioLitros,
    },
    camaraContacto: {
      volumenDiaLitros,
      volumenMinLitros,
      retencionMin,
      volumenMinimoLitros,
      volumenProyectadoLitros,
      cumple: volumenProyectadoLitros + 1e-6 >= volumenMinimoLitros,
    },
    infiltracion: {
      promedioMinutos,
      tasaDren,
      tasaPozo,
      drenFueraRango,
    },
    dren: {
      volumenAguasServidas: volumenDiaLitros,
      tasaInfiltracion: tasaDren,
      supNecesariaExacta: supNecesariaDrenExacta,
      supNecesariaRedondeada: supNecesariaDrenRed,
      supPorDren,
      supProyectada: supProyectadaDren,
      cumple: supProyectadaDren + 1e-6 >= supNecesariaDrenExacta,
    },
    pozo: {
      volumenAguasServidas: volumenDiaLitros,
      tasaInfiltracion: tasaPozo,
      supNecesariaExacta: supNecesariaPozoExacta,
      supNecesariaRedondeada: supNecesariaPozoRed,
      profundidadUtilMin: profundidadUtilMinPozo,
      supProyectada: supProyectadaPozo,
      cumple: supProyectadaPozo + 1e-6 >= supNecesariaPozoExacta,
    },
    sections: computeSectionNumbers(project),
  };
}

export function getCapacidadTotalTratamientoLitros(project: ProjectData): number {
  if (
    typeof project.capacidadTotalTratamientoLitros === 'number' &&
    Number.isFinite(project.capacidadTotalTratamientoLitros) &&
    project.capacidadTotalTratamientoLitros > 0
  ) {
    return project.capacidadTotalTratamientoLitros;
  }

  // Fallback for already-saved projects where model name carries total capacity (e.g. ROTOPLASTIC 2500 with 2200 L useful)
  const modelo = (project.modeloTratamiento || '').trim();
  const match = modelo.match(/(?:rotoplastic|bioplastic|fosa|ptas|estanque)\D*(\d{3,5})/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed >= (project.volumenUtilDisponibleLitros || 0)) {
      return parsed;
    }
  }

  return Math.max(0, project.volumenUtilDisponibleLitros || 0);
}

export function formatTratamientoElementoTexto(
  project: ProjectData,
  tipoOverride?: ProjectData['tipoTratamiento']
): string {
  const tipo = tipoOverride ?? project.tipoTratamiento;
  if (tipo === 'ninguno') return '';

  const tipoLabel =
    tipo === 'planta_prefabricada'
      ? 'PLANTA DE TRATAMIENTO PREFABRICADA'
      : tipo === 'fosa_obra'
      ? 'FOSA SÉPTICA IN SITU'
      : 'FOSA SÉPTICA PREFABRICADA';

  const rawModel = (project.modeloTratamiento || '').trim().toUpperCase();
  let nombre = rawModel
    .replace(
      /^(?:PLANTA\s+DE\s+TRATAMIENTO(?:\s+PREFABRICADA)?|FOSA\s+S[ÉE]PTICA(?:\s+PREFABRICADA|\s+IN\s+SITU)?|FOSA)\s*/i,
      ''
    )
    .trim();

  if (tipo === 'fosa_obra') {
    nombre = nombre.replace(/\bIN\s+SITU\b/gi, '').replace(/\s+/g, ' ').trim();
  }

  // Avoid repeating bare volume like "2500 L" right before "DE 2.500 LITROS"
  if (/^\d[\d.,]*\s*(?:L|LT|LTS|LITROS|M3)$/i.test(nombre)) {
    nombre = '';
  }

  const capTotal = getCapacidadTotalTratamientoLitros(project);
  const capTexto = capTotal > 0 ? `DE ${fmtInt(capTotal)} LITROS` : '';

  return [tipoLabel, nombre, capTexto].filter(Boolean).join(' ');
}

export function buildPuntoConexionTexto(project: ProjectData): {
  prefijo: string;
  destacado: string;
  sufijo: string;
} {
  if (project.tipoSolucion === 'publica') {
    const extras: string[] = [];
    if (project.incluirDesgrasadoras && project.desgrasadoras.length > 0) {
      extras.push(
        project.desgrasadoras.length > 1
          ? 'CÁMARAS DESGRASADORAS PREFABRICADAS'
          : 'CÁMARA DESGRASADORA PREFABRICADA'
      );
    }
    if (project.incluirCamarasInspeccion) {
      extras.push(
        project.camarasPrefabs
          ? 'CÁMARAS DE INSPECCIÓN PREFABRICADAS'
          : 'CÁMARAS DE INSPECCIÓN DOMICILIARIAS'
      );
    }
    const extraTxt = extras.length > 0 ? `, incorporando ${extras.join(', ')}` : '';
    return {
      prefijo: 'El proyecto considera una ',
      destacado: `CONEXIÓN A RED PÚBLICA DE ALCANTARILLADO${
        project.empresaSanitaria ? ` (${project.empresaSanitaria.toUpperCase()})` : ''
      } mediante unión domiciliaria de Ø ${project.diametroUnionDomiciliaria} mm`,
      sufijo: `${extraTxt}, con sus respectivas ventilaciones. La red será de ${project.materialRed.toUpperCase()} y el número total de usuarios es de ${project.numeroUsuarios} ${project.etiquetaUsuarios.toUpperCase()}.`,
    };
  }

  const componentes: string[] = [];
  if (project.incluirDesgrasadoras && project.desgrasadoras.length > 0 && project.incluirCortadoraJabon) {
    componentes.push(
      project.desgrasadoras.length > 1
        ? 'CÁMARAS DESGRASADORAS Y CORTADORA DE JABÓN PREFABRICADAS'
        : 'CÁMARA DESGRASADORA Y CORTADORA DE JABÓN PREFABRICADAS'
    );
  } else if (project.incluirDesgrasadoras && project.desgrasadoras.length > 0) {
    componentes.push(
      project.desgrasadoras.length > 1
        ? 'CÁMARAS DESGRASADORAS PREFABRICADAS'
        : 'CÁMARA DESGRASADORA PREFABRICADA'
    );
  } else if (project.incluirCortadoraJabon) {
    componentes.push('CÁMARA CORTADORA DE JABÓN PREFABRICADA');
  }

  if (project.incluirCamarasInspeccion) {
    componentes.push(
      project.camarasPrefabs
        ? 'CÁMARAS DE INSPECCIÓN PREFABRICADAS'
        : 'CÁMARAS DE INSPECCIÓN DOMICILIARIAS'
    );
  }

  if (project.tipoTratamiento !== 'ninguno') {
    const tratTxt = formatTratamientoElementoTexto(project);
    if (tratTxt) componentes.push(tratTxt);
  }

  if (project.incluirCamaraContacto) {
    componentes.push('CÁMARA DE CONTACTO');
  }

  if (project.tipoInfiltracion === 'dren') {
    componentes.push(project.numeroDrenes === 1 ? 'DREN ABSORBENTE' : 'DRENES ABSORBENTES');
  } else if (project.tipoInfiltracion === 'pozo') {
    componentes.push('POZO ABSORBENTE');
  } else if (project.tipoInfiltracion === 'ambos') {
    componentes.push('DRENES Y POZO ABSORBENTE');
  }

  const lista =
    componentes.length > 1
      ? `${componentes.slice(0, -1).join(', ')} Y ${componentes[componentes.length - 1]}`
      : componentes[0] || 'SISTEMA DE EVACUACIÓN DE AGUAS SERVIDAS';

  return {
    prefijo: 'El proyecto considera una ',
    destacado: 'SOLUCIÓN PARTICULAR DE ALCANTARILLADO',
    sufijo: `, incorporando: ${lista}, CON SUS RESPECTIVAS VENTILACIONES. La red será de ${project.materialRed.toUpperCase()} y el número total de usuarios es de ${project.numeroUsuarios} ${project.etiquetaUsuarios.toUpperCase()}.`,
  };
}
