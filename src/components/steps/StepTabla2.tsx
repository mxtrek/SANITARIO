import {
  AlertTriangle,
  CheckCircle2,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { calculateProject } from '../../lib/calculations';
import {
  ARTEFACTO_BY_ID,
  DESCRIPCION_CLASES,
} from '../../lib/normativa';
import type {
  ArtefactoId,
  ClaseArtefacto,
  ProjectData,
} from '../../lib/types';

interface StepTabla2Props {
  project: ProjectData;
  onChange: (patch: Partial<ProjectData>) => void;
}

export function StepTabla2({ project, onChange }: StepTabla2Props) {
  const calc = calculateProject(project);

  const handleSetClasePrincipal = (clase: ClaseArtefacto) => {
    onChange({
      clasePrincipal: clase,
      artefactosValidados: false,
      validacionCheckbox: false,
    });
  };

  const handleQuantityChange = (id: ArtefactoId, nextQty: number) => {
    const qty = Math.max(0, Math.min(999, Number.isFinite(nextQty) ? Math.floor(nextQty) : 0));
    const nextList = project.artefactos.map((a) =>
      a.id === id
        ? { ...a, cantidad: qty, activoEnTabla1: qty > 0 ? true : a.activoEnTabla1 }
        : a
    );
    onChange({
      artefactos: nextList,
      artefactosValidados: false,
      validacionCheckbox: false,
    });
  };

  const handleClassOverride = (id: ArtefactoId, clase: ClaseArtefacto) => {
    const nextList = project.artefactos.map((a) =>
      a.id === id ? { ...a, claseOverride: clase } : a
    );
    onChange({
      artefactos: nextList,
      artefactosValidados: false,
      validacionCheckbox: false,
    });
  };

  const handleToggleTabla1 = (id: ArtefactoId, checked: boolean) => {
    const nextList = project.artefactos.map((a) =>
      a.id === id ? { ...a, activoEnTabla1: checked } : a
    );
    onChange({ artefactos: nextList });
  };

  const handleResetCounts = () => {
    onChange({
      artefactos: project.artefactos.map((a) => ({ ...a, cantidad: 0 })),
      artefactosValidados: false,
      validacionCheckbox: false,
      ultimoAnalisisPlano: null,
    });
  };

  const handleConfirmValidation = () => {
    if (!project.validacionCheckbox || calc.totalArtefactos === 0) return;
    onChange({
      artefactosValidados: true,
      validacionFecha: new Date().toLocaleString('es-CL'),
    });
  };

  return (
    <div className="space-y-7">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
          3. Tabla N°2 — Artefactos y clase (RIDAA)
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Selecciona la clase de los artefactos según el Anexo N°5 del RIDAA, ingresa la cantidad de cada artefacto proyectado y confirma la validación manual antes de exportar en PDF o Word.
        </p>
      </div>

      {/* Selector de Clase */}
      <section className="space-y-3 pt-4 border-t border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Clase de uso de los artefactos</h3>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={project.permitirClasesMixtas}
              onChange={(e) =>
                onChange({
                  permitirClasesMixtas: e.target.checked,
                  artefactosValidados: false,
                  validacionCheckbox: false,
                })
              }
              className="accent-slate-900"
            />
            Permitir clase distinta por fila
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {([1, 2, 3] as ClaseArtefacto[]).map((c) => {
            const active = project.clasePrincipal === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => handleSetClasePrincipal(c)}
                className={`text-left p-3 rounded-md border transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-semibold">Clase {c}</div>
                <div
                  className={`text-xs mt-1 leading-snug ${
                    active ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {DESCRIPCION_CLASES[c]}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tabla editable */}
      <section className="space-y-3 pt-4 border-t border-slate-200">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Cuadro editable de artefactos
          </h3>
          <button
            type="button"
            onClick={handleResetCounts}
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Poner en cero
          </button>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-md bg-white">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <th className="text-left py-2.5 px-3 font-semibold">Artefacto</th>
                <th className="text-center py-2.5 px-2 font-semibold">Sigla</th>
                <th className="text-center py-2.5 px-2 font-semibold">Clase</th>
                <th className="text-right py-2.5 px-2 font-semibold">UEH c/u</th>
                <th className="text-right py-2.5 px-2 font-semibold">DMD</th>
                <th className="text-center py-2.5 px-3 font-semibold">Cantidad</th>
                <th className="text-right py-2.5 px-3 font-semibold">Total UEH</th>
                <th className="text-center py-2.5 px-2 font-semibold" title="Mostrar en Tabla N°1">
                  T1
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {project.artefactos.map((entry) => {
                const spec = ARTEFACTO_BY_ID[entry.id];
                const rawClase =
                  project.permitirClasesMixtas && entry.claseOverride
                    ? entry.claseOverride
                    : project.clasePrincipal;
                const effClase: ClaseArtefacto = spec.availableClasses.includes(rawClase)
                  ? rawClase
                  : spec.availableClasses[0];
                const uehUnit = spec.ueh[effClase];
                const dmd = spec.dmd[effClase];
                const rowTotal = uehUnit * entry.cantidad;
                const isRestricted = !spec.availableClasses.includes(project.clasePrincipal);

                return (
                  <tr
                    key={entry.id}
                    className={entry.cantidad > 0 ? 'bg-white' : 'bg-slate-50/40 text-slate-500'}
                  >
                    <td className="py-2 px-3 font-medium text-slate-900">
                      <div>{entry.nombre}</div>
                      {spec.descripcionClase && (
                        <div className="text-[11px] font-normal text-slate-500">
                          {spec.descripcionClase}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2 text-center font-mono">{entry.sigla}</td>
                    <td className="py-2 px-2 text-center">
                      {project.permitirClasesMixtas ? (
                        <select
                          className="border border-slate-300 rounded px-1.5 py-0.5 text-xs bg-white text-slate-900 font-mono"
                          value={effClase}
                          onChange={(e) =>
                            handleClassOverride(entry.id, Number(e.target.value) as ClaseArtefacto)
                          }
                        >
                          {spec.availableClasses.map((cl) => (
                            <option key={cl} value={cl}>
                              {cl}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-mono">
                          {effClase}
                          {isRestricted ? '*' : ''}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{uehUnit}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{dmd} mm</td>
                    <td className="py-2 px-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(entry.id, entry.cantidad - 1)}
                          aria-label={`Disminuir ${entry.nombre}`}
                          className="w-6 h-6 flex items-center justify-center border border-slate-300 rounded bg-white text-slate-700 hover:bg-slate-100"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={999}
                          value={entry.cantidad}
                          onChange={(e) =>
                            handleQuantityChange(entry.id, parseInt(e.target.value || '0', 10))
                          }
                          className="w-12 text-center py-0.5 border border-slate-300 rounded font-mono tabular-nums text-slate-900 bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(entry.id, entry.cantidad + 1)}
                          aria-label={`Aumentar ${entry.nombre}`}
                          className="w-6 h-6 flex items-center justify-center border border-slate-300 rounded bg-white text-slate-700 hover:bg-slate-100"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {rowTotal}
                    </td>
                    <td className="py-2 px-2 text-center">
                      <input
                        type="checkbox"
                        checked={entry.activoEnTabla1 || entry.cantidad > 0}
                        disabled={entry.cantidad > 0}
                        onChange={(e) => handleToggleTabla1(entry.id, e.target.checked)}
                        className="accent-slate-900"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t border-slate-300 font-semibold text-slate-900">
                <td colSpan={5} className="py-2.5 px-3">
                  TOTALES (Tabla N°2)
                </td>
                <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                  {calc.totalArtefactos} artefactos
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                  {calc.totalUEH} UEH
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Validación Obligatoria */}
      <section
        className={`p-4 rounded-md border space-y-3 ${
          project.artefactosValidados
            ? 'bg-emerald-50/70 border-emerald-300'
            : 'bg-amber-50 border-amber-300'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {project.artefactosValidados ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 space-y-1">
            <h4
              className={`text-sm font-semibold ${
                project.artefactosValidados ? 'text-emerald-900' : 'text-amber-950'
              }`}
            >
              {project.artefactosValidados
                ? 'Conteo de artefactos validado por el usuario'
                : 'Validación obligatoria pendiente para exportar el PDF'}
            </h4>
            <p
              className={`text-xs leading-relaxed ${
                project.artefactosValidados ? 'text-emerald-800' : 'text-amber-900'
              }`}
            >
              {project.artefactosValidados
                ? `Validado con ${calc.totalArtefactos} artefactos (${calc.totalUEH} U.E.H. totales)${
                    project.validacionFecha ? ` el ${project.validacionFecha}` : ''
                  }. Si modificas cualquier cantidad o clase, deberás volver a validar.`
                : 'Por seguridad técnica, la descarga del PDF permanece bloqueada hasta que revises cada fila de la Tabla N°2 contra tus planos y confirmes el conteo manualmente.'}
            </p>
          </div>
        </div>

        {!project.artefactosValidados && (
          <div className="pt-2 space-y-3 pl-7">
            <label className="flex items-start gap-2 text-xs text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={project.validacionCheckbox}
                onChange={(e) => onChange({ validacionCheckbox: e.target.checked })}
                className="mt-0.5 accent-slate-900"
              />
              <span>
                He revisado y validado manualmente el conteo de{' '}
                <strong className="font-mono">{calc.totalArtefactos} artefactos</strong> (
                <strong className="font-mono">{calc.totalUEH} U.E.H.</strong>) y la clase asignada
                contra las plantas del proyecto.
              </span>
            </label>

            <button
              type="button"
              disabled={!project.validacionCheckbox || calc.totalArtefactos === 0}
              onClick={handleConfirmValidation}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              Confirmar y validar Tabla N°2
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
