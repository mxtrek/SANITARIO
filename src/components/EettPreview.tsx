import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { getDocFontSpec } from '../lib/docFonts';
import { buildEettDocument, type EettBlock } from '../lib/eettContent';
import type { ProjectData } from '../lib/types';
import { RedLogoBox } from './RedLogoBox';

interface EettPreviewProps {
  project: ProjectData;
  zoom?: number;
}

function buildVCard(project: ProjectData): string {
  const parts = (project.proyectista || 'PROYECTISTA').trim().split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0];
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${last};${first};;;`,
    `FN:${project.proyectista || 'Proyectista'}`,
    `TITLE:${project.proyectistaTitulo || 'Proyectista Sanitario'}`,
    project.proyectistaTelefono ? `TEL;TYPE=CELL:${project.proyectistaTelefono}` : '',
    project.proyectistaEmail ? `EMAIL:${project.proyectistaEmail}` : '',
    'END:VCARD',
  ]
    .filter(Boolean)
    .join('\n');
}

function estimateTableRowPx(row: string[], borderless: boolean): number {
  const descLen = row[1]?.length ?? 20;
  const chars = borderless ? 76 : 64;
  const lines = Math.max(1, Math.ceil(descLen / chars));
  return borderless ? Math.max(15, lines * 13.5 + 2.5) : Math.max(20, lines * 14.5 + 6);
}

function estimateBlockHeightPx(block: EettBlock): number {
  const charsPerLine = 96;
  const lineH = 15.2;

  switch (block.type) {
    case 'sectionHeading':
      return 24;
    case 'subHeading':
      return 21;
    case 'plainHeading':
      return 20;
    case 'paragraph': {
      const len = block.runs.reduce((acc, r) => acc + r.text.length, 0);
      const lines = Math.max(1, Math.ceil(len / charsPerLine));
      return lines * lineH + 7;
    }
    case 'bullets': {
      return (
        block.items.reduce(
          (sum, item) => sum + Math.max(1, Math.ceil(item.length / (charsPerLine - 6))) * lineH + 2,
          0
        ) + 6
      );
    }
    case 'letterList': {
      let h = 4;
      for (const it of block.items) {
        h += Math.max(1, Math.ceil(it.text.length / (charsPerLine - 8))) * lineH + 4;
        if (it.subBullets) {
          for (const sb of it.subBullets) {
            h += Math.max(1, Math.ceil(sb.length / (charsPerLine - 12))) * lineH + 2;
          }
        }
        if (it.tableAfter) {
          h += 24 + it.tableAfter.rows.length * 20 + (it.tableAfter.captionAfter ? 18 : 0) + 8;
        }
      }
      return h;
    }
    case 'table': {
      const borderless = Boolean(block.borderless);
      let rowH = block.hideHeader ? 0 : borderless ? 17 : 22;
      for (const row of block.rows) {
        rowH += estimateTableRowPx(row, borderless);
      }
      return rowH + (borderless ? 6 : 10);
    }
  }
}

function isHeadingBlock(block: EettBlock): boolean {
  return (
    block.type === 'sectionHeading' ||
    block.type === 'subHeading' ||
    block.type === 'plainHeading'
  );
}

/**
 * Splits oversized letterList blocks (like 8.5 which has a..j) into smaller chunks so pages stay balanced
 */
function expandSplittableBlocks(blocks: EettBlock[]): EettBlock[] {
  const out: EettBlock[] = [];
  for (const b of blocks) {
    if (b.type === 'letterList' && b.items.length > 4) {
      for (const item of b.items) {
        if (item.subBullets && item.subBullets.length > 6) {
          // Split long bullet group (e.g. 8.5.c) into 2 chunks cleanly
          const mid = Math.ceil(item.subBullets.length / 2);
          out.push({
            type: 'letterList',
            items: [
              {
                letter: item.letter,
                text: item.text,
                subBullets: item.subBullets.slice(0, mid),
              },
            ],
          });
          out.push({
            type: 'bullets',
            items: item.subBullets.slice(mid),
            indent: 2,
          });
        } else {
          out.push({ type: 'letterList', items: [item] });
        }
      }
    } else {
      out.push(b);
    }
  }
  return out;
}

function renderEettBlock(block: EettBlock, idx: number, compact = false): React.ReactNode {
  const textCls = compact
    ? 'text-[11px] leading-[1.4] text-justify'
    : 'text-[11.5px] leading-[1.45] text-justify';

  switch (block.type) {
    case 'sectionHeading':
      return (
        <div key={idx} className="pt-2.5 pb-0.5 flex items-baseline gap-4 font-bold text-[11.5px] text-black">
          <span className="w-7 shrink-0">{block.number}</span>
          <span>{block.title}</span>
        </div>
      );
    case 'subHeading':
      return (
        <div key={idx} className="pt-2 pb-0.5 flex items-baseline gap-4 font-bold text-[11.5px] text-black">
          <span className="w-7 shrink-0">{block.number}</span>
          <span>{block.title}</span>
        </div>
      );
    case 'plainHeading':
      return (
        <div key={idx} className="pt-1.5 pb-0.5 font-bold text-[11.5px] text-black">
          {block.title}
        </div>
      );
    case 'paragraph':
      return (
        <p key={idx} className={textCls}>
          {block.runs.map((r, ri) =>
            r.bold ? (
              <strong key={ri}>{r.text}</strong>
            ) : (
              <React.Fragment key={ri}>{r.text}</React.Fragment>
            )
          )}
        </p>
      );
    case 'bullets': {
      const padLeft = block.indent === 2 ? 'pl-14' : 'pl-8';
      return (
        <ul key={idx} className={`${padLeft} list-disc space-y-0.5 ${textCls}`}>
          {block.items.map((item, bi) => (
            <li key={bi}>{item}</li>
          ))}
        </ul>
      );
    }
    case 'letterList':
      return (
        <div key={idx} className={`pl-6 space-y-1.5 ${textCls}`}>
          {block.items.map((item, li) => (
            <div key={li} className="space-y-1">
              <div className="flex items-start gap-2.5">
                <span className="w-5 shrink-0">{item.letter}</span>
                <div className="flex-1">{item.text}</div>
              </div>
              {item.subBullets && item.subBullets.length > 0 && (
                <ul className="pl-11 list-disc space-y-0.5">
                  {item.subBullets.map((sb, sbi) => (
                    <li key={sbi}>{sb}</li>
                  ))}
                </ul>
              )}
              {item.tableAfter && (
                <div className="pt-1.5 pb-1 flex flex-col items-center">
                  <table className="w-[360px] border-collapse border border-black text-[11px] bg-white">
                    <thead>
                      <tr>
                        {item.tableAfter.headers.map((h, hi) => (
                          <th
                            key={hi}
                            className="border border-black px-2 py-1 text-center font-bold bg-white"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {item.tableAfter.rows.map((r, ri) => (
                        <tr key={ri}>
                          {r.map((cell, ci) => (
                            <td
                              key={ci}
                              className="border border-black px-2 py-1 text-center bg-white tabular-nums"
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {item.tableAfter.captionAfter && (
                    <p className="text-[11px] mt-1.5 self-start pl-7">
                      {item.tableAfter.captionAfter}
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      );
    case 'table': {
      const tableW = block.compactWidth ? 'w-[440px] mx-auto' : 'w-full';
      if (block.borderless) {
        return (
          <div key={idx} className="py-0.5">
            <table className={`${tableW} border-collapse text-[10.5px] leading-[1.28] bg-white`}>
              {!block.hideHeader && (
                <thead>
                  <tr>
                    {block.headers.map((h, hi) => (
                      <th
                        key={hi}
                        style={
                          block.colWidths?.[hi] ? { width: `${block.colWidths[hi]}%` } : undefined
                        }
                        className="pr-2 pl-0 pt-0.5 pb-1 font-bold text-left bg-white"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {block.rows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        style={
                          block.colWidths?.[ci] ? { width: `${block.colWidths[ci]}%` } : undefined
                        }
                        className="pr-2 pl-0 py-[1.5px] bg-white align-top text-left"
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }

      return (
        <div key={idx} className="py-1">
          <table
            className={`${tableW} border-collapse border border-black ${
              compact ? 'text-[10px]' : 'text-[10.5px]'
            } bg-white`}
          >
            <thead>
              <tr>
                {block.headers.map((h, hi) => (
                  <th
                    key={hi}
                    style={
                      block.colWidths?.[hi] ? { width: `${block.colWidths[hi]}%` } : undefined
                    }
                    className={`border border-black px-2 py-1 font-bold bg-white ${
                      block.centerAll ? 'text-center' : 'text-left'
                    }`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className={`border border-black px-2 py-0.5 bg-white align-top ${
                        block.centerAll ? 'text-center tabular-nums' : 'text-left'
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
  }
}

