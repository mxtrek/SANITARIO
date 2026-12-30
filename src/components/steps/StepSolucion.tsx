import { CAMARAS_NCH2702 } from '../../lib/normativa';
import type {
  ProjectData,
  TipoInfiltracion,
  TipoSolucion,
  TipoTratamiento,
} from '../../lib/types';

interface StepSolucionProps {
  project: ProjectData;
  onChange: (patch: Partial<ProjectData>) => void;
}

export function StepSolucion({ project, onChange }: StepSolucionProps) {
  const isPart = project.tipoSolucion === 'particular';
  const inputCls =
    'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900';

  const setTipoSolucion = (tipoSolucion: TipoSolucion) => {
    onChange({
      tipoSolucion,
      ...(tipoSolucion === 'publica'
        ? {
            incluirCortadoraJabon: false,
            tipoTratamiento: 'ninguno' as TipoTratamiento,
            incluirCamaraContacto: false,
            tipoInfiltracion: 'ninguno' as TipoInfiltracion,
          }
        : {
            tipoTratamiento:
              project.tipoTratamiento === 'ninguno' ? 'fosa_prefabricada' : project.tipoTratamiento,
            tipoInfiltracion:
              project.tipoInfiltracion === 'ninguno' ? 'dren' : project.tipoInfiltracion,
          }),
    });
  };

  const nchInfo = CAMARAS_NCH2702[project.tipoCamaraInspeccion][project.profundidadMaxCamara];

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
          2. Elementos del sistema
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Indica si el proyecto corresponde a una solución particular o conexión a red pública, y selecciona exactamente qué cámaras y sistemas se incluirán en la memoria.
        </p>
      </div>

      {/* Particular vs Pública */}
      <section className="space-y-3 pt-4 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">Modalidad de evacuación</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTipoSolucion('particular')}
            className={`text-left p-4 rounded-md border transition-colors ${
              isPart
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
            }`}
          >
            <div className="text-sm font-semibold">Solución Particular de Alcantarillado</div>
            <div
              className={`text-xs mt-1 leading-relaxed ${
                isPart ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              Fosa séptica o planta de tratamiento, cámara de contacto, drenes o pozo absorbente.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTipoSolucion('publica')}
            className={`text-left p-4 rounded-md border transition-colors ${
              !isPart
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
            }`}
          >
            <div className="text-sm font-semibold">Conexión a Red Pública (Unión Domiciliaria)</div>
            <div
              className={`text-xs mt-1 leading-relaxed ${
                !isPart ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              Empalme directo a colector público con red intradomiciliaria y cámaras de inspección.
            </div>
          </button>
        </div>

        {!isPart && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Empresa sanitaria
              </label>
              <input
                type="text"
                className={inputCls}
                placeholder="Ej. ESVAL S.A., Aguas Andinas..."
                value={project.empresaSanitaria}
                onChange={(e) => onChange({ empresaSanitaria: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Diámetro unión domiciliaria (mm)
              </label>
              <select
                className={`${inputCls} font-mono`}
                value={project.diametroUnionDomiciliaria}
                onChange={(e) =>
                  onChange({ diametroUnionDomiciliaria: Number(e.target.value) })
                }
              >
                <option value={100}>100 mm</option>
                <option value={110}>110 mm</option>
                <option value={160}>160 mm</option>
              </select>
            </div>
          </div>
        )}
      </section>

      {/* Cámaras de inspección NCh2702 */}
      <section className="space-y-3 pt-4 border-t border-slate-200">
        <div className="flex items-start justify-between gap-4">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={project.incluirCamarasInspeccion}
              onChange={(e) => onChange({ incluirCamarasInspeccion: e.target.checked })}
              className="mt-1 accent-slate-900"
            />
            <div>
              <span className="text-sm font-semibold text-slate-900 block">
                Cámaras de inspección domiciliarias (NCh2702.Of2002)
              </span>
              <span className="text-xs text-slate-600">
                Incluye sección técnica y dimensiones reglamentarias según geometría y profundidad.
              </span>
            </div>
          </label>
        </div>

        {project.incluirCamarasInspeccion && (
          <div className="pl-6 grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Geometría</label>
              <select
                className={inputCls}
                value={project.tipoCamaraInspeccion}
                onChange={(e) =>
                  onChange({
                    tipoCamaraInspeccion:
                      e.target.value === 'circular' ? 'circular' : 'rectangular',
                  })
                }
              >
                <option value="rectangular">Rectangular (Tabla 3)</option>
                <option value="circular">Circular (Tabla 2)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Profundidad máxima
              </label>
              <select
                className={inputCls}
                value={project.profundidadMaxCamara}
                onChange={(e) =>
                  onChange({
                    profundidadMaxCamara: e.target.value as 'hasta_1' | '1_a_2' | 'mayor_2',
                  })
                }
              >
                <option value="hasta_1">Hasta 1,0 m</option>
                <option value="1_a_2">Entre 1,0 y 2,0 m</option>
                <option value="mayor_2">Mayor de 2,0 m</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.camarasPrefabs}
                  onChange={(e) =>
                    onChange({
                      camarasPrefabs: e.target.checked,
                      eett: {
                        ...project.eett,
                        solucionCamarasInspeccion: e.target.checked
                          ? 'prefab_hormigon'
                          : 'in_situ',
                      },
                    })
                  }
                  className="accent-slate-900"
                />
                Prefabricadas
              </label>
            </div>
            <p className="md:col-span-3 text-xs text-slate-600">
              Dimensión NCh2702 resultante: <strong className="font-mono">{nchInfo.texto}</strong>.
            </p>
          </div>
        )}
      </section>

      {/* Pretratamiento */}
      <section className="space-y-4 pt-4 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">Cámaras de pretratamiento (Esval OC-03)</h3>

        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={project.incluirDesgrasadoras}
            onChange={(e) => onChange({ incluirDesgrasadoras: e.target.checked })}
            className="mt-1 accent-slate-900"
          />
          <div>
            <span className="text-sm font-medium text-slate-900 block">
              Cámaras desgrasadoras (cocina, quincho, restaurante)
            </span>
            <span className="text-xs text-slate-600">
              Puedes configurar una o más cámaras en el paso de cálculos.
            </span>
          </div>
        </label>

        {isPart && (
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={project.incluirCortadoraJabon}
              onChange={(e) => onChange({ incluirCortadoraJabon: e.target.checked })}
              className="mt-1 accent-slate-900"
            />
            <div>
              <span className="text-sm font-medium text-slate-900 block">
                Cámara cortadora de jabón (loggia / lavadero / lavadora)
              </span>
              <span className="text-xs text-slate-600">
                Retiene grasas y detergentes provenientes del sector de lavado.
              </span>
            </div>
          </label>
        )}
      </section>

      {/* Tratamiento e Infiltración (solo Particular) */}
      {isPart && (
        <>
          <section className="space-y-3 pt-4 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Sistema de tratamiento primario</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    value: 'planta_prefabricada',
                    label: 'Planta de tratamiento prefabricada',
                    desc: 'Ej. Aquablock 10 / lodos activados',
                  },
                  {
                    value: 'fosa_prefabricada',
                    label: 'Fosa séptica prefabricada',
                    desc: 'PEAD o PRFV horizontal',
                  },
                  {
                    value: 'fosa_obra',
                    label: 'Fosa séptica in situ',
                    desc: 'Hormigón armado o albañilería',
                  },
                  {
                    value: 'ninguno',
                    label: 'Sin fosa ni planta',
                    desc: 'Omitir esta sección',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ tipoTratamiento: opt.value })}
                  className={`text-left px-3.5 py-2.5 rounded-md border transition-colors ${
                    project.tipoTratamiento === opt.value
                      ? 'border-slate-900 bg-slate-100 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-medium">{opt.label}</div>
                  <div className="text-xs text-slate-500">{opt.desc}</div>
                </button>
              ))}
            </div>

            <label className="flex items-start gap-2.5 pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={project.incluirCamaraContacto}
                onChange={(e) =>
                  onChange({
                    incluirCamaraContacto: e.target.checked,
                    eett: {
                      ...project.eett,
                      incluirCloradoraDecloradora: e.target.checked,
                    },
                  })
                }
                className="mt-1 accent-slate-900"
              />
              <div>
                <span className="text-sm font-medium text-slate-900 block">
                  Cámara de contacto (desinfección / cloración)
                </span>
                <span className="text-xs text-slate-600">
                  Tiempo de retención mínimo 30 min para el 100% de la dotación.
                </span>
              </div>
            </label>
          </section>

          <section className="space-y-3 pt-4 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              Disposición final e infiltración en terreno
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    value: 'dren',
                    label: 'Dren absorbente',
                    desc: 'Incluye prueba de infiltración y zanjas filtrantes',
                  },
                  {
                    value: 'pozo',
                    label: 'Pozo absorbente',
                    desc: 'Incluye prueba de infiltración y pozo vertical',
                  },
                  {
                    value: 'ambos',
                    label: 'Drenes y pozo absorbente',
                    desc: 'Dimensiona ambos sistemas combinados',
                  },
                  {
                    value: 'ninguno',
                    label: 'Sin infiltración',
                    desc: 'Omitir prueba e infiltración',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ tipoInfiltracion: opt.value })}
                  className={`text-left px-3.5 py-2.5 rounded-md border transition-colors ${
                    project.tipoInfiltracion === opt.value
                      ? 'border-slate-900 bg-slate-100 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-medium">{opt.label}</div>
                  <div className="text-xs text-slate-500">{opt.desc}</div>
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      {/* Opciones Tabla 3 */}
      <section className="pt-4 border-t border-slate-200">
        <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={project.incluirTabla3CuatroPorCiento}
            onChange={(e) => onChange({ incluirTabla3CuatroPorCiento: e.target.checked })}
            className="accent-slate-900"
          />
          Incluir columna de pendiente <span className="font-mono">i = 4%</span> en Tabla N°3 (Anexo N°6-B RIDAA)
        </label>
      </section>
    </div>
  );
}
