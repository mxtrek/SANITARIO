import React from 'react';
import { Upload, X } from 'lucide-react';
import { DOTACIONES_ANEXO_4 } from '../../lib/normativa';
import type { ProjectData } from '../../lib/types';
import { RedLogoBox } from '../RedLogoBox';

interface StepIdentificacionProps {
  project: ProjectData;
  onChange: (patch: Partial<ProjectData>) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function StepIdentificacion({ project, onChange }: StepIdentificacionProps) {
  const handleInstalacionChange = (id: string) => {
    const spec = DOTACIONES_ANEXO_4.find((d) => d.id === id);
    if (!spec) return;
    const classChanged = spec.claseSugerida !== project.clasePrincipal;
    onChange({
      tipoInstalacionId: spec.id,
      tipoInstalacionTexto: spec.textoGeneralidades,
      etiquetaUsuarios: spec.etiquetaUsuarios,
      dotacion: spec.defaultDotacion,
      clasePrincipal: spec.claseSugerida,
      ...(classChanged ? { artefactosValidados: false, validacionCheckbox: false } : {}),
    });
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoImageDataUrl' | 'firmaImageDataUrl' | 'firmaPropietarioImageDataUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onChange({ [field]: dataUrl });
    } catch {
      // ignore
    }
    e.target.value = '';
  };

  const selectedSpec = DOTACIONES_ANEXO_4.find((d) => d.id === project.tipoInstalacionId);

  const inputCls =
    'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition-colors';
  const labelCls = 'block text-xs font-medium text-slate-700 mb-1.5';

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
          1. Identificación del proyecto
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Completa los datos del propietario, ubicación, destino de la edificación y antecedentes del proyectista para armar la portada, cabecera y bloque de firmas.
        </p>
      </div>

      {/* Propietario y Ubicación */}
      <section className="space-y-4 pt-4 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">Propietario y ubicación</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={labelCls}>Nombre del propietario</label>
            <input
              type="text"
              className={inputCls}
              placeholder="Ej. Oscar Mauricio Opazo Lara"
              value={project.propietario}
              onChange={(e) => onChange({ propietario: e.target.value })}
            />
          </div>

          <div>
            <label className={labelCls}>Identificación / Lote / Rol</label>
            <input
              type="text"
              className={inputCls}
              placeholder="Ej. LOTE 3"
              value={project.identificacionLote}
              onChange={(e) => onChange({ identificacionLote: e.target.value })}
            />
          </div>

          <div>
            <label className={labelCls}>Fecha (Mes y año)</label>
            <input
              type="text"
              className={inputCls}
              placeholder="Ej. MAYO 2026"
              value={project.mesAnio}
              onChange={(e) => onChange({ mesAnio: e.target.value })}
            />
          </div>

          <div className="md:col-span-2">
            <label className={labelCls}>Dirección (Calle y número)</label>
            <input
              type="text"
              className={inputCls}
              placeholder="Ej. Calle Ranco N.° 1527"
              value={project.direccion}
              onChange={(e) => onChange({ direccion: e.target.value })}
            />
          </div>

          <div>
            <label className={labelCls}>Sector / Población / Loteo</label>
            <input
              type="text"
              className={inputCls}
              placeholder="Ej. Los Pinos - Reñaca"
              value={project.sector}
              onChange={(e) => onChange({ sector: e.target.value })}
            />
          </div>

          <div>
            <label className={labelCls}>Comuna</label>
            <input
              type="text"
              className={inputCls}
              placeholder="Ej. Viña del Mar"
              value={project.comuna}
              onChange={(e) => onChange({ comuna: e.target.value })}
            />
          </div>
        </div>
      </section>