export function EettPreview({ project, zoom = 0.72 }: EettPreviewProps) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const docModel = buildEettDocument(project);

  useEffect(() => {
    let active = true;
    if (!project.incluirQR) {
      setQrUrl(null);
      return;
    }
    QRCode.toDataURL(buildVCard(project), { margin: 1, width: 200 })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl(null);
      });
    return () => {
      active = false;
    };
  }, [
    project.incluirQR,
    project.proyectista,
    project.proyectistaTitulo,
    project.proyectistaEmail,
    project.proyectistaTelefono,
  ]);

  const isA4 = project.formatoPapel === 'a4';
  const fontSpec = getDocFontSpec(project.tipografia);
  const pageCapacity = isA4 ? 875 : 805;
  const coverOverhead = 32 + docModel.coverLines.length * 15.5 + 12;
  const signatureHeight = project.incluirQR ? 205 : 110;

  const flatBlocks = expandSplittableBlocks(docModel.blocks);

  // Pack blocks into balanced pages without orphan headings or wasted blank gaps
  const pagesData: Array<{
    isFirst: boolean;
    blocks: EettBlock[];
    hasSignatures?: boolean;
    compact?: boolean;
  }> = [];

  let curBlocks: EettBlock[] = [];
  let curUsed = coverOverhead;
  let isFirstPage = true;

  const pushPage = (hasSignatures = false, compact = false) => {
    pagesData.push({
      isFirst: isFirstPage,
      blocks: curBlocks,
      hasSignatures,
      compact,
    });
    isFirstPage = false;
    curBlocks = [];
    curUsed = 0;
  };

  for (let i = 0; i < flatBlocks.length; i++) {
    const b = flatBlocks[i];
    const h = estimateBlockHeightPx(b);

    // Split long borderless norms tables cleanly across pages instead of leaving blank space
    if (b.type === 'table' && b.borderless && curBlocks.length > 0 && curUsed + h > pageCapacity) {
      let remaining = pageCapacity - curUsed;
      let startRow = 0;
      let firstChunk = true;

      // If not even header + 2 rows fit, move entire table to next page
      const minFit = 17 + estimateTableRowPx(b.rows[0] ?? [], true) + estimateTableRowPx(b.rows[1] ?? [], true);
      if (remaining < minFit) {
        pushPage(false, curUsed > pageCapacity * 0.96);
        remaining = pageCapacity;
      }

      while (startRow < b.rows.length) {
        let chunkH = firstChunk ? 17 : 4;
        let endRow = startRow;
        while (endRow < b.rows.length) {
          const rh = estimateTableRowPx(b.rows[endRow], true);
          if (endRow > startRow && chunkH + rh > remaining) break;
          chunkH += rh;
          endRow++;
        }

        curBlocks.push({
          ...b,
          rows: b.rows.slice(startRow, endRow),
          hideHeader: !firstChunk,
        });
        curUsed += chunkH + 4;
        startRow = endRow;
        firstChunk = false;

        if (startRow < b.rows.length) {
          pushPage(false, false);
          remaining = pageCapacity;
        }
      }
      continue;
    }

    // Keep heading glued to the next content block so no heading is stranded at bottom
    let lookAheadH = h;
    if (isHeadingBlock(b) && i + 1 < flatBlocks.length) {
      const next = flatBlocks[i + 1];
      lookAheadH += Math.min(68, estimateBlockHeightPx(next));
      if (isHeadingBlock(next) && i + 2 < flatBlocks.length) {
        lookAheadH += Math.min(54, estimateBlockHeightPx(flatBlocks[i + 2]));
      }
    }

    if (curBlocks.length > 0 && curUsed + lookAheadH > pageCapacity) {
      // Allow mild compaction (~8%) if it prevents a tiny orphan
      if (curUsed + lookAheadH <= pageCapacity * 1.08 && !isHeadingBlock(b)) {
        curBlocks.push(b);
        curUsed += h * 0.9;
      } else {
        pushPage(false, curUsed > pageCapacity * 0.96);
        curBlocks.push(b);
        curUsed += h;
      }
    } else {
      curBlocks.push(b);
      curUsed += h;
    }
  }

  // Place signatures on current page if they fit (with up to 12% compaction allowance)
  if (curUsed + signatureHeight <= pageCapacity * 1.12) {
    pushPage(true, curUsed + signatureHeight > pageCapacity);
  } else {
    if (curBlocks.length > 0) {
      pushPage(false, curUsed > pageCapacity * 0.96);
    }
    pushPage(true, false);
  }

  const totalPages = pagesData.length;
  const lineaDir = [project.identificacionLote, project.direccion, project.sector]
    .filter((s) => s && s.trim())
    .join(', ')
    .toUpperCase();

  return (
    <div
      style={{
        transform: `scale(${zoom})`,
        transformOrigin: 'top center',
        width: isA4 ? '794px' : '816px',
        margin: '0 auto',
      }}
      className="space-y-6 pb-10"
    >
      {pagesData.map((pg, pageIdx) => (
        <div
          key={pageIdx}
          style={{
            width: isA4 ? '794px' : '816px',
            minHeight: isA4 ? '1123px' : '1056px',
            fontFamily: fontSpec.cssFamily,
          }}
          className="pdf-paper mx-auto flex flex-col justify-between pl-[110px] pr-[72px] py-[44px] text-[12px]"
        >
          {/* Header identical to Memoria */}
          <div className="flex items-start justify-between gap-6 mb-8">
            <RedLogoBox
              texto={project.logoTexto}
              imageDataUrl={project.logoImageDataUrl}
              size={62}
            />
            <div className="text-right leading-[1.25] text-black">
              {project.codigoProyecto.trim() && (
                <div className="text-[10px]">{project.codigoProyecto.trim()}</div>
              )}
              <div className="text-[11.5px] font-bold">{docModel.headerTitle}</div>
              {lineaDir && <div className="text-[10px]">{lineaDir}</div>}
              {project.comuna.trim() && (
                <div className="text-[10px]">
                  COMUNA DE {project.comuna.trim().toUpperCase()}
                </div>
              )}
            </div>
          </div>

          {/* Body */}
          <div className={`flex-1 ${pg.compact ? 'space-y-1' : 'space-y-1.5'}`}>
            {pg.isFirst && (
              <>
                <div className="mb-2">
                  <h1 className="text-[13.5px] font-bold underline underline-offset-2 tracking-tight">
                    {docModel.docTitle}
                  </h1>
                </div>
                <div className="flex justify-end mb-2.5">
                  <div className="w-[46%] text-[11.5px] leading-[1.3] text-black">
                    {docModel.coverLines.map((line, li) => (
                      <div key={li} className={li === 0 ? 'font-bold text-[12px]' : ''}>
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {pg.blocks.map((b, bi) => renderEettBlock(b, bi, pg.compact))}

            {pg.hasSignatures && (
              <div className="pt-8 space-y-5">
                {project.codigoProyecto.trim() && (
                  <div className="text-[9.5px] font-bold text-black">
                    {project.codigoProyecto.trim()}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-12 items-end pt-3">
                  <div className="text-center">
                    <div className="h-[54px] flex items-end justify-center mb-1">
                      {project.firmaImageDataUrl ? (
                        <img
                          src={project.firmaImageDataUrl}
                          alt="Firma proyectista"
                          className="max-h-[50px] max-w-[170px] object-contain"
                        />
                      ) : (
                        <div className="w-40 border-b border-black/40 mb-1" />
                      )}
                    </div>
                    <div className="text-[11.5px] font-bold uppercase">
                      {project.proyectista || 'PROYECTISTA'}
                    </div>
                    <div className="text-[11px] font-bold uppercase">
                      {project.proyectistaTitulo || 'PROYECTISTA'}
                    </div>
                  </div>

                  <div className="text-center">
                    <div className="h-[54px] flex items-end justify-center mb-1">
                      {project.firmaPropietarioImageDataUrl ? (
                        <img
                          src={project.firmaPropietarioImageDataUrl}
                          alt="Firma propietario"
                          className="max-h-[50px] max-w-[170px] object-contain"
                        />
                      ) : (
                        <div className="w-40 border-b border-black/40 mb-1" />
                      )}
                    </div>
                    <div className="text-[11.5px] font-bold uppercase">
                      {project.propietario || 'PROPIETARIO'}
                    </div>
                    <div className="text-[11px] font-bold uppercase">PROPIETARIO</div>
                  </div>
                </div>

                {project.incluirQR && qrUrl && (
                  <div className="flex justify-end pt-1">
                    <div className="text-center">
                      <div className="text-[10.5px] italic mb-1">Datos de contacto</div>
                      <img
                        src={qrUrl}
                        alt="Código QR contacto"
                        className="w-[82px] h-[82px] mx-auto"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer identical to Memoria */}
          <div className="mt-8 pt-2">
            <div className="text-right text-[11px] mb-1 tabular-nums">
              {pageIdx + 1}/{totalPages}
            </div>
            <div className="text-center text-[11px]">
              {project.proyectistaEmail.trim() && (
                <span className="text-[#0000ee] underline">
                  {project.proyectistaEmail.trim()}
                </span>
              )}
              {project.proyectistaEmail.trim() && project.proyectistaTelefono.trim() && ' - '}
              {project.proyectistaTelefono.trim() && (
                <span>{project.proyectistaTelefono.trim()}</span>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
