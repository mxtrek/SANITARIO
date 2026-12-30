import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileDown,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { calculateProject, fmtNum } from '../../lib/calculations';
import { resolveEffectiveTratamientoSolucion } from '../../lib/eettContent';
import type { DocumentoActivo, ProjectData } from '../../lib/types';

interface StepRevisionProps {
  project: ProjectData;
  activeDoc: DocumentoActivo;
  onChange: (patch: Partial<ProjectData>) => void;
  onSelectDoc: (doc: DocumentoActivo) => void;
  onDownloadMemoriaPdf: () => void;
  onDownloadMemoriaWord: () => void;
  onDownloadEettPdf: () => void;
  onDownloadEettWord: () => void;
  exportingMemoriaPdf: boolean;
  exportingMemoriaWord: boolean;
  exportingEettPdf: boolean;
  exportingEettWord: boolean;
  onGoToStep: (step: number) => void;
}

export function StepRevision({
  project,
  activeDoc,
  onChange,
  onSelectDoc,
  onDownloadMemoriaPdf,
  onDownloadMemoriaWord,
  onDownloadEettPdf,
  onDownloadEettWord,
  exportingMemoriaPdf,
  exportingMemoriaWord,
  exportingEettPdf,
  exportingEettWord,
  onGoToStep,
}: StepRevisionProps) {
  const calc = calculateProject(project);
  const isPart = project.tipoSolucion === 'particular';
  const effTrat = resolveEffectiveTratamientoSolucion(project);

  const eettResumen = [
    project.eett.solucionCamarasInspeccion === 'prefab_hormigon'
      ? 'Cám. hormigón prefab.'
      : project.eett.solucionCamarasInspeccion === 'prefab_pead'
      ? 'Cám. PEAD prefab.'
      : 'Cám. in situ',
    project.eett.incluirAguasGrises ? 'Aguas grises' : null,
    project.eett.incluirCloradoraDecloradora ? 'Cloradora' : null,
    isPart && project.tipoTratamiento !== 'ninguno'
      ? effTrat === 'planta_aquablock'
        ? 'Planta aeróbica'
        : effTrat === 'fosa_in_situ'
        ? 'Fosa in situ'
        : 'Fosa prefab.'
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const checks = [
    {
      label: 'Datos de propietario y ubicación completos',
      ok: Boolean(project.propietario.trim() && project.direccion.trim() && project.comuna.trim()),
      detail: project.propietario
        ? `${project.propietario} · ${project.direccion || 'sin dirección'}`
        : 'Falta completar propietario, dirección o comuna',
      step: 0,
    },
    {
      label: 'Tabla N°2 validada manualmente por el usuario (obligatorio para Memoria)',
      ok: project.artefactosValidados && calc.totalArtefactos > 0,
      detail: project.artefactosValidados
        ? `${calc.totalArtefactos} artefactos · ${calc.totalUEH} U.E.H.`
        : 'Debes confirmar el conteo en el paso 3 antes de descargar la Memoria',
      step: 2,
    },
    ...(project.incluirDesgrasadoras
      ? project.desgrasadoras.map((dg) => ({
          label: `Cámara desgrasadora N.° ${dg.numero} (${dg.recinto})`,
          ok: calc.desgrasadorasCalc[dg.id]?.cumpleTodo ?? true,
          detail: `Q=${calc.desgrasadorasCalc[dg.id]?.caudalQ ?? 0} L/min · Vol=${fmtNum(
            calc.desgrasadorasCalc[dg.id]?.volumenProyectadoM3 ?? 0,
            2
          )} m³`,
          step: 3,
        }))
      : []),
    ...(isPart && project.incluirCortadoraJabon
      ? [
          {
            label: `Cámara cortadora de jabón (${project.cortadoraJabon.recinto})`,
            ok: calc.cortadoraJabonCalc.cumpleTodo,
            detail: `Q=${calc.cortadoraJabonCalc.caudalQ} L/min · Vol=${fmtNum(
              calc.cortadoraJabonCalc.volumenProyectadoM3,
              2
            )} m³`,
            step: 3,
          },
        ]
      : []),
    ...(isPart && project.tipoTratamiento !== 'ninguno'
      ? [
          {
            label: `Tratamiento primario (${project.modeloTratamiento})`,
            ok: calc.tratamiento.cumple,
            detail: `Disp. ${fmtNum(calc.tratamiento.volumenUtilDisponibleM3, 2)} m³ vs req. ${fmtNum(
              calc.tratamiento.volumenUtilNecesarioM3,
              2
            )} m³`,
            step: 3,
          },
        ]
      : []),
    ...(isPart && project.incluirCamaraContacto
      ? [
          {
            label: 'Cámara de contacto',
            ok: calc.camaraContacto.cumple,
            detail: `Proy. ${calc.camaraContacto.volumenProyectadoLitros} L vs mín. ${fmtNum(
              calc.camaraContacto.volumenMinimoLitros,
              1
            )} L`,
            step: 3,
          },
        ]
      : []),
    ...(isPart && (project.tipoInfiltracion === 'dren' || project.tipoInfiltracion === 'ambos')
      ? [
          {
            label: 'Dren absorbente',
            ok: calc.dren.cumple,
            detail: `${fmtNum(calc.dren.supProyectada, 1)} m² proy. vs ${
              calc.dren.supNecesariaRedondeada
            } m² req.`,
            step: 3,
          },
        ]
      : []),
    ...(isPart && (project.tipoInfiltracion === 'pozo' || project.tipoInfiltracion === 'ambos')
      ? [
          {
            label: 'Pozo absorbente',
            ok: calc.pozo.cumple,
            detail: `${fmtNum(calc.pozo.supProyectada, 1)} m² proy. vs ${
              calc.pozo.supNecesariaRedondeada
            } m² req.`,
            step: 3,
          },
        ]
      : []),
    {
      label: 'Especificaciones Técnicas (EETT) configuradas',
      ok: true,
      detail: eettResumen || 'Configuración estándar lista',
      step: 4,
    },
  ];

  const canExportMemoria = project.artefactosValidados && calc.totalArtefactos > 0;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
          6. Revisión final y descarga
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Revisa el estado de cada verificación normativa, ajusta las conclusiones o notas finales y descarga tanto la Memoria de Cálculo como las Especificaciones Técnicas en PDF o Word.
        </p>
      </div>

      {/* Checklist */}
      <section className="pt-4 border-t border-slate-200 space-y-2.5">
        <h3 className="text-sm font-semibold text-slate-900">Verificaciones del proyecto</h3>
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
          {checks.map((chk, idx) => (
            <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                {chk.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900">{chk.label}</div>
                  <div className="text-[11px] text-slate-500 font-mono truncate">{chk.detail}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onGoToStep(chk.step)}
                className="text-xs font-medium text-slate-700 hover:underline whitespace-nowrap shrink-0"
              >
                Editar
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Conclusiones y Notas (Memoria) */}
      <section className="pt-4 border-t border-slate-200 space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-1.5">
            Conclusión general de la Memoria (opcional — reemplaza el texto estándar)
          </label>
          <textarea
            rows={2}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            placeholder="La red propuesta cumple con los requerimientos establecidos en el RIDAA y con los criterios técnicos considerados en la presente memoria de cálculo."
            value={project.conclusionesExtra}
            onChange={(e) => onChange({ conclusionesExtra: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Notas finales de la Memoria</h3>
            <button
              type="button"
              onClick={() => onChange({ notas: [...project.notas, ''] })}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> Agregar nota
            </button>
          </div>
          {project.notas.map((nota, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="text-xs font-mono text-slate-500 w-5">{idx + 1}.</span>
              <input
                type="text"
                className="flex-1 px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900"
                value={nota}
                onChange={(e) => {
                  const next = [...project.notas];
                  next[idx] = e.target.value;
                  onChange({ notas: next });
                }}
              />
              <button
                type="button"
                onClick={() =>
                  onChange({ notas: project.notas.filter((_, i) => i !== idx) })
                }
                className="text-slate-400 hover:text-red-700"
                aria-label="Eliminar nota"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Descargas de ambos documentos */}
      <section className="pt-4 border-t border-slate-200 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">Documentos listos para descarga</h3>

        <div className="grid grid-cols-1 gap-4">
          {/* Bloque Memoria de Cálculo */}
          <div className="p-4 rounded-md border border-slate-200 bg-white space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900">Memoria de Cálculo</div>
                <div className="text-xs text-slate-500">
                  Tablas RIDAA, cámaras, tratamiento primario, prueba de infiltración y disposición final.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectDoc('memoria')}
                className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  activeDoc === 'memoria'
                    ? 'text-slate-900 underline'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                {activeDoc === 'memoria' ? 'En vista previa' : 'Ver vista previa'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!canExportMemoria || exportingMemoriaPdf}
                onClick={onDownloadMemoriaPdf}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#B91C1C] text-white hover:bg-[#991B1B] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                {exportingMemoriaPdf ? 'Generando PDF…' : 'Descargar Memoria PDF'}
              </button>

              <button
                type="button"
                disabled={!canExportMemoria || exportingMemoriaWord}
                onClick={onDownloadMemoriaWord}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <FileDown className="w-3.5 h-3.5" />
                {exportingMemoriaWord ? 'Generando Word…' : 'Descargar Memoria Word'}
              </button>
            </div>

            {!canExportMemoria && (
              <p className="text-xs text-amber-800 font-medium">
                Debes validar manualmente la Tabla N°2 en el paso Artefactos para habilitar la descarga de la Memoria.
              </p>
            )}
          </div>

          {/* Bloque Especificaciones Técnicas */}
          <div className="p-4 rounded-md border border-slate-200 bg-white space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Especificaciones Técnicas (EETT)
                </div>
                <div className="text-xs text-slate-500">
                  Disposiciones generales, normas INN, excavaciones, rellenos, partidas constructivas y pruebas.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectDoc('eett')}
                className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  activeDoc === 'eett'
                    ? 'text-slate-900 underline'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                {activeDoc === 'eett' ? 'En vista previa' : 'Ver vista previa'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={exportingEettPdf}
                onClick={onDownloadEettPdf}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#B91C1C] text-white hover:bg-[#991B1B] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                {exportingEettPdf ? 'Generando PDF…' : 'Descargar EETT PDF'}
              </button>

              <button
                type="button"
                disabled={exportingEettWord}
                onClick={onDownloadEettWord}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <FileDown className="w-3.5 h-3.5" />
                {exportingEettWord ? 'Generando Word…' : 'Descargar EETT Word'}
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Printer className="w-3.5 h-3.5" />
          Imprimir vista previa ({activeDoc === 'eett' ? 'EETT' : 'Memoria'})
        </button>
      </section>
    </div>
  );
}