      {/* Tipo de Instalación y Usuarios */}
      <section className="space-y-4 pt-4 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">Destino y usuarios</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={labelCls}>Tipo de instalación (RIDAA Anexo N°4 / Res. Exenta SISS N°2244)</label>
            <select
              className={inputCls}
              value={project.tipoInstalacionId}
              onChange={(e) => handleInstalacionChange(e.target.value)}
            >
              {DOTACIONES_ANEXO_4.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label} — {d.rangoTexto} (Clase {d.claseSugerida})
                </option>
              ))}
            </select>
            {selectedSpec?.normaNota && (
              <p className="text-xs text-slate-500 mt-1">
                Referencia: {selectedSpec.normaNota}
              </p>
            )}
          </div>

          <div>
            <label className={labelCls}>Descripción del destino en texto</label>
            <input
              type="text"
              className={inputCls}
              placeholder="Ej. vivienda, oficina, restaurante..."
              value={project.tipoInstalacionTexto}
              onChange={(e) => onChange({ tipoInstalacionTexto: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>N° de usuarios / unid.</label>
              <input
                type="number"
                min={1}
                className={`${inputCls} font-mono tabular-nums`}
                value={project.numeroUsuarios}
                onChange={(e) =>
                  onChange({ numeroUsuarios: Math.max(1, parseInt(e.target.value || '1', 10)) })
                }
              />
            </div>
            <div>
              <label className={labelCls}>Unidad</label>
              <input
                type="text"
                className={inputCls}
                placeholder="PERSONAS"
                value={project.etiquetaUsuarios}
                onChange={(e) => onChange({ etiquetaUsuarios: e.target.value })}
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label className={labelCls}>Material de la red</label>
            <select
              className={inputCls}
              value={project.materialRed}
              onChange={(e) => onChange({ materialRed: e.target.value })}
            >
              <option value="PVC">PVC</option>
              <option value="HDPE">HDPE</option>
              <option value="Polipropileno">Polipropileno (PP)</option>
              <option value="Fierro Fundido">Fierro Fundido</option>
            </select>
          </div>
        </div>
      </section>

      {/* Proyectista y Gráfica del Encabezado */}
      <section className="space-y-4 pt-4 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">Proyectista y formato gráfico</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Nombre proyectista</label>
            <input
              type="text"
              className={inputCls}
              placeholder="Ej. Max Ampuero Simpson"
              value={project.proyectista}
              onChange={(e) => onChange({ proyectista: e.target.value })}
            />
          </div>

          <div>
            <label className={labelCls}>Cargo bajo firma</label>
            <input
              type="text"
              className={inputCls}
              placeholder="PROYECTISTA"
              value={project.proyectistaTitulo}
              onChange={(e) => onChange({ proyectistaTitulo: e.target.value })}
            />
          </div>

          <div>
            <label className={labelCls}>Correo pie de página</label>
            <input
              type="email"
              className={inputCls}
              placeholder="nombre@estudio.cl"
              value={project.proyectistaEmail}
              onChange={(e) => onChange({ proyectistaEmail: e.target.value })}
            />
          </div>

          <div>
            <label className={labelCls}>Teléfono pie de página</label>
            <input
              type="text"
              className={inputCls}
              placeholder="+56 9 0000 0000"
              value={project.proyectistaTelefono}
              onChange={(e) => onChange({ proyectistaTelefono: e.target.value })}
            />
          </div>

          <div className="md:col-span-2">
            <label className={labelCls}>Código de archivo en esquina superior derecha (opcional)</label>
            <input
              type="text"
              className={`${inputCls} font-mono text-xs`}
              placeholder="Ej. ARCH_08/01/2020-IMP_22/04/2019"
              value={project.codigoProyecto}
              onChange={(e) => onChange({ codigoProyecto: e.target.value })}
            />
          </div>

          {/* Logo & Firma */}
          <div className="flex items-start gap-4 pt-1">
            <RedLogoBox
              texto={project.logoTexto}
              imageDataUrl={project.logoImageDataUrl}
              size={52}
            />
            <div className="flex-1 space-y-2">
              <label className={labelCls}>Logo del encabezado</label>
              <input
                type="text"
                maxLength={7}
                className={`${inputCls} text-xs font-mono`}
                placeholder="Iniciales (ej. M|A|S|)"
                value={project.logoTexto}
                onChange={(e) => onChange({ logoTexto: e.target.value })}
              />
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Subir imagen</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e, 'logoImageDataUrl')}
                  />
                </label>
                {project.logoImageDataUrl && (
                  <button
                    type="button"
                    onClick={() => onChange({ logoImageDataUrl: null })}
                    className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline"
                  >
                    <X className="w-3 h-3" /> Quitar
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <div className="space-y-2">
              <label className={labelCls}>Firma digital proyectista (opcional)</label>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{project.firmaImageDataUrl ? 'Cambiar firma' : 'Subir firma (PNG/JPG)'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e, 'firmaImageDataUrl')}
                  />
                </label>
                {project.firmaImageDataUrl && (
                  <button
                    type="button"
                    onClick={() => onChange({ firmaImageDataUrl: null })}
                    className="text-xs text-red-700 hover:underline"
                  >
                    Quitar
                  </button>
                )}
              </div>
              {project.firmaImageDataUrl && (
                <img
                  src={project.firmaImageDataUrl}
                  alt="Firma proyectista cargada"
                  className="h-10 object-contain border border-slate-200 bg-white px-2 py-1 rounded"
                />
              )}
            </div>

            <div className="space-y-2 pt-1 border-t border-slate-100">
              <label className={labelCls}>Firma digital propietario (opcional)</label>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {project.firmaPropietarioImageDataUrl
                      ? 'Cambiar firma'
                      : 'Subir firma (PNG/JPG)'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e, 'firmaPropietarioImageDataUrl')}
                  />
                </label>
                {project.firmaPropietarioImageDataUrl && (
                  <button
                    type="button"
                    onClick={() => onChange({ firmaPropietarioImageDataUrl: null })}
                    className="text-xs text-red-700 hover:underline"
                  >
                    Quitar
                  </button>
                )}
              </div>
              {project.firmaPropietarioImageDataUrl && (
                <img
                  src={project.firmaPropietarioImageDataUrl}
                  alt="Firma propietario cargada"
                  className="h-10 object-contain border border-slate-200 bg-white px-2 py-1 rounded"
                />
              )}
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={project.incluirQR}
                onChange={(e) => onChange({ incluirQR: e.target.checked })}
                className="rounded border-slate-300 accent-slate-900"
              />
              Incluir código QR de contacto (vCard) al final del PDF
            </label>
          </div>
        </div>
      </section>
    </div>
  );
}
