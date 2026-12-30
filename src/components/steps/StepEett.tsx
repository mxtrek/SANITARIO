import {
  buildAutoInfraplastDetail,
  CATALOGO_CAMARAS_INSPECCION,
  CATALOGO_DESGRASADORAS,
  CATALOGO_FILTRO_AGUAS_GRISES,
  CATALOGO_TRATAMIENTO_EETT,
  EETT_CATALOGO_PRESETS,
  resolveEffectiveTratamientoSolucion,
} from '../../lib/eettContent';
import type { EettConfig, ProjectData } from '../../lib/types';

interface StepEettProps {
  project: ProjectData;
  onChange: (patch: Partial<ProjectData>) => void;
}

export function StepEett({ project, onChange }: StepEettProps) {
  const eett = project.eett;
  const isPart = project.tipoSolucion === 'particular';
  const effTrat = resolveEffectiveTratamientoSolucion(project);
  const autoInfraplastPreview = buildAutoInfraplastDetail(project);

  const inputCls =
    'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900';

  const patchEett = (patch: Partial<EettConfig>) => {
    onChange({ eett: { ...eett, ...patch } });
  };

  const applyPreset = (presetId: string) => {
    const preset = EETT_CATALOGO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChange({
      ...(preset.projectHint ?? {}),
      eett: {
        ...eett,
        ...preset.eettPatch,
      },
    });
  };

  const hasDgOrCj =
    (project.incluirDesgrasadoras && project.desgrasadoras.length > 0) ||
    (isPart && project.incluirCortadoraJabon);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
          5. Especificaciones Técnicas (EETT)
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Configura las soluciones constructivas del catálogo para el documento de Especificaciones Técnicas. Los datos generales, elementos, volúmenes y drenes se sincronizan automáticamente desde los pasos anteriores.
        </p>
      </div>

      {/* Catálogo rápido de modelos base */}
      <section className="space-y-3 pt-4 border-t border-slate-200">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Catálogo de configuraciones tipo (modelos base)
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Aplica un paquete constructivo predefinido y luego ajusta cualquier partida de forma individual.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {EETT_CATALOGO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              className="text-left p-3.5 rounded-md border border-slate-200 bg-white hover:border-slate-900 hover:bg-slate-50 transition-colors"
            >
              <div className="text-xs font-semibold text-slate-900 leading-snug">
                {preset.nombre}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">{preset.referencia}</div>
              <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                {preset.descripcion}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Formato general y tuberías (9.1 - 9.3) */}
      <section className="space-y-4 pt-4 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">
          Presentación de normas y tuberías ({project.materialRed || 'PVC'})
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Formato de listado de Normas INN (Secciones 2.1, 2.2 y 8.2)
            </label>
            <select
              className={inputCls}
              value={eett.formatoNormas}
              onChange={(e) =>
                patchEett({ formatoNormas: e.target.value === 'lista' ? 'lista' : 'tabla' })
              }
            >
              <option value="tabla">Tablas con borde (Norma | Descripción)</option>
              <option value="lista">Lista con viñetas (Norma : Descripción)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Tipo / marca de tubería (Sección 9.1)
            </label>
            <input
              type="text"
              className={inputCls}
              value={eett.marcaTuberia}
              onChange={(e) => patchEett({ marcaTuberia: e.target.value })}
              placeholder="Ej. VINILIT sanitario"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Longitud de tira (m)
            </label>
            <input
              type="number"
              min={1}
              max={12}
              step={1}
              className={`${inputCls} font-mono tabular-nums`}
              value={eett.longitudTuboM}
              onChange={(e) => patchEett({ longitudTuboM: Math.max(1, Number(e.target.value) || 6) })}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Tipo de unión
            </label>
            <input
              type="text"
              className={inputCls}
              value={eett.tipoUnionTuberia}
              onChange={(e) => patchEett({ tipoUnionTuberia: e.target.value })}
              placeholder="Ej. uniones cementales / Anger"
            />
          </div>
        </div>
      </section>

      {/* Cámaras de Inspección */}
      {project.incluirCamarasInspeccion && (
        <section className="space-y-3 pt-4 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Cámaras de inspección (especificación constructiva)
          </h3>
          <div className="space-y-2">
            {CATALOGO_CAMARAS_INSPECCION.map((opt) => {
              const active = eett.solucionCamarasInspeccion === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patchEett({ solucionCamarasInspeccion: opt.value })}
                  className={`w-full text-left px-3.5 py-2.5 rounded-md border transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-100 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Cámaras Desgrasadoras y Cortadora de Jabón */}
      {hasDgOrCj && (
        <section className="space-y-3 pt-4 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Cámara desgrasadora y/o cortadora de jabón
          </h3>
          <div className="space-y-2">
            {CATALOGO_DESGRASADORAS.map((opt) => {
              const active = eett.solucionDesgrasadoras === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patchEett({ solucionDesgrasadoras: opt.value })}
                  className={`w-full text-left px-3.5 py-2.5 rounded-md border transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-100 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">{opt.desc}</div>
                </button>
              );
            })}
          </div>

          {eett.solucionDesgrasadoras === 'prefab_infraplast' && (
            <div className="pt-1">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Detalle de estanques prefabricados (opcional — vacío usa cálculo automático)
              </label>
              <textarea
                rows={2}
                className={inputCls}
                value={eett.detalleDesgrasadorasPrefab}
                onChange={(e) => patchEett({ detalleDesgrasadorasPrefab: e.target.value })}
                placeholder={`Automático: ${autoInfraplastPreview}`}
              />
            </div>
          )}
        </section>
      )}

      {/* Aguas grises, Cloración/Decloración y Riego (solo Particular) */}
      {isPart && (
        <section className="space-y-4 pt-4 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Sistemas complementarios (Aguas Grises, Cloración y Riego)
          </h3>

          {/* Aguas grises */}
          <div className="space-y-3 p-3.5 rounded-md border border-slate-200 bg-white">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={eett.incluirAguasGrises}
                onChange={(e) => patchEett({ incluirAguasGrises: e.target.checked })}
                className="mt-0.5 accent-slate-900"
              />
              <div>
                <span className="text-xs font-semibold text-slate-900 block">
                  Incluir sistema de separación y filtro de aguas grises
                </span>
                <span className="text-[11px] text-slate-600">
                  Agrega la partida de Filtro de Aguas Grises y lo declara en Objetivos del Proyecto.
                </span>
              </div>
            </label>

            {eett.incluirAguasGrises && (
              <div className="pl-6 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Modelo de filtro aguas grises
                  </label>
                  <select
                    className={inputCls}
                    value={eett.modeloFiltroAguasGrises}
                    onChange={(e) =>
                      patchEett({
                        modeloFiltroAguasGrises: e.target.value as EettConfig['modeloFiltroAguasGrises'],
                      })
                    }
                  >
                    {CATALOGO_FILTRO_AGUAS_GRISES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                {eett.modeloFiltroAguasGrises === 'personalizado' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nombre / modelo del filtro
                    </label>
                    <input
                      type="text"
                      className={inputCls}
                      value={eett.nombreFiltroAguasGrisesCustom}
                      onChange={(e) =>
                        patchEett({ nombreFiltroAguasGrisesCustom: e.target.value })
                      }
                      placeholder="Ej. Filtro Biológico Modelo X"
                    />
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={eett.incluirEstanqueRiego}
                    onChange={(e) => patchEett({ incluirEstanqueRiego: e.target.checked })}
                    className="accent-slate-900"
                  />
                  Incluir partida Estanque Aguas para Riego
                </label>

                {eett.incluirEstanqueRiego && (
                  <div className="max-w-xs">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Capacidad estanque de riego (litros, 0 = sin especificar)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={eett.capacidadEstanqueRiegoLitros}
                      onChange={(e) =>
                        patchEett({
                          capacidadEstanqueRiegoLitros: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Cámara Cloradora y Decloradora */}
          <div className="space-y-3 p-3.5 rounded-md border border-slate-200 bg-white">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={eett.incluirCloradoraDecloradora}
                onChange={(e) => patchEett({ incluirCloradoraDecloradora: e.target.checked })}
                className="mt-0.5 accent-slate-900"
              />
              <div>
                <span className="text-xs font-semibold text-slate-900 block">
                  Incluir partida Cámara Cloradora y Decloradora
                </span>
                <span className="text-[11px] text-slate-600">
                  Especifica excavación (+30 cm), cama de arena 20 cm y dosificación mensual de tabletas.
                </span>
              </div>
            </label>

            {eett.incluirCloradoraDecloradora && (
              <div className="pl-6 space-y-3">
                <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={eett.incluirDecloracion}
                    onChange={(e) => patchEett({ incluirDecloracion: e.target.checked })}
                    className="accent-slate-900"
                  />
                  Incluir etapa de decloración (Sulfito de Sodio 35%)
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Tabletas hipoclorito 65% / mes
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={eett.cloracionTabletasMes}
                      onChange={(e) =>
                        patchEett({
                          cloracionTabletasMes: Math.max(1, Number(e.target.value) || 5),
                        })
                      }
                    />
                  </div>
                  {eett.incluirDecloracion && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Tabletas sulfito de sodio 35% / mes
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        className={`${inputCls} font-mono tabular-nums`}
                        value={eett.decloracionTabletasMes}
                        onChange={(e) =>
                          patchEett({
                            decloracionTabletasMes: Math.max(1, Number(e.target.value) || 3),
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Sistema de Tratamiento Primario */}
      {isPart && project.tipoTratamiento !== 'ninguno' && (
        <section className="space-y-3 pt-4 border-t border-slate-200">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Especificación de tratamiento primario
            </h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {project.modeloTratamiento || 'Sin modelo'} · {project.volumenUtilDisponibleLitros} L
            </span>
          </div>

          <div className="space-y-2">
            {CATALOGO_TRATAMIENTO_EETT.map((opt) => {
              const active = eett.solucionTratamiento === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patchEett({ solucionTratamiento: opt.value })}
                  className={`w-full text-left px-3.5 py-2.5 rounded-md border transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-100 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">{opt.desc}</div>
                </button>
              );
            })}
          </div>

          {effTrat === 'planta_aquablock' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 p-3.5 rounded-md border border-slate-200 bg-white">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Marca de la planta
                </label>
                <input
                  type="text"
                  className={inputCls}
                  value={eett.plantaMarca}
                  onChange={(e) => patchEett({ plantaMarca: e.target.value })}
                  placeholder="INFRAPLAST"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Dimensiones radier soplador
                </label>
                <input
                  type="text"
                  className={inputCls}
                  value={eett.plantaRadierTexto}
                  onChange={(e) => patchEett({ plantaRadierTexto: e.target.value })}
                  placeholder="0,66 m x 0,51 m y espesor 7 cm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Línea de aire PVC presión (mm)
                </label>
                <input
                  type="number"
                  min={20}
                  max={110}
                  className={`${inputCls} font-mono tabular-nums`}
                  value={eett.plantaLineaAireDiamMm}
                  onChange={(e) =>
                    patchEett({ plantaLineaAireDiamMm: Math.max(20, Number(e.target.value) || 40) })
                  }
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Requerimientos eléctricos
                </label>
                <input
                  type="text"
                  className={inputCls}
                  value={eett.plantaRequerimientoElectrico}
                  onChange={(e) => patchEett({ plantaRequerimientoElectrico: e.target.value })}
                  placeholder="50 Hz, 220 V, 1,0 A y 0,25 kW/hr"
                />
              </div>
            </div>
          )}
        </section>
      )}

      {/* Ventilaciones, Drenes y Pruebas */}
      <section className="space-y-4 pt-4 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">
          Ventilaciones, disposición final y pruebas (Sección 10)
        </h3>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={eett.incluirVentilaciones}
                onChange={(e) => patchEett({ incluirVentilaciones: e.target.checked })}
                className="accent-slate-900"
              />
              Incluir partida Ventilaciones PVC (doble codo + malla mosquitera)
            </label>

            {eett.incluirVentilaciones && (
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <span>Altura sobre techumbre (m):</span>
                <input
                  type="number"
                  min={0.3}
                  max={2.0}
                  step={0.1}
                  className="w-20 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded"
                  value={eett.alturaVentilacionTechumbreM}
                  onChange={(e) =>
                    patchEett({
                      alturaVentilacionTechumbreM: Math.max(0.3, Number(e.target.value) || 0.6),
                    })
                  }
                />
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={eett.incluirPruebaBolaLuz}
              onChange={(e) => patchEett({ incluirPruebaBolaLuz: e.target.checked })}
              className="accent-slate-900"
            />
            Agregar pruebas de bola, luz y humo a la Sección 10 (además de 1ª y 2ª prueba hidráulica)
          </label>

          {isPart && (project.tipoInfiltracion === 'dren' || project.tipoInfiltracion === 'ambos') && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Texto adicional para partida Drenes Absorbentes (opcional)
              </label>
              <input
                type="text"
                className={inputCls}
                value={eett.textoDrenExtra}
                onChange={(e) => patchEett({ textoDrenExtra: e.target.value })}
                placeholder="Ej. Tubería corrugada perforada Ø 110 mm envuelta en geotextil de 150 g/m²."
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Observaciones o partidas adicionales al final de las EETT (opcional, una por línea)
            </label>
            <textarea
              rows={2}
              className={inputCls}
              value={eett.notasAdicionalesEett}
              onChange={(e) => patchEett({ notasAdicionalesEett: e.target.value })}
              placeholder="Ej. El contratista deberá entregar certificado de recepción sanitaria al término de las obras."
            />
          </div>
        </div>
      </section>
    </div>
  );
}
