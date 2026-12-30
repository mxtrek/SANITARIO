import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import {
  calculateProject,
  fmtInt,
  fmtNum,
  getCapacidadTotalTratamientoLitros,
} from '../../lib/calculations';
import {
  ARTEFACTOS_CATALOGO,
  DOTACIONES_ANEXO_4,
  PRESETS_DESGRASADORA,
  PRESETS_TRATAMIENTO,
  TABLA_ABSORCION,
} from '../../lib/normativa';
import type {
  ArtefactoCamaraItem,
  ArtefactoId,
  CamaraDesgrasadora,
  ProjectData,
} from '../../lib/types';
import { AbsorptionCurveSvg } from '../AbsorptionCurveSvg';

interface StepCalculosProps {
  project: ProjectData;
  onChange: (patch: Partial<ProjectData>) => void;
}

const DESGRASADORA_OPTIONS: ArtefactoId[] = ['lp', 'lvaj', 'lc', 'pba'];
const JABON_OPTIONS: ArtefactoId[] = ['lvo', 'mlav', 'lo', 'bll', 'bo'];

function StatusBadge({ ok, labelOk, labelFail }: { ok: boolean; labelOk: string; labelFail: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium ${
        ok ? 'text-emerald-700' : 'text-red-700'
      }`}
    >
      {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
      {ok ? labelOk : labelFail}
    </span>
  );
}

export function StepCalculos({ project, onChange }: StepCalculosProps) {
  const calc = calculateProject(project);
  const isPart = project.tipoSolucion === 'particular';
  const dotacionSpec = DOTACIONES_ANEXO_4.find((d) => d.id === project.tipoInstalacionId);

  const inputCls =
    'w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900';
  const textInputCls =
    'w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900';
  const labelCls = 'block text-[11px] font-medium text-slate-600 mb-1';

  const hasAnySection =
    project.incluirDesgrasadoras ||
    (isPart &&
      (project.incluirCortadoraJabon ||
        project.tipoTratamiento !== 'ninguno' ||
        project.incluirCamaraContacto ||
        project.tipoInfiltracion !== 'ninguno'));

  const updateDesgrasadora = (id: string, patch: Partial<CamaraDesgrasadora>) => {
    const next = project.desgrasadoras.map((d) => (d.id === id ? { ...d, ...patch } : d));
    onChange({ desgrasadoras: next });
  };

  const addDesgrasadora = () => {
    const num = project.desgrasadoras.length + 1;
    const newCam: CamaraDesgrasadora = {
      id: `dg-${Date.now()}`,
      numero: num,
      recinto: num === 2 ? 'QUINCHO' : `RECINTO ${num}`,
      dotacionLabel: dotacionSpec?.label.split(' ')[0] || 'Vivienda',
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
      artefactos: [{ id: 'lp', nombre: 'Lavaplatos', sigla: 'Lp', cantidad: 1, gastoUnitario: 12 }],
    };
    onChange({ desgrasadoras: [...project.desgrasadoras, newCam] });
  };

  const removeDesgrasadora = (id: string) => {
    const filtered = project.desgrasadoras
      .filter((d) => d.id !== id)
      .map((d, idx) => ({ ...d, numero: idx + 1 }));
    onChange({ desgrasadoras: filtered });
  };

  const updateCamaraArtefacto = (
    items: ArtefactoCamaraItem[],
    idx: number,
    patch: Partial<ArtefactoCamaraItem>
  ): ArtefactoCamaraItem[] => {
    return items.map((item, i) => (i === idx ? { ...item, ...patch } : item));
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
          4. Cálculos específicos de cámaras y tratamiento
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Ajusta dimensiones, dotaciones y resultados de prueba de infiltración para los sistemas activos. Todos los cuadros del PDF se recalculan al instante.
        </p>
      </div>

      {!hasAnySection && (
        <div className="p-6 bg-white border border-slate-200 rounded-md text-sm text-slate-600">
          No hay cámaras de pretratamiento, fosas ni infiltración activadas en el paso 2. Puedes avanzar directamente a Revisión y exportar tu memoria de red domiciliaria.
        </div>
      )}

      {/* CÁMARAS DESGRASADORAS */}
      {project.incluirDesgrasadoras && (
        <section className="space-y-4 pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Cámaras desgrasadoras (Esval OC-03)
              </h3>
              <p className="text-xs text-slate-500">
                Calcula Q, QMC (Q·1,2), grasas removidas R (0,00006·C·Q·J), frecuencia F, volumen (Q·0,03) y dimensiones rectangulares.
              </p>
            </div>
            <button
              type="button"
              onClick={addDesgrasadora}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar cámara
            </button>
          </div>

          <div className="space-y-5">
            {project.desgrasadoras.map((dg) => {
              const res = calc.desgrasadorasCalc[dg.id];
              return (
                <div
                  key={dg.id}
                  className="p-4 bg-white border border-slate-200 rounded-md space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div className="text-sm font-semibold text-slate-900">
                      Desgrasadora N.° {dg.numero} — {dg.recinto}
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge
                        ok={res.cumpleTodo}
                        labelOk={`Cumple (${fmtNum(res.volumenProyectadoM3, 2)} ≥ ${fmtNum(res.volumenRequeridoM3, 2)} m³)`}
                        labelFail={`Insuficiente (req. ${fmtNum(res.volumenRequeridoM3, 2)} m³)`}
                      />
                      {project.desgrasadoras.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeDesgrasadora(dg.id)}
                          className="text-slate-400 hover:text-red-700"
                          aria-label="Eliminar cámara desgrasadora"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="col-span-2 md:col-span-1">
                      <label className={labelCls}>Recinto</label>
                      <input
                        type="text"
                        className={textInputCls}
                        value={dg.recinto}
                        onChange={(e) => updateDesgrasadora(dg.id, { recinto: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Factor QMC (Q ×)</label>
                      <input
                        type="number"
                        step="0.1"
                        className={inputCls}
                        value={dg.crm}
                        onChange={(e) =>
                          updateDesgrasadora(dg.id, { crm: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Conc. C (mg/lt)</label>
                      <input
                        type="number"
                        step="10"
                        className={inputCls}
                        value={dg.concentracionGrasas}
                        onChange={(e) =>
                          updateDesgrasadora(dg.id, {
                            concentracionGrasas: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Jornada J (hr)</label>
                      <input
                        type="number"
                        className={inputCls}
                        value={dg.duracionJornada}
                        onChange={(e) =>
                          updateDesgrasadora(dg.id, {
                            duracionJornada: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                  </div>

                  {/* Artefactos que descargan */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-slate-600">
                        Artefactos conectados a esta cámara
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateDesgrasadora(dg.id, {
                            artefactos: [
                              ...dg.artefactos,
                              {
                                id: 'lp',
                                nombre: 'Lavaplatos',
                                sigla: 'Lp',
                                cantidad: 1,
                                gastoUnitario: 12,
                              },
                            ],
                          })
                        }
                        className="text-[11px] font-medium text-slate-700 hover:underline"
                      >
                        + Agregar artefacto
                      </button>
                    </div>
                    {dg.artefactos.map((item, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                        <div className="col-span-5">
                          <select
                            className={textInputCls}
                            value={item.id}
                            onChange={(e) => {
                              const spec = ARTEFACTOS_CATALOGO.find(
                                (a) => a.id === e.target.value
                              );
                              if (!spec) return;
                              updateDesgrasadora(dg.id, {
                                artefactos: updateCamaraArtefacto(dg.artefactos, idx, {
                                  id: spec.id,
                                  nombre: spec.nombre,
                                  sigla: spec.sigla,
                                  gastoUnitario: spec.gastoDefaultEsval,
                                }),
                              });
                            }}
                          >
                            {DESGRASADORA_OPTIONS.map((id) => {
                              const s = ARTEFACTOS_CATALOGO.find((a) => a.id === id)!;
                              return (
                                <option key={id} value={id}>
                                  {s.nombre} ({s.sigla})
                                </option>
                              );
                            })}
                          </select>
                        </div>
                        <div className="col-span-3">
                          <input
                            type="number"
                            min={1}
                            title="Cantidad"
                            className={inputCls}
                            value={item.cantidad}
                            onChange={(e) =>
                              updateDesgrasadora(dg.id, {
                                artefactos: updateCamaraArtefacto(dg.artefactos, idx, {
                                  cantidad: Math.max(0, Number(e.target.value) || 0),
                                }),
                              })
                            }
                          />
                        </div>
                        <div className="col-span-3">
                          <input
                            type="number"
                            min={1}
                            title="Gasto L/min"
                            className={inputCls}
                            value={item.gastoUnitario}
                            onChange={(e) =>
                              updateDesgrasadora(dg.id, {
                                artefactos: updateCamaraArtefacto(dg.artefactos, idx, {
                                  gastoUnitario: Math.max(0, Number(e.target.value) || 0),
                                }),
                              })
                            }
                          />
                        </div>
                        <div className="col-span-1 text-right">
                          {dg.artefactos.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDesgrasadora(dg.id, {
                                  artefactos: dg.artefactos.filter((_, i) => i !== idx),
                                })
                              }
                              className="text-slate-400 hover:text-red-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Dimensiones rectangulares y preset */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className={labelCls}>Tamaño estándar de cámara (opcional)</label>
                      <select
                        className={textInputCls}
                        value=""
                        onChange={(e) => {
                          const preset = PRESETS_DESGRASADORA.find(
                            (p) => p.label === e.target.value
                          );
                          if (!preset) return;
                          updateDesgrasadora(dg.id, {
                            modoVolumen: 'rectangular',
                            ancho: preset.ancho,
                            largo: preset.largo,
                            profLiquido: preset.profLiquido,
                          });
                        }}
                      >
                        <option value="">Seleccionar dimensiones estándar…</option>
                        {PRESETS_DESGRASADORA.map((p) => (
                          <option key={p.label} value={p.label}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                      <div>
                        <label className={labelCls}>Ancho (m)</label>
                        <input
                          type="number"
                          step="0.05"
                          min="0.1"
                          className={inputCls}
                          value={dg.ancho}
                          onChange={(e) =>
                            updateDesgrasadora(dg.id, {
                              modoVolumen: 'rectangular',
                              ancho: Math.max(0.1, Number(e.target.value) || 0.1),
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Largo (m)</label>
                        <input
                          type="number"
                          step="0.05"
                          min="0.1"
                          className={inputCls}
                          value={dg.largo}
                          onChange={(e) =>
                            updateDesgrasadora(dg.id, {
                              modoVolumen: 'rectangular',
                              largo: Math.max(0.1, Number(e.target.value) || 0.1),
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Prof. Líquido (m)</label>
                        <input
                          type="number"
                          step="0.05"
                          min="0.1"
                          className={inputCls}
                          value={dg.profLiquido}
                          onChange={(e) =>
                            updateDesgrasadora(dg.id, {
                              modoVolumen: 'rectangular',
                              profLiquido: Math.max(0.1, Number(e.target.value) || 0.1),
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Volumen proy. (m³)</label>
                        <div className="px-2.5 py-1.5 text-xs bg-amber-50 border border-amber-200 rounded font-mono tabular-nums font-semibold text-slate-900">
                          {fmtNum(res.volumenProyectadoM3, 2)} m³
                        </div>
                      </div>
                      <div>
                        <label className={labelCls}>Prof. Mín. (×1,2)</label>
                        <div className="px-2.5 py-1.5 text-xs bg-amber-50 border border-amber-200 rounded font-mono tabular-nums font-semibold text-slate-900">
                          {fmtNum(res.profMinimaM, 2)} m
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Resumen numérico */}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 pt-1">
                    <span>
                      Q: <strong className="font-mono text-slate-900">{res.caudalQ} lt/min</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      QMC: <strong className="font-mono text-slate-900">{fmtNum(res.cmr, 1)} kg</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      R: <strong className="font-mono text-slate-900">{fmtNum(res.r, 1)} kg/día</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Vol. req.: <strong className="font-mono text-slate-900">{fmtNum(res.volumenRequeridoM3, 2)} m³</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Limpieza: <strong className="font-mono text-slate-900">cada {Math.max(1, Math.floor(res.frecuenciaDias))} días</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* CÁMARA CORTADORA DE JABÓN */}
      {isPart && project.incluirCortadoraJabon && (
        <section className="space-y-4 pt-4 border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Cámara cortadora de jabón — {project.cortadoraJabon.recinto}
              </h3>
              <p className="text-xs text-slate-500">
                Calcula Q, QMC (Q·1,2), grasas/jabones removidos R (0,00006·C·Q·J), frecuencia F, volumen (Q·0,03) y dimensiones rectangulares.
              </p>
            </div>
            <StatusBadge
              ok={calc.cortadoraJabonCalc.cumpleTodo}
              labelOk={`Cumple (${fmtNum(calc.cortadoraJabonCalc.volumenProyectadoM3, 2)} ≥ ${fmtNum(calc.cortadoraJabonCalc.volumenRequeridoM3, 2)} m³)`}
              labelFail={`Insuficiente (req. ${fmtNum(calc.cortadoraJabonCalc.volumenRequeridoM3, 2)} m³)`}
            />
          </div>

          <div className="p-4 bg-white border border-slate-200 rounded-md space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="col-span-2 md:col-span-1">
                <label className={labelCls}>Recinto</label>
                <input
                  type="text"
                  className={textInputCls}
                  value={project.cortadoraJabon.recinto}
                  onChange={(e) =>
                    onChange({
                      cortadoraJabon: { ...project.cortadoraJabon, recinto: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>Factor QMC (Q ×)</label>
                <input
                  type="number"
                  step="0.1"
                  className={inputCls}
                  value={project.cortadoraJabon.crm}
                  onChange={(e) =>
                    onChange({
                      cortadoraJabon: {
                        ...project.cortadoraJabon,
                        crm: Number(e.target.value) || 0,
                      },
                    })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>Conc. C (mg/lt)</label>
                <input
                  type="number"
                  step="10"
                  className={inputCls}
                  value={project.cortadoraJabon.concentracionGrasas}
                  onChange={(e) =>
                    onChange({
                      cortadoraJabon: {
                        ...project.cortadoraJabon,
                        concentracionGrasas: Number(e.target.value) || 0,
                      },
                    })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>Jornada J (hr)</label>
                <input
                  type="number"
                  className={inputCls}
                  value={project.cortadoraJabon.duracionJornada}
                  onChange={(e) =>
                    onChange({
                      cortadoraJabon: {
                        ...project.cortadoraJabon,
                        duracionJornada: Number(e.target.value) || 0,
                      },
                    })
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-600">
                  Artefactos conectados a esta cámara
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      cortadoraJabon: {
                        ...project.cortadoraJabon,
                        artefactos: [
                          ...project.cortadoraJabon.artefactos,
                          { id: 'mlav', nombre: 'Maquina Lavadora', sigla: 'Mlv', cantidad: 1, gastoUnitario: 15 },
                        ],
                      },
                    })
                  }
                  className="text-[11px] font-medium text-slate-700 hover:underline"
                >
                  + Agregar artefacto
                </button>
              </div>
              {project.cortadoraJabon.artefactos.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-5">
                    <select
                      className={textInputCls}
                      value={item.id}
                      onChange={(e) => {
                        const spec = ARTEFACTOS_CATALOGO.find((a) => a.id === e.target.value);
                        if (!spec) return;
                        onChange({
                          cortadoraJabon: {
                            ...project.cortadoraJabon,
                            artefactos: updateCamaraArtefacto(
                              project.cortadoraJabon.artefactos,
                              idx,
                              {
                                id: spec.id,
                                nombre: spec.nombre,
                                sigla: spec.sigla,
                                gastoUnitario: spec.gastoDefaultEsval,
                              }
                            ),
                          },
                        });
                      }}
                    >
                      {JABON_OPTIONS.map((id) => {
                        const s = ARTEFACTOS_CATALOGO.find((a) => a.id === id)!;
                        return (
                          <option key={id} value={id}>
                            {s.nombre} ({s.sigla})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className="col-span-3">
                    <input
                      type="number"
                      min={1}
                      title="Cantidad"
                      className={inputCls}
                      value={item.cantidad}
                      onChange={(e) =>
                        onChange({
                          cortadoraJabon: {
                            ...project.cortadoraJabon,
                            artefactos: updateCamaraArtefacto(
                              project.cortadoraJabon.artefactos,
                              idx,
                              { cantidad: Math.max(0, Number(e.target.value) || 0) }
                            ),
                          },
                        })
                      }
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="number"
                      min={1}
                      title="Gasto L/min"
                      className={inputCls}
                      value={item.gastoUnitario}
                      onChange={(e) =>
                        onChange({
                          cortadoraJabon: {
                            ...project.cortadoraJabon,
                            artefactos: updateCamaraArtefacto(
                              project.cortadoraJabon.artefactos,
                              idx,
                              { gastoUnitario: Math.max(0, Number(e.target.value) || 0) }
                            ),
                          },
                        })
                      }
                    />
                  </div>
                  <div className="col-span-1 text-right">
                    {project.cortadoraJabon.artefactos.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            cortadoraJabon: {
                              ...project.cortadoraJabon,
                              artefactos: project.cortadoraJabon.artefactos.filter(
                                (_, i) => i !== idx
                              ),
                            },
                          })
                        }
                        className="text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Dimensiones rectangulares y preset */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div>
                <label className={labelCls}>Tamaño estándar de cámara (opcional)</label>
                <select
                  className={textInputCls}
                  value=""
                  onChange={(e) => {
                    const preset = PRESETS_DESGRASADORA.find(
                      (p) => p.label === e.target.value
                    );
                    if (!preset) return;
                    onChange({
                      cortadoraJabon: {
                        ...project.cortadoraJabon,
                        modoVolumen: 'rectangular',
                        ancho: preset.ancho,
                        largo: preset.largo,
                        profLiquido: preset.profLiquido,
                      },
                    });
                  }}
                >
                  <option value="">Seleccionar dimensiones estándar…</option>
                  {PRESETS_DESGRASADORA.map((p) => (
                    <option key={p.label} value={p.label}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div>
                  <label className={labelCls}>Ancho (m)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.1"
                    className={inputCls}
                    value={project.cortadoraJabon.ancho}
                    onChange={(e) =>
                      onChange({
                        cortadoraJabon: {
                          ...project.cortadoraJabon,
                          modoVolumen: 'rectangular',
                          ancho: Math.max(0.1, Number(e.target.value) || 0.1),
                        },
                      })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>Largo (m)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.1"
                    className={inputCls}
                    value={project.cortadoraJabon.largo}
                    onChange={(e) =>
                      onChange({
                        cortadoraJabon: {
                          ...project.cortadoraJabon,
                          modoVolumen: 'rectangular',
                          largo: Math.max(0.1, Number(e.target.value) || 0.1),
                        },
                      })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>Prof. Líquido (m)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.1"
                    className={inputCls}
                    value={project.cortadoraJabon.profLiquido}
                    onChange={(e) =>
                      onChange({
                        cortadoraJabon: {
                          ...project.cortadoraJabon,
                          modoVolumen: 'rectangular',
                          profLiquido: Math.max(0.1, Number(e.target.value) || 0.1),
                        },
                      })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>Volumen proy. (m³)</label>
                  <div className="px-2.5 py-1.5 text-xs bg-amber-50 border border-amber-200 rounded font-mono tabular-nums font-semibold text-slate-900">
                    {fmtNum(calc.cortadoraJabonCalc.volumenProyectadoM3, 2)} m³
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Prof. Mín. (×1,2)</label>
                  <div className="px-2.5 py-1.5 text-xs bg-amber-50 border border-amber-200 rounded font-mono tabular-nums font-semibold text-slate-900">
                    {fmtNum(calc.cortadoraJabonCalc.profMinimaM, 2)} m
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 pt-1">
              <span>
                Q: <strong className="font-mono text-slate-900">{calc.cortadoraJabonCalc.caudalQ} lt/min</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                QMC: <strong className="font-mono text-slate-900">{fmtNum(calc.cortadoraJabonCalc.cmr, 1)} kg</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                R: <strong className="font-mono text-slate-900">{fmtNum(calc.cortadoraJabonCalc.r, 1)} kg/día</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Vol. req.: <strong className="font-mono text-slate-900">{fmtNum(calc.cortadoraJabonCalc.volumenRequeridoM3, 2)} m³</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Limpieza: <strong className="font-mono text-slate-900">cada {Math.max(1, Math.floor(calc.cortadoraJabonCalc.frecuenciaDias))} días</strong>
              </span>
            </div>
          </div>
        </section>
      )}

      {/* PLANTA DE TRATAMIENTO / FOSA SÉPTICA */}
      {isPart && project.tipoTratamiento !== 'ninguno' && (
        <section className="space-y-4 pt-4 border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {project.tipoTratamiento === 'planta_prefabricada'
                ? 'Planta de tratamiento'
                : 'Fosa séptica'}
            </h3>
            <StatusBadge
              ok={calc.tratamiento.cumple}
              labelOk={`Cumple (${fmtNum(calc.tratamiento.volumenUtilDisponibleM3, 2)} ≥ ${fmtNum(calc.tratamiento.volumenUtilNecesarioM3, 2)} m³)`}
              labelFail={`Insuficiente (req. ${fmtNum(calc.tratamiento.volumenUtilNecesarioM3, 2)} m³)`}
            />
          </div>

          <div className="p-4 bg-white border border-slate-200 rounded-md space-y-4">
            <div>
              <label className={labelCls}>Cargar equipo comercial de referencia (opcional)</label>
              <select
                className={textInputCls}
                value=""
                onChange={(e) => {
                  const preset = PRESETS_TRATAMIENTO.find((p) => p.label === e.target.value);
                  if (!preset) return;
                  onChange({
                    tipoTratamiento: preset.tipo,
                    modeloTratamiento: preset.modelo,
                    capacidadTotalTratamientoLitros: preset.capacidadTotalLitros,
                    volumenUtilDisponibleLitros: preset.volumenLitros,
                    sistemaTratamientoDescripcion: preset.descripcion,
                  });
                }}
              >
                <option value="">Seleccionar modelo…</option>
                {PRESETS_TRATAMIENTO.map((p) => (
                  <option key={p.label} value={p.label}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="col-span-2 md:col-span-1">
                <label className={labelCls}>Modelo / nombre</label>
                <input
                  type="text"
                  className={textInputCls}
                  value={project.modeloTratamiento}
                  onChange={(e) => onChange({ modeloTratamiento: e.target.value })}
                />
              </div>
              <div>
                <label className={labelCls}>Cap. total (L)</label>
                <input
                  type="number"
                  min={100}
                  step={100}
                  className={inputCls}
                  value={getCapacidadTotalTratamientoLitros(project)}
                  onChange={(e) =>
                    onChange({
                      capacidadTotalTratamientoLitros: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>Vol. útil (L)</label>
                <input
                  type="number"
                  min={100}
                  step={100}
                  className={inputCls}
                  value={project.volumenUtilDisponibleLitros}
                  onChange={(e) =>
                    onChange({
                      volumenUtilDisponibleLitros: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>
                  Dotación ({dotacionSpec?.rangoTexto || 'L/hab/día'})
                </label>
                <input
                  type="number"
                  min={1}
                  className={inputCls}
                  value={project.dotacion}
                  onChange={(e) =>
                    onChange({ dotacion: Math.max(1, Number(e.target.value) || 1) })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>% Lodos</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  className={inputCls}
                  value={project.porcentajeLodos}
                  onChange={(e) =>
                    onChange({ porcentajeLodos: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 pt-1">
              <span>
                Consumo total: <strong className="font-mono text-slate-900">{fmtInt(calc.tratamiento.consumoTotalLitros)} L</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Lodos ({project.porcentajeLodos}%): <strong className="font-mono text-slate-900">{fmtInt(calc.tratamiento.volumenLodosLitros)} L</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Vol. necesario: <strong className="font-mono text-slate-900">{fmtNum(calc.tratamiento.volumenUtilNecesarioM3, 2)} m³</strong>
              </span>
            </div>
          </div>
        </section>
      )}

      {/* CÁMARA DE CONTACTO */}
      {isPart && project.incluirCamaraContacto && (
        <section className="space-y-3 pt-4 border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Cámara de contacto</h3>
            <StatusBadge
              ok={calc.camaraContacto.cumple}
              labelOk="Cumple volumen mínimo"
              labelFail={`Bajo mínimo (${fmtNum(calc.camaraContacto.volumenMinimoLitros, 1)} L)`}
            />
          </div>

          <div className="p-4 bg-white border border-slate-200 rounded-md grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
            <div>
              <label className={labelCls}>Retención mín. (min)</label>
              <input
                type="number"
                className={inputCls}
                value={project.retencionMinCamaraContacto}
                onChange={(e) =>
                  onChange({
                    retencionMinCamaraContacto: Math.max(1, Number(e.target.value) || 30),
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>Vol. proyectado (L)</label>
              <input
                type="number"
                className={inputCls}
                value={project.volumenProyectadoCamaraContacto}
                onChange={(e) =>
                  onChange({
                    volumenProyectadoCamaraContacto: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
            </div>
            <div className="col-span-2 text-xs text-slate-600 pb-1.5">
              Caudal: <strong className="font-mono text-slate-900">{fmtNum(calc.camaraContacto.volumenMinLitros, 2)} L/min</strong>
              {' · '}
              Vol. mínimo: <strong className="font-mono text-slate-900">{fmtNum(calc.camaraContacto.volumenMinimoLitros, 1)} L</strong>
            </div>
          </div>
        </section>
      )}

      {/* PRUEBA DE INFILTRACIÓN + DREN / POZO */}
      {isPart && project.tipoInfiltracion !== 'ninguno' && (
        <section className="space-y-4 pt-4 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Prueba de infiltración y tabla de absorción
          </h3>

          <div className="p-4 bg-white border border-slate-200 rounded-md space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {project.calicatasMinutos.map((val, idx) => (
                  <div key={idx} className="w-28">
                    <label className={labelCls}>Calicata {idx + 1} (min)</label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        max={60}
                        className={inputCls}
                        value={val}
                        onChange={(e) => {
                          const next = [...project.calicatasMinutos];
                          next[idx] = Math.max(1, Math.min(60, Number(e.target.value) || 1));
                          onChange({ calicatasMinutos: next });
                        }}
                      />
                      {project.calicatasMinutos.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              calicatasMinutos: project.calicatasMinutos.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="text-slate-400 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {project.calicatasMinutos.length < 3 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        calicatasMinutos: [
                          ...project.calicatasMinutos,
                          project.calicatasMinutos[0] || 10,
                        ],
                      })
                    }
                    className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" /> Agregar calicata
                  </button>
                )}
              </div>

              <div className="text-xs text-slate-700">
                Promedio:{' '}
                <strong className="font-mono text-slate-900">
                  {fmtNum(calc.infiltracion.promedioMinutos, 1)} min
                </strong>
                {' · '}
                Dren:{' '}
                <strong className="font-mono text-red-700">
                  {calc.infiltracion.drenFueraRango && !project.tasaManualOverride
                    ? 'Fuera de tabla (>50 min)'
                    : `${calc.infiltracion.tasaDren} L/m²/día`}
                </strong>
                {' · '}
                Pozo:{' '}
                <strong className="font-mono text-slate-900">
                  {calc.infiltracion.tasaPozo} L/m²/día
                </strong>
              </div>
            </div>

            <AbsorptionCurveSvg
              measuredMinutes={calc.infiltracion.promedioMinutos}
              mode={project.tipoInfiltracion}
              compact
            />

            <details className="text-xs text-slate-600">
              <summary className="cursor-pointer font-medium text-slate-700 hover:text-slate-900">
                Ver tabla completa de absorción (1 a 60 minutos)
              </summary>
              <div className="mt-2 grid grid-cols-3 gap-2 max-h-48 overflow-y-auto clean-scroll border border-slate-200 rounded p-2 bg-slate-50 font-mono tabular-nums text-[11px]">
                {[0, 20, 40].map((offset) => (
                  <table key={offset} className="w-full">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-700">
                        <th className="text-left py-0.5">Min</th>
                        <th className="text-right py-0.5">Pozo</th>
                        <th className="text-right py-0.5">Dren</th>
                      </tr>
                    </thead>
                    <tbody>
                      {TABLA_ABSORCION.slice(offset, offset + 20).map((row) => {
                        const isMatch =
                          Math.round(calc.infiltracion.promedioMinutos) === row.minutos;
                        return (
                          <tr
                            key={row.minutos}
                            className={isMatch ? 'bg-red-100 font-bold text-slate-900' : ''}
                          >
                            <td className="py-0.5">{row.minutos}</td>
                            <td className="text-right py-0.5">{row.pozo}</td>
                            <td className="text-right py-0.5">{row.dren ?? '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ))}
              </div>
            </details>
          </div>

          {/* Dren Absorbente */}
          {(project.tipoInfiltracion === 'dren' || project.tipoInfiltracion === 'ambos') && (
            <div className="p-4 bg-white border border-slate-200 rounded-md space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">Dren absorbente</h4>
                <StatusBadge
                  ok={calc.dren.cumple}
                  labelOk={`Cumple (${fmtNum(calc.dren.supProyectada, 1)} ≥ ${calc.dren.supNecesariaRedondeada} m²)`}
                  labelFail={`Falta superficie (req. ${calc.dren.supNecesariaRedondeada} m²)`}
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>Profundidad útil (m)</label>
                  <input
                    type="number"
                    step="0.05"
                    className={inputCls}
                    value={project.profundidadUtilDren}
                    onChange={(e) =>
                      onChange({ profundidadUtilDren: Math.max(0.1, Number(e.target.value) || 0.1) })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>Largo cada dren (m)</label>
                  <input
                    type="number"
                    step="0.5"
                    className={inputCls}
                    value={project.largoCadaDren}
                    onChange={(e) =>
                      onChange({ largoCadaDren: Math.max(0.5, Number(e.target.value) || 0.5) })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>Número de drenes</label>
                  <input
                    type="number"
                    min={1}
                    className={inputCls}
                    value={project.numeroDrenes}
                    onChange={(e) =>
                      onChange({ numeroDrenes: Math.max(1, parseInt(e.target.value || '1', 10)) })
                    }
                  />
                </div>
              </div>
              <div className="text-xs text-slate-600">
                Sup. filtrante por dren (2 caras):{' '}
                <strong className="font-mono text-slate-900">
                  {fmtNum(calc.dren.supPorDren, 2)} m²
                </strong>
                {' · '}Total proyectado:{' '}
                <strong className="font-mono text-slate-900">
                  {fmtNum(calc.dren.supProyectada, 1)} m²
                </strong>
              </div>
            </div>
          )}

          {/* Pozo Absorbente */}
          {(project.tipoInfiltracion === 'pozo' || project.tipoInfiltracion === 'ambos') && (
            <div className="p-4 bg-white border border-slate-200 rounded-md space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">Pozo absorbente</h4>
                <StatusBadge
                  ok={calc.pozo.cumple}
                  labelOk={`Cumple (${fmtNum(calc.pozo.supProyectada, 1)} ≥ ${calc.pozo.supNecesariaRedondeada} m²)`}
                  labelFail={`Falta profundidad (mín. ${fmtNum(calc.pozo.profundidadUtilMin, 2)} m)`}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Diámetro útil pozo (m)</label>
                  <input
                    type="number"
                    step="0.1"
                    className={inputCls}
                    value={project.diametroUtilPozo}
                    onChange={(e) =>
                      onChange({ diametroUtilPozo: Math.max(0.5, Number(e.target.value) || 0.5) })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>Profundidad proyectada (m)</label>
                  <input
                    type="number"
                    step="0.1"
                    className={inputCls}
                    value={project.profundidadProyectadaPozo}
                    onChange={(e) =>
                      onChange({
                        profundidadProyectadaPozo: Math.max(0.5, Number(e.target.value) || 0.5),
                      })
                    }
                  />
                </div>
              </div>
              <div className="text-xs text-slate-600">
                Profundidad útil mínima:{' '}
                <strong className="font-mono text-slate-900">
                  {fmtNum(calc.pozo.profundidadUtilMin, 2)} m
                </strong>
                {' · '}Sup. proyectada:{' '}
                <strong className="font-mono text-slate-900">
                  {fmtNum(calc.pozo.supProyectada, 2)} m²
                </strong>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
