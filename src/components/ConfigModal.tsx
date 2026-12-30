import { useEffect } from 'react';
import { Check, FileText, Settings, Type, X } from 'lucide-react';
import { DOC_FONTS } from '../lib/docFonts';
import type { FormatoPapel, ProjectData, TipografiaDoc } from '../lib/types';

interface ConfigModalProps {
  open: boolean;
  formatoPapel: FormatoPapel;
  tipografia: TipografiaDoc;
  onChange: (patch: Partial<ProjectData>) => void;
  onClose: () => void;
}

const PAPER_OPTIONS: Array<{
  id: FormatoPapel;
  label: string;
  dimensions: string;
}> = [
  { id: 'letter', label: 'Carta (Letter)', dimensions: '215,9 × 279,4 mm' },
  { id: 'a4', label: 'A4', dimensions: '210 × 297 mm' },
];

export function ConfigModal({
  open,
  formatoPapel,
  tipografia,
  onChange,
  onClose,
}: ConfigModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="config-modal-title"
        className="w-full max-w-lg rounded-lg bg-white border border-slate-200 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-slate-700" />
            <h2 id="config-modal-title" className="text-sm font-semibold text-slate-900">
              Configuración del documento
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración"
            className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-6">
          {/* Tamaño de hoja */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>Tamaño de hoja</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {PAPER_OPTIONS.map((opt) => {
                const selected = formatoPapel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ formatoPapel: opt.id })}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-md border text-left transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div
                        className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                          selected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {opt.dimensions}
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tipografía */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Type className="w-3.5 h-3.5 text-slate-500" />
                <span>Tipografía de la memoria</span>
              </div>
              <span className="text-[11px] text-slate-500">Vista previa, PDF y Word</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DOC_FONTS.map((font) => {
                const selected = tipografia === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => onChange({ tipografia: font.id })}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-md border text-left transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div
                        className="text-sm font-semibold truncate"
                        style={{ fontFamily: font.cssFamily }}
                      >
                        {font.label}
                      </div>
                      <div
                        className={`text-[11px] truncate mt-0.5 ${
                          selected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {font.subtitle}
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">
              Para <strong>Narrow</strong>, tanto la vista previa como los PDF (Memoria y EETT) incrustan directamente la fuente TrueType <strong>Archivo Narrow</strong> desde el proyecto.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
