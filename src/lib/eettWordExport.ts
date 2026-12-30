import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
} from 'docx';
import QRCode from 'qrcode';
import { getDocFontSpec } from './docFonts';
import { buildEettDocument, type EettBlock } from './eettContent';
import { fitSizeContain, getDataUrlDimensions } from './imageFit';
import type { ProjectData } from './types';

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '000000',
};

const ALL_GRID_BORDERS = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
  insideHorizontal: THIN_BORDER,
  insideVertical: THIN_BORDER,
};

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
};

const NO_TABLE_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

const CELL_MARGINS = {
  top: 40,
  bottom: 40,
  left: 80,
  right: 80,
};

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

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function normalizeImageToPngBytes(dataUrl: string): Promise<Uint8Array | null> {
  if (!dataUrl) return null;
  if (dataUrl.startsWith('data:image/png;base64,')) {
    try {
      return dataUrlToUint8Array(dataUrl);
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 240;
        canvas.height = img.naturalHeight || 240;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve(dataUrlToUint8Array(canvas.toDataURL('image/png')));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function renderRedLogoPng(logoText: string, fontFamily: string): Uint8Array {
  const size = 240;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#282828';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, size - 5, size - 5);

  const pad = 14;
  ctx.fillStyle = '#C81014';
  ctx.fillRect(pad, pad, size - pad * 2, size - pad * 2);

  const display = (logoText || 'M|A|S|').trim().slice(0, 7);
  const fontSize = display.length <= 4 ? 64 : display.length <= 6 ? 52 : 42;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold ${fontSize}px ${fontFamily}, Arial, Helvetica, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(display, size / 2, size / 2 + 2);

  return dataUrlToUint8Array(canvas.toDataURL('image/png'));
}

export async function generateEettWord(project: ProjectData): Promise<void> {
  const docModel = buildEettDocument(project);
  const fontSpec = getDocFontSpec(project.tipografia);
  const FONT = fontSpec.wordFont;

  const isA4 = project.formatoPapel === 'a4';
  const pageWidthDxa = isA4 ? 11906 : 12240;
  const pageHeightDxa = isA4 ? 16838 : 15840;
  const marginL = 1814; // +1 cm extra left margin matching Memoria
  const marginR = 1134;
  const contentWidthDxa = pageWidthDxa - marginL - marginR;

  // Prepare images
  const logoBytes =
    (project.logoImageDataUrl ? await normalizeImageToPngBytes(project.logoImageDataUrl) : null) ||
    renderRedLogoPng(project.logoTexto, FONT);

  const firmaBytes = project.firmaImageDataUrl
    ? await normalizeImageToPngBytes(project.firmaImageDataUrl)
    : null;
  const firmaDims = project.firmaImageDataUrl
    ? await getDataUrlDimensions(project.firmaImageDataUrl)
    : null;
  const firmaFit = fitSizeContain(firmaDims?.width ?? 155, firmaDims?.height ?? 54, 155, 54, 'bottom');

  const firmaPropietarioBytes = project.firmaPropietarioImageDataUrl
    ? await normalizeImageToPngBytes(project.firmaPropietarioImageDataUrl)
    : null;
  const firmaPropietarioDims = project.firmaPropietarioImageDataUrl
    ? await getDataUrlDimensions(project.firmaPropietarioImageDataUrl)
    : null;
  const firmaPropietarioFit = fitSizeContain(
    firmaPropietarioDims?.width ?? 155,
    firmaPropietarioDims?.height ?? 54,
    155,
    54,
    'bottom'
  );

  let qrBytes: Uint8Array | null = null;
  if (project.incluirQR) {
    try {
      const qrUrl = await QRCode.toDataURL(buildVCard(project), { margin: 1, width: 220 });
      qrBytes = dataUrlToUint8Array(qrUrl);
    } catch {
      qrBytes = null;
    }
  }

  const lineaDir = [project.identificacionLote, project.direccion, project.sector]
    .filter((s) => s && s.trim())
    .join(', ')
    .toUpperCase();

  // Header
  const headerRightParas: Paragraph[] = [];
  if (project.codigoProyecto.trim()) {
    headerRightParas.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 0, after: 20 },
        children: [
          new TextRun({
            text: project.codigoProyecto.trim(),
            font: FONT,
            size: 16,
            color: '000000',
          }),
        ],
      })
    );
  }
  headerRightParas.push(
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 0, after: 20 },
      children: [
        new TextRun({
          text: docModel.headerTitle,
          font: FONT,
          size: 18,
          bold: true,
          color: '000000',
        }),
      ],
    })
  );
  if (lineaDir) {
    headerRightParas.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 0, after: 20 },
        children: [
          new TextRun({ text: lineaDir, font: FONT, size: 16, color: '000000' }),
        ],
      })
    );
  }
  if (project.comuna.trim()) {
    headerRightParas.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text: `COMUNA DE ${project.comuna.trim().toUpperCase()}`,
            font: FONT,
            size: 16,
            color: '000000',
          }),
        ],
      })
    );
  }

  const header = new Header({
    children: [
      new Table({
        width: { size: contentWidthDxa, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        borders: NO_TABLE_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 1400, type: WidthType.DXA },
                verticalAlign: VerticalAlign.TOP,
                borders: NO_TABLE_BORDERS,
                children: [
                  new Paragraph({
                    spacing: { before: 0, after: 0 },
                    children: [
                      new ImageRun({
                        type: 'png',
                        data: logoBytes,
                        transformation: { width: 64, height: 64 },
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: contentWidthDxa - 1400, type: WidthType.DXA },
                verticalAlign: VerticalAlign.TOP,
                borders: NO_TABLE_BORDERS,
                children: headerRightParas,
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // Footer
  const footerContactRuns: TextRun[] = [];
  if (project.proyectistaEmail.trim()) {
    footerContactRuns.push(
      new TextRun({
        text: project.proyectistaEmail.trim(),
        font: FONT,
        size: 18,
        color: '0000EE',
        underline: { type: UnderlineType.SINGLE, color: '0000EE' },
      })
    );
  }
  if (project.proyectistaEmail.trim() && project.proyectistaTelefono.trim()) {
    footerContactRuns.push(
      new TextRun({ text: ' - ', font: FONT, size: 18, color: '000000' })
    );
  }
  if (project.proyectistaTelefono.trim()) {
    footerContactRuns.push(
      new TextRun({
        text: project.proyectistaTelefono.trim(),
        font: FONT,
        size: 18,
        color: '000000',
      })
    );
  }

  const footer = new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 0, after: 40 },
        children: [
          new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 18, color: '000000' }),
          new TextRun({ text: '/', font: FONT, size: 18, color: '000000' }),
          new TextRun({
            children: [PageNumber.TOTAL_PAGES],
            font: FONT,
            size: 18,
            color: '000000',
          }),
        ],
      }),
      ...(footerContactRuns.length > 0
        ? [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 0 },
              children: footerContactRuns,
            }),
          ]
        : []),
    ],
  });

  const makeTable = (
    headers: string[],
    rows: string[][],
    colWidthsPct?: number[],
    compactWidth = false,
    centerAll = false,
    borderless = false,
    compactRows = false
  ): Table => {
    const tableW = compactWidth ? Math.min(6800, contentWidthDxa) : contentWidthDxa;
    const widths =
      colWidthsPct && colWidthsPct.length === headers.length
        ? colWidthsPct.map((p) => Math.round((tableW * p) / 100))
        : headers.map(() => Math.round(tableW / headers.length));
    const margins = borderless
      ? { top: 15, bottom: 15, left: 20, right: 60 }
      : compactRows
      ? { top: 25, bottom: 25, left: 60, right: 60 }
      : CELL_MARGINS;
    const cellBorders = borderless ? NO_TABLE_BORDERS : undefined;

    const headerRow = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: headers.map(
        (h, i) =>
          new TableCell({
            width: { size: widths[i], type: WidthType.DXA },
            margins,
            borders: cellBorders,
            verticalAlign: borderless ? VerticalAlign.TOP : VerticalAlign.CENTER,
            children: [
              new Paragraph({
                alignment: centerAll ? AlignmentType.CENTER : AlignmentType.LEFT,
                spacing: { before: 0, after: borderless ? 30 : 0 },
                children: [
                  new TextRun({
                    text: h,
                    font: FONT,
                    size: borderless ? 17 : 18,
                    bold: true,
                    color: '000000',
                  }),
                ],
              }),
            ],
          })
      ),
    });

    const bodyRows = rows.map(
      (r) =>
        new TableRow({
          cantSplit: true,
          children: r.map(
            (cell, i) =>
              new TableCell({
                width: { size: widths[i], type: WidthType.DXA },
                margins,
                borders: cellBorders,
                verticalAlign: borderless ? VerticalAlign.TOP : VerticalAlign.CENTER,
                children: [
                  new Paragraph({
                    alignment: centerAll ? AlignmentType.CENTER : AlignmentType.LEFT,
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({
                        text: cell,
                        font: FONT,
                        size: borderless ? 16 : 17,
                        color: '000000',
                      }),
                    ],
                  }),
                ],
              })
          ),
        })
    );

    return new Table({
      width: { size: tableW, type: WidthType.DXA },
      alignment: AlignmentType.CENTER,
      layout: TableLayoutType.FIXED,
      borders: borderless ? NO_TABLE_BORDERS : ALL_GRID_BORDERS,
      rows: [headerRow, ...bodyRows],
    });
  };

  // Build document body children
  const children: Array<Paragraph | Table> = [];

  // Title
  children.push(
    new Paragraph({
      spacing: { before: 0, after: 180 },
      children: [
        new TextRun({
          text: docModel.docTitle,
          font: FONT,
          size: 22,
          bold: true,
          underline: { type: UnderlineType.SINGLE, color: '000000' },
          color: '000000',
        }),
      ],
    })
  );

  // Right metadata block
  if (docModel.coverLines.length > 0) {
    children.push(
      new Table({
        width: { size: contentWidthDxa, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        borders: NO_TABLE_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: Math.round(contentWidthDxa * 0.52), type: WidthType.DXA },
                borders: NO_TABLE_BORDERS,
                children: [new Paragraph({ children: [] })],
              }),
              new TableCell({
                width: { size: Math.round(contentWidthDxa * 0.48), type: WidthType.DXA },
                borders: NO_TABLE_BORDERS,
                children: docModel.coverLines.map(
                  (line, idx) =>
                    new Paragraph({
                      spacing: { before: 0, after: 20 },
                      children: [
                        new TextRun({
                          text: line,
                          font: FONT,
                          size: idx === 0 ? 20 : 18,
                          bold: idx === 0,
                          color: '000000',
                        }),
                      ],
                    })
                ),
              }),
            ],
          }),
        ],
      })
    );
    children.push(new Paragraph({ spacing: { before: 0, after: 100 }, children: [] }));
  }

  const pushBlock = (block: EettBlock) => {
    switch (block.type) {
      case 'sectionHeading':
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: 180, after: 80 },
            children: [
              new TextRun({
                text: `${block.number}   ${block.title}`,
                font: FONT,
                size: 19,
                bold: true,
                color: '000000',
              }),
            ],
          })
        );
        break;

      case 'subHeading':
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: 150, after: 70 },
            children: [
              new TextRun({
                text: `${block.number}   ${block.title}`,
                font: FONT,
                size: 19,
                bold: true,
                color: '000000',
              }),
            ],
          })
        );
        break;

      case 'plainHeading':
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: 120, after: 70 },
            children: [
              new TextRun({
                text: block.title,
                font: FONT,
                size: 19,
                bold: true,
                color: '000000',
              }),
            ],
          })
        );
        break;

      case 'paragraph':
        children.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { before: 0, after: 90, line: 260 },
            children: block.runs.map(
              (r) =>
                new TextRun({
                  text: r.text,
                  font: FONT,
                  size: 18,
                  bold: Boolean(r.bold),
                  color: '000000',
                })
            ),
          })
        );
        break;

      case 'bullets': {
        const leftIndent = block.indent === 2 ? 780 : 480;
        for (const item of block.items) {
          children.push(
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              indent: { left: leftIndent, hanging: 220 },
              spacing: { before: 0, after: 55, line: 255 },
              children: [
                new TextRun({ text: '•\t', font: FONT, size: 18, color: '000000' }),
                new TextRun({ text: item, font: FONT, size: 18, color: '000000' }),
              ],
            })
          );
        }
        break;
      }

      case 'letterList': {
        for (const item of block.items) {
          children.push(
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              indent: { left: 560, hanging: 280 },
              spacing: { before: 0, after: 65, line: 255 },
              children: [
                new TextRun({ text: `${item.letter}  `, font: FONT, size: 18, color: '000000' }),
                new TextRun({ text: item.text, font: FONT, size: 18, color: '000000' }),
              ],
            })
          );
          if (item.subBullets && item.subBullets.length > 0) {
            for (const sb of item.subBullets) {
              children.push(
                new Paragraph({
                  alignment: AlignmentType.JUSTIFIED,
                  indent: { left: 920, hanging: 220 },
                  spacing: { before: 0, after: 45, line: 250 },
                  children: [
                    new TextRun({ text: '•  ', font: FONT, size: 18, color: '000000' }),
                    new TextRun({ text: sb, font: FONT, size: 18, color: '000000' }),
                  ],
                })
              );
            }
          }
          if (item.tableAfter) {
            children.push(
              makeTable(
                item.tableAfter.headers,
                item.tableAfter.rows,
                item.tableAfter.colWidths,
                true,
                true
              )
            );
            children.push(
              new Paragraph({
                indent: { left: 560 },
                spacing: { before: 60, after: 90 },
                children: item.tableAfter.captionAfter
                  ? [
                      new TextRun({
                        text: item.tableAfter.captionAfter,
                        font: FONT,
                        size: 18,
                        color: '000000',
                      }),
                    ]
                  : [],
              })
            );
          }
        }
        break;
      }

      case 'table':
        children.push(
          makeTable(
            block.headers,
            block.rows,
            block.colWidths,
            Boolean(block.compactWidth),
            Boolean(block.centerAll),
            Boolean(block.borderless),
            Boolean(block.compactRows)
          )
        );
        children.push(new Paragraph({ spacing: { before: 0, after: block.borderless ? 60 : 90 }, children: [] }));
        break;
    }
  };

  for (const block of docModel.blocks) {
    pushBlock(block);
  }

  // Signatures & QR block
  children.push(new Paragraph({ spacing: { before: 240, after: 60 }, children: [] }));

  if (project.codigoProyecto.trim()) {
    children.push(
      new Paragraph({
        keepNext: true,
        spacing: { before: 0, after: 100 },
        children: [
          new TextRun({
            text: project.codigoProyecto.trim(),
            font: FONT,
            size: 16,
            bold: true,
            color: '000000',
          }),
        ],
      })
    );
  }

  const halfW = Math.round(contentWidthDxa / 2);
  children.push(
    new Table({
      width: { size: contentWidthDxa, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      borders: NO_TABLE_BORDERS,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: halfW, type: WidthType.DXA },
              borders: NO_TABLE_BORDERS,
              verticalAlign: VerticalAlign.BOTTOM,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 80, after: 40 },
                  children: firmaBytes
                    ? [
                        new ImageRun({
                          type: 'png',
                          data: firmaBytes,
                          transformation: {
                            width: Math.max(1, Math.round(firmaFit.width)),
                            height: Math.max(1, Math.round(firmaFit.height)),
                          },
                        }),
                      ]
                    : [
                        new TextRun({
                          text: '____________________________',
                          font: FONT,
                          size: 18,
                          color: '666666',
                        }),
                      ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 20 },
                  children: [
                    new TextRun({
                      text: (project.proyectista || 'PROYECTISTA').toUpperCase(),
                      font: FONT,
                      size: 19,
                      bold: true,
                      color: '000000',
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: (project.proyectistaTitulo || 'PROYECTISTA').toUpperCase(),
                      font: FONT,
                      size: 18,
                      bold: true,
                      color: '000000',
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: contentWidthDxa - halfW, type: WidthType.DXA },
              borders: NO_TABLE_BORDERS,
              verticalAlign: VerticalAlign.BOTTOM,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 80, after: 40 },
                  children: firmaPropietarioBytes
                    ? [
                        new ImageRun({
                          type: 'png',
                          data: firmaPropietarioBytes,
                          transformation: {
                            width: Math.max(1, Math.round(firmaPropietarioFit.width)),
                            height: Math.max(1, Math.round(firmaPropietarioFit.height)),
                          },
                        }),
                      ]
                    : [
                        new TextRun({
                          text: '____________________________',
                          font: FONT,
                          size: 18,
                          color: '666666',
                        }),
                      ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 20 },
                  children: [
                    new TextRun({
                      text: (project.propietario || 'PROPIETARIO').toUpperCase(),
                      font: FONT,
                      size: 19,
                      bold: true,
                      color: '000000',
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: 'PROPIETARIO',
                      font: FONT,
                      size: 18,
                      bold: true,
                      color: '000000',
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  if (qrBytes) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 160, after: 30 },
        children: [
          new TextRun({
            text: 'Datos de contacto',
            font: FONT,
            size: 17,
            italics: true,
            color: '000000',
          }),
        ],
      })
    );
    children.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 0, after: 0 },
        children: [
          new ImageRun({
            type: 'png',
            data: qrBytes,
            transformation: { width: 88, height: 88 },
          }),
        ],
      })
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: pageWidthDxa,
              height: pageHeightDxa,
            },
            margin: {
              top: 1850,
              bottom: 1300,
              left: marginL,
              right: marginR,
              header: 520,
              footer: 480,
            },
          },
        },
        headers: { default: header },
        footers: { default: footer },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const slug = (project.identificacionLote || project.propietario || 'PROYECTO')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
  const fileName = `EETT_ALCANTARILLADO_${slug || 'PROYECTO'}.docx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
