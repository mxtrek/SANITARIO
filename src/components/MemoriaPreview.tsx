import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  buildPuntoConexionTexto,
  calculateProject,
  fmtInt,
  fmtNum,
} from '../lib/calculations';
import {
  CAMARAS_NCH2702,
  TABLA_TUBERIAS_PRINCIPALES,
  TABLA_TUBERIAS_SECUNDARIAS,
} from '../lib/normativa';
import { getDocFontSpec } from '../lib/docFonts';
import type { ProjectData } from '../lib/types';
import { AbsorptionCurveSvg } from './AbsorptionCurveSvg';
import { RedLogoBox } from './RedLogoBox';

interface MemoriaPreviewProps {
  project: ProjectData;
  zoom?: number;
}

interface PageFrameProps {
  project: ProjectData;
  pageNumber: number;
  totalPages: number;
  children: React.ReactNode;
}

function PageFrame({ project, pageNumber, totalPages, children }: PageFrameProps) {
  const isA4 = project.formatoPapel === 'a4';
  const fontSpec = getDocFontSpec(project.tipografia);
  const paperStyle: React.CSSProperties = {
    width: isA4 ? '794px' : '816px',
    minHeight: isA4 ? '1123px' : '1056px',
    fontFamily: fontSpec.cssFamily,
  };

  const lineaDir = [project.identificacionLote, project.direccion, project.sector]
    .filter((s) => s && s.trim())
    .join(', ')
    .toUpperCase();

  return (
    <div
      style={paperStyle}
      className="pdf-paper mx-auto flex flex-col justify-between pl-[110px] pr-[72px] py-[44px] text-[12px]"
    >
      {/* Header matching PLANTILLA_MEMORIA */}
      <div className="flex items-start justify-between gap-6 mb-11">
        <RedLogoBox
          texto={project.logoTexto}
          imageDataUrl={project.logoImageDataUrl}
          size={62}
        />
        <div className="text-right leading-[1.25] text-black">
          {project.codigoProyecto.trim() && (
            <div className="text-[10px]">{project.codigoProyecto.trim()}</div>
          )}
          <div className="text-[11.5px] font-bold">
            {project.tipoSolucion === 'particular'
              ? 'PROYECTO DE ALCANTARILLADO PARTICULAR'
              : 'PROYECTO DE ALCANTARILLADO DOMICILIARIO'}
          </div>
          {lineaDir && <div className="text-[10px]">{lineaDir}</div>}
          {project.comuna.trim() && (
            <div className="text-[10px]">COMUNA DE {project.comuna.trim().toUpperCase()}</div>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4">{children}</div>

      {/* Footer matching PLANTILLA_MEMORIA */}
      <div className="mt-8 pt-2">
        <div className="text-right text-[11px] mb-1 tabular-nums">
          {pageNumber}/{totalPages}
        </div>
        <div className="text-center text-[11px]">
          {project.proyectistaEmail.trim() && (
            <span className="text-[#0000ee] underline">{project.proyectistaEmail.trim()}</span>
          )}
          {project.proyectistaEmail.trim() && project.proyectistaTelefono.trim() && ' - '}
          {project.proyectistaTelefono.trim() && <span>{project.proyectistaTelefono.trim()}</span>}
        </div>
      </div>
    </div>
  );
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

export function MemoriaPreview({ project, zoom = 0.72 }: MemoriaPreviewProps) {
  const calc = calculateProject(project);
  const pc = buildPuntoConexionTexto(project);
  const [qrUrl, setQrUrl] = useState<string | null>(null);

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

  const isPart = project.tipoSolucion === 'particular';
  const show4 = project.incluirTabla3CuatroPorCiento;
  const colsT3 = show4 ? 5 : 4;

  const fullLoc = [
    project.identificacionLote ? `el ${project.identificacionLote.toLowerCase()}` : '',
    project.direccion,
    project.sector,
    project.comuna ? `comuna de ${project.comuna}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const claseNote =
    calc.clasesUsadas.length === 1
      ? `PARA EL CASO DE ESTE PROYECTO TODOS LOS ARTEFACTOS CORRESPONDEN A LA CLASE ${calc.clasesUsadas[0]}.`
      : `PARA ESTE PROYECTO SE CONSIDERAN ARTEFACTOS CLASES ${calc.clasesUsadas.join(' Y ')}.`;

  // Build logical pages replicating PLANTILLA_MEMORIA pagination
  const pages: React.ReactNode[] = [];

  // PAGE 1: Portada / 1-4 / Tabla 1
  pages.push(
    <React.Fragment key="p1">
      <div className="mb-4">
        <h1 className="text-[14.5px] font-bold underline underline-offset-2 tracking-tight">
          {isPart
            ? 'MEMORIA DE CÁLCULO - SISTEMA DE ALCANTARILLADO PARTICULAR'
            : 'MEMORIA DE CÁLCULO - SISTEMA DE ALCANTARILLADO DOMICILIARIO'}
        </h1>
      </div>

      <div className="flex justify-end mb-5">
        <div className="w-[310px] text-[11.5px] leading-[1.3]">
          {project.identificacionLote.trim() && (
            <div className="font-bold text-[12px] mb-1">
              {project.identificacionLote.trim().toUpperCase()}
            </div>
          )}
          {project.direccion.trim() && <div>{project.direccion.trim().toUpperCase()}</div>}
          {project.sector.trim() && <div>{project.sector.trim().toUpperCase()}</div>}
          {project.comuna.trim() && (
            <div>COMUNA DE {project.comuna.trim().toUpperCase()}</div>
          )}
          {project.mesAnio.trim() && <div>{project.mesAnio.trim().toUpperCase()}</div>}
          {project.proyectista.trim() && (
            <div>PROYECTISTA: {project.proyectista.trim().toUpperCase()}</div>
          )}
        </div>
      </div>

      <div>
        <h2 className="font-bold text-[12.5px] mb-2">
          {calc.sections.generalidades}.&nbsp;&nbsp;&nbsp;GENERALIDADES
        </h2>
        <p className="text-justify leading-[1.35]">
          El presente documento se refiere a los trabajos relacionados con las instalaciones del sistema de alcantarillado del proyecto de{' '}
          {project.tipoInstalacionTexto || 'vivienda'} ubicado en{' '}
          {fullLoc || 'la dirección indicada en planos'}.
        </p>
      </div>

      <div>
        <h2 className="font-bold text-[12.5px] mb-2">
          {calc.sections.puntoConexion}.&nbsp;&nbsp;&nbsp;PUNTO DE CONEXIÓN
        </h2>
        <p className="text-justify leading-[1.35]">
          {pc.prefijo}
          <strong>{pc.destacado}</strong>
          {pc.sufijo}
        </p>
      </div>

      <div>
        <h2 className="font-bold text-[12.5px] mb-2">
          {calc.sections.requerimientos}.&nbsp;&nbsp;&nbsp;REQUERIMIENTOS DE ALCANTARILLADO
        </h2>
        <p className="text-justify leading-[1.35]">
          Los requerimientos del sistema de alcantarillado para el caso particular analizado se estimarán en función del número de artefactos, usuarios del sistema y las unidades de equivalencia hidráulica (U.E.H.) asociadas (ver planos de proyecto).
        </p>
      </div>

      <div>
        <h2 className="font-bold text-[12.5px] mb-2">
          {calc.sections.basesCalculo}.&nbsp;&nbsp;&nbsp;BASES DE CÁLCULO
        </h2>
        <p className="text-justify leading-[1.35] mb-3">
          Para la red de alcantarillado de los recintos se han considerado, en el diseño de tuberías, los criterios intradomiciliarios, de acuerdo con las U.E.H. de los artefactos involucrados y las recomendaciones señaladas en el Reglamento de Instalaciones Domiciliarias de Agua Potable y Alcantarillado (RIDAA).
        </p>
        <div className="font-bold text-[12px] mb-2">
          UNIDADES DE EQUIVALENCIA HIDRÁULICA (U.E.H.)
        </div>
        <p className="text-justify leading-[1.35] mb-4">
          El diseño ha considerado el número de artefactos totales a instalar, definiendo las U.E.H. asociadas, las que reflejan el caudal de aguas servidas a ser evacuado al sistema de alcantarillado. El RIDAA entrega la siguiente tabla, donde se indican las U.E.H. y el diámetro mínimo de descarga correspondiente a cada artefacto.
        </p>

        <div className="max-w-[390px] mx-auto">
          <table className="text-[10.5px] text-center table-fixed w-full">
            <colgroup>
              <col className="w-[155px]" />
              <col className="w-[56px]" />
              <col className="w-[54px]" />
              <col className="w-[125px]" />
            </colgroup>
            <thead>
              <tr>
                <th colSpan={4} className="italic font-normal text-center">
                  TABLA N°1
                </th>
              </tr>
              <tr>
                <th>Artefacto</th>
                <th>Sigla</th>
                <th>U.E.H.</th>
                <th>
                  Diámetro Mínimo
                  <br />
                  Descarga (mm)
                </th>
              </tr>
            </thead>
            <tbody>
              {calc.tabla1.map((row) => (
                <tr key={row.id}>
                  <td>{row.nombre}</td>
                  <td>{row.sigla}</td>
                  <td>{row.ueh}</td>
                  <td>{row.dmd}</td>
                </tr>
              ))}
              <tr>
                <td colSpan={4} className="font-bold text-[10px] py-1">
                  {claseNote}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </React.Fragment>
  );

  // PAGE 2: Tabla N°2 + Tuberías + Tabla N°3 + Cámaras de inspección
  pages.push(
    <React.Fragment key="p2">
      <p className="leading-[1.35]">
        A continuación, se presenta la tabla con la U.E.H. total para las instalaciones proyectadas.
      </p>

      <div className="max-w-[380px] mx-auto">
        <div className="text-center text-[11px] mb-0.5">TABLA N°2</div>
        <table className="text-[11px] text-center">
          <thead>
            <tr>
              <th colSpan={4} className="text-[12.5px]">
                CUADRO DE U.E.H
              </th>
            </tr>
            <tr>
              <th>ARTEFACTO</th>
              <th>
                U.E.H.
                <br />
                ARTEFACTO
              </th>
              <th>CANT</th>
              <th>TOTAL U.E.H.</th>
            </tr>
          </thead>
          <tbody>
            {calc.tabla2.length > 0 ? (
              calc.tabla2.map((r) => (
                <tr key={r.id}>
                  <td>{r.siglaTabla2}</td>
                  <td>{r.uehUnitario}</td>
                  <td className="font-bold">{r.cantidad}</td>
                  <td>{r.totalUeh}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="italic text-neutral-500 py-2">
                  Sin artefactos registrados
                </td>
              </tr>
            )}
            <tr>
              <td className="font-bold">TOTALES</td>
              <td />
              <td className="font-bold">{calc.totalArtefactos}</td>
              <td rowSpan={2} className="font-bold text-[13px]">
                {calc.totalUEH}
              </td>
            </tr>
            <tr>
              <td colSpan={3} className="font-bold">
                {calc.clasesUsadas.length === 1
                  ? `Artefactos son Clase ${calc.clasesUsadas[0]}`
                  : `Artefactos Clases ${calc.clasesUsadas.join(' / ')}`}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="pt-2">
        <div className="font-bold text-[12px] mb-1">TUBERÍAS</div>
        <p className="text-justify leading-[1.35] mb-2">
          Los diámetros de las cañerías horizontales y verticales, así como las pendientes de las primeras, se han determinado de acuerdo con el RIDAA. Las pendientes consideradas corresponden a valores entre 3% y 15% para el caso de tuberías horizontales. Los diámetros, pendientes y niveles aparecen en los planos del proyecto.
        </p>
        <p className="text-justify leading-[1.35] mb-3">
          El ángulo suplementario que forman los ejes de los ramales será el más pequeño posible y en ningún caso mayor de 120°, salvo caída. En el caso de los artefactos con pendientes menores a 3%, esto se justifica técnicamente a partir de la siguiente tabla que entrega el RIDAA, donde se indica el número de U.E.H. posibles de descargar por una tubería de diámetro y pendiente fijos.
        </p>

        <div className={show4 ? 'max-w-[400px] mx-auto' : 'max-w-[360px] mx-auto'}>
          <table className="text-[10px] text-center table-fixed w-full">
            <colgroup>
              <col className={show4 ? 'w-[140px]' : 'w-[150px]'} />
              <col className={show4 ? 'w-[65px]' : 'w-[70px]'} />
              <col className={show4 ? 'w-[65px]' : 'w-[70px]'} />
              <col className={show4 ? 'w-[65px]' : 'w-[70px]'} />
              {show4 && <col className="w-[65px]" />}
            </colgroup>
            <thead>
              <tr>
                <th colSpan={colsT3} className="italic font-normal">
                  TABLA N°3
                </th>
              </tr>
              <tr>
                <th colSpan={colsT3} className="font-bold">
                  CAPACIDAD DE TUBERÍAS HORIZONTALES
                </th>
              </tr>
              <tr>
                <th rowSpan={2}>
                  Diámetro de la
                  <br />
                  tubería [mm]
                </th>
                <th colSpan={colsT3 - 1}>
                  Máximo unidades equivalencia
                  <br />
                  hidráulica instalada
                </th>
              </tr>
              <tr>
                <th>i = 1%</th>
                <th>i = 2%</th>
                <th>i = 3%</th>
                {show4 && <th>i = 4%</th>}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={colsT3} className="font-bold">
                  TUBERÍAS PRINCIPALES
                </td>
              </tr>
              {TABLA_TUBERIAS_PRINCIPALES.map((r) => (
                <tr key={`p-${r.d}`}>
                  <td>{r.d}</td>
                  <td>{r.i1}</td>
                  <td>{r.i2}</td>
                  <td>{r.i3}</td>
                  {show4 && <td>{r.i4}</td>}
                </tr>
              ))}
              <tr>
                <td colSpan={colsT3} className="font-bold">
                  TUBERÍAS SECUNDARIAS
                </td>
              </tr>
              {TABLA_TUBERIAS_SECUNDARIAS.map((r) => (
                <tr key={`s-${r.d}`}>
                  <td>{r.d}</td>
                  <td>{r.i1}</td>
                  <td>{r.i2}</td>
                  <td>{r.i3}</td>
                  {show4 && <td>{r.i4}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-[11.5px]">
          En el caso de las tuberías de descarga, estas llevarán una tapa de registro según las normas del RIDAA.
        </p>
      </div>

      {calc.sections.camarasInspeccion !== null && (
        <div className="pt-2">
          <h2 className="font-bold text-[12.5px] mb-1.5">
            {calc.sections.camarasInspeccion}.&nbsp;&nbsp;&nbsp;CÁMARAS DE INSPECCIÓN
          </h2>
          <p className="text-justify leading-[1.35]">
            Las cámaras serán del tipo domiciliario y su disposición se señala en los planos del proyecto. Dichas cámaras se ajustarán a lo indicado en los planos y a la norma chilena NCh2702.Of2002
            {project.camarasPrefabs
              ? ', pudiendo prefabricarse cumpliendo la normativa aplicable'
              : ''}
            . Las dimensiones interiores serán de{' '}
            {CAMARAS_NCH2702[project.tipoCamaraInspeccion][project.profundidadMaxCamara].texto} y altura variable.
          </p>
        </div>
      )}
    </React.Fragment>
  );

  // Unified 5-column table (Desgrasadoras & Cortadora de Jabón) with adaptive compact fit
  const renderCamaraUnifiedTable = (
    keyId: string,
    title: string,
    cam: ProjectData['desgrasadoras'][number] | ProjectData['cortadoraJabon'],
    res: typeof calc.cortadoraJabonCalc,
    compact = false
  ) => {
    const diasRed = Math.max(1, Math.floor(res.frecuenciaDias));
    const factorVol = fmtNum(cam.minutosRetencion / 1000, 2);
    const rightBlankSpan = 2 + cam.artefactos.length;

    return (
      <div
        key={keyId}
        className={`${compact ? 'max-w-[430px] my-1.5' : 'max-w-[455px] my-2.5'} mx-auto`}
      >
        <table
          className={`${
            compact ? 'text-[9.3px] leading-tight' : 'text-[10px]'
          } text-center table-fixed w-full`}
        >
          <colgroup>
            <col className="w-[17%]" />
            <col className="w-[15%]" />
            <col className="w-[17%]" />
            <col className="w-[22%]" />
            <col className="w-[29%]" />
          </colgroup>
          <thead>
            <tr>
              <th colSpan={5} className={`${compact ? 'text-[10.5px] py-0.5' : 'text-[11.5px] py-1'} font-bold`}>
                {title}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="font-bold">Artefacto</td>
              <td className="font-bold">cant</td>
              <td className="font-bold">Gasto c/u</td>
              <td className="font-bold">Lts/min. Total</td>
              <td rowSpan={rightBlankSpan} className="bg-white" />
            </tr>
            {cam.artefactos.map((a, i) => (
              <tr key={i}>
                <td>{a.sigla}</td>
                <td>{a.cantidad}</td>
                <td>{a.gastoUnitario}</td>
                <td>{a.cantidad * a.gastoUnitario}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={3} className="font-bold">
                CAUDAL (Q)
              </td>
              <td>{res.caudalQ} lt/min</td>
            </tr>
            <tr>
              <td colSpan={3} className="font-bold">
                Capacidad Máxima Retención (QMC)
              </td>
              <td>{fmtNum(res.cmr, 1)} kg</td>
              <td>(Q*{fmtNum(cam.crm, 1)})</td>
            </tr>
            <tr>
              <td colSpan={3} rowSpan={2} className="font-bold">
                Grasas removidas al día (R)
              </td>
              <td rowSpan={2}>{fmtNum(res.r, 1)} kg/dia</td>
              <td>0,00006*C*Q*J</td>
            </tr>
            <tr>
              <td className={compact ? 'text-[8.5px]' : 'text-[9px]'}>
                J={cam.duracionJornada} hr y C={cam.concentracionGrasas} mg/lt
              </td>
            </tr>
            <tr>
              <td colSpan={3} rowSpan={2} className="font-bold">
                Frecuencia de Limpieza (F)
              </td>
              <td>{fmtNum(res.frecuenciaDias, 1)} dias</td>
              <td>QMC/R</td>
            </tr>
            <tr>
              <td colSpan={2} className={`font-bold ${compact ? 'text-[8.5px]' : 'text-[9px]'}`}>
                FRECUENCIA DE LIMPIEZA CADA {diasRed} DIAS
              </td>
            </tr>
            <tr>
              <td colSpan={3} className="font-bold">
                Volumen (V m3)
              </td>
              <td className="font-bold">{fmtNum(res.volumenRequeridoM3, 2)} m3</td>
              <td>Q*{factorVol}</td>
            </tr>
            <tr>
              <td colSpan={5} className="font-bold tracking-wide">
                DIMENSIONES
              </td>
            </tr>
            <tr>
              <td className="font-bold">Volumen</td>
              <td>Ancho</td>
              <td>Largo</td>
              <td>Prof. Liquido</td>
              <td className={`${compact ? 'text-[8.5px]' : 'text-[9px]'} leading-tight`}>
                Prof. Min. Cámara
                <br />
                (Prof. Liq. *1,2)
              </td>
            </tr>
            <tr>
              <td className="font-bold">{fmtNum(res.volumenProyectadoM3, 2)} m3</td>
              <td>{fmtNum(cam.ancho, 2)} m</td>
              <td>{fmtNum(cam.largo, 2)} m</td>
              <td>{fmtNum(cam.profLiquido, 2)} m</td>
              <td>{fmtNum(res.profMinimaM, 2)} m</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  // Adaptive page packer for all calculation & closing sections so no page is left sparsely used
  interface FlowBlock {
    key: string;
    normalH: number;
    compactH: number;
    render: (compact: boolean) => React.ReactNode;
  }

  const flowBlocks: FlowBlock[] = [];

  if (calc.sections.desgrasadoras !== null) {
    const dgCount = project.desgrasadoras.length;
    const normalH = 140 + dgCount * 275;
    const compactH = Math.round(normalH * 0.84);
    flowBlocks.push({
      key: 'desgrasadoras',
      normalH,
      compactH,
      render: (compact) => (
        <div key="desgrasadoras-sec" className={compact ? 'space-y-1.5' : 'space-y-2'}>
          <h2 className="font-bold text-[12.5px]">
            {calc.sections.desgrasadoras}.&nbsp;&nbsp;&nbsp;CÁMARAS DESGRASADORAS
          </h2>
          <p className="leading-[1.32]">
            Se contempla la instalación de{' '}
            <strong>
              {dgCount === 1
                ? 'UNA CÁMARA DESGRASADORA:'
                : `${dgCount} CÁMARAS DESGRASADORAS:`}
            </strong>
          </p>
          <div className="space-y-1 text-[11.5px]">
            {project.desgrasadoras.map((item) => {
              const resItem = calc.desgrasadorasCalc[item.id];
              const names = item.artefactos.map((a) => a.nombre.toLowerCase()).join(' y ');
              return (
                <p key={item.id}>
                  <strong>Cámara desgrasadora N.° {item.numero}:</strong> Atenderá al recinto{' '}
                  <strong>{item.recinto.toLowerCase()}</strong>; esto es, la descarga de los artefactos {names}, con un volumen útil de {fmtNum(resItem.volumenProyectadoM3, 2)} m³ ({fmtNum(item.ancho, 2)} × {fmtNum(item.largo, 2)} × {fmtNum(item.profLiquido, 2)} m).
                </p>
              );
            })}
          </div>
          <p className="text-[11.5px]">
            A continuación, se presenta el cálculo según el estándar técnico Esval OC-03.
          </p>

          <div className={compact ? 'space-y-2' : 'space-y-3'}>
            {project.desgrasadoras.map((dg) => {
              const titleSuffix = dg.recinto.trim() ? ` - ${dg.recinto.trim().toUpperCase()}` : '';
              return renderCamaraUnifiedTable(
                dg.id,
                `CALCULO PARA DESGRASADORA N°${dg.numero}${titleSuffix}`,
                dg,
                calc.desgrasadorasCalc[dg.id],
                compact || dgCount >= 2
              );
            })}
          </div>

          <div className="pt-1 text-[11px]">
            <div className="font-bold mb-0.5">CONCLUSIONES</div>
            <ol className="list-decimal pl-5 space-y-0.5">
              <li>
                Los volúmenes proyectados{' '}
                {project.desgrasadoras.every((d) => calc.desgrasadorasCalc[d.id]?.cumpleVolumen)
                  ? 'son mayores o iguales que los requeridos para 30 minutos de retención, por lo cual cumplen.'
                  : 'NO alcanzan el mínimo requerido; revisar.'}
              </li>
              <li>
                Las profundidades mínimas de cámara corresponden a 1,2 veces la altura del líquido proyectado.
              </li>
              <li>
                La frecuencia de limpieza recomendada es cada{' '}
                {Math.max(
                  1,
                  Math.floor(
                    Math.min(
                      ...project.desgrasadoras.map(
                        (d) => calc.desgrasadorasCalc[d.id]?.frecuenciaDias ?? 1
                      )
                    )
                  )
                )}{' '}
                días.
              </li>
            </ol>
          </div>
        </div>
      ),
    });
  }

  if (calc.sections.cortadoraJabon !== null) {
    const cj = project.cortadoraJabon;
    const cjTitleSuffix = cj.recinto.trim() ? ` - ${cj.recinto.trim().toUpperCase()}` : '';
    flowBlocks.push({
      key: 'cortadora-jabon',
      normalH: 390,
      compactH: 330,
      render: (compact) => (
        <div key="cj-sec" className={compact ? 'space-y-1.5' : 'space-y-2'}>
          <h2 className="font-bold text-[12.5px]">
            {calc.sections.cortadoraJabon}.&nbsp;&nbsp;&nbsp;CÁMARA CORTADORA DE JABÓN
          </h2>
          <p className="leading-[1.32] text-[11.5px]">
            Se contempla la instalación de{' '}
            <strong>
              UNA CÁMARA CORTADORA DE JABÓN CON UN VOLUMEN ÚTIL DE{' '}
              {fmtNum(calc.cortadoraJabonCalc.volumenProyectadoM3, 2)} M³
            </strong>{' '}
            ({fmtNum(cj.ancho, 2)} × {fmtNum(cj.largo, 2)} × {fmtNum(cj.profLiquido, 2)} m); esta cámara servirá al recinto{' '}
            <strong>{cj.recinto.toUpperCase()}</strong>. A continuación, se presenta el cálculo según el estándar técnico Esval OC-03.
          </p>

          {renderCamaraUnifiedTable(
            'cortadora-jabon',
            `CALCULO PARA CORTADORA DE JABON${cjTitleSuffix}`,
            cj,
            calc.cortadoraJabonCalc,
            compact
          )}

          <div className="pt-1 text-[11px]">
            <div className="font-bold mb-0.5">CONCLUSIONES</div>
            <ol className="list-decimal pl-5 space-y-0.5">
              <li>
                El volumen proyectado{' '}
                {calc.cortadoraJabonCalc.cumpleVolumen
                  ? 'es mayor o igual que el requerido para 30 minutos de retención, por lo cual cumple.'
                  : 'es menor al requerido; revisar.'}
              </li>
              <li>
                La profundidad mínima de cámara corresponde a 1,2 veces la altura del líquido proyectado ({fmtNum(calc.cortadoraJabonCalc.profMinimaM, 2)} m).
              </li>
              <li>
                La frecuencia de limpieza recomendada es cada{' '}
                {Math.max(1, Math.floor(calc.cortadoraJabonCalc.frecuenciaDias))} días.
              </li>
            </ol>
          </div>
        </div>
      ),
    });
  }

  if (calc.sections.tratamiento !== null) {
    const isPlanta = project.tipoTratamiento === 'planta_prefabricada';
    const tituloTrat = isPlanta ? 'PLANTA DE TRATAMIENTO' : 'FOSA SÉPTICA';
    const hasDesc = isPlanta && Boolean(project.sistemaTratamientoDescripcion.trim());
    flowBlocks.push({
      key: 'tratamiento',
      normalH: hasDesc ? 335 : 280,
      compactH: hasDesc ? 285 : 240,
      render: (compact) => (
        <div key="tratamiento-sec" className={compact ? 'space-y-2' : 'space-y-2.5'}>
          <h2 className="font-bold text-[12.5px]">
            {calc.sections.tratamiento}.&nbsp;&nbsp;&nbsp;{tituloTrat}
          </h2>
          <p className="leading-[1.32]">
            Se dispondrá de{' '}
            <strong>
              {isPlanta ? 'una PLANTA DE TRATAMIENTO COMPACTA' : 'una FOSA SÉPTICA'} &ldquo;
              {project.modeloTratamiento.toUpperCase()}&rdquo;
            </strong>
            , de {fmtInt(project.volumenUtilDisponibleLitros)} L útiles, la que deberá limpiarse{' '}
            {project.frecuenciaLimpiezaTratamiento}.
          </p>
          <p className="leading-[1.32]">
            El volumen útil{' '}
            {calc.tratamiento.cumple
              ? 'supera el cálculo realizado en base al número de usuarios.'
              : 'NO supera el cálculo realizado; revisar capacidad del equipo.'}
          </p>

          <div className={`${compact ? 'max-w-[325px]' : 'max-w-[340px]'} mx-auto`}>
            <table className={compact ? 'text-[10px]' : 'text-[11px]'}>
              <thead>
                <tr>
                  <th colSpan={2} className="text-center">
                    MEMORIA DE CÁLCULO {(project.tipoInstalacionTexto || 'VIVIENDA').toUpperCase()}
                  </th>
                </tr>
                <tr>
                  <th colSpan={2} className="text-center">
                    {tituloTrat} {project.modeloTratamiento.toUpperCase()}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="font-bold">
                  <td>N° {project.etiquetaUsuarios.toUpperCase()}</td>
                  <td className="text-center">{fmtInt(project.numeroUsuarios)}</td>
                </tr>
                <tr>
                  <td>DOTACIÓN</td>
                  <td className="text-center">{fmtInt(project.dotacion)} LT/HAB/DIA</td>
                </tr>
                <tr>
                  <td>CONSUMO TOTAL</td>
                  <td className="text-center">{fmtInt(calc.tratamiento.consumoTotalLitros)} LT</td>
                </tr>
                <tr>
                  <td>{project.porcentajeLodos}% LODOS</td>
                  <td className="text-center">{fmtInt(calc.tratamiento.volumenLodosLitros)} LT</td>
                </tr>
                <tr>
                  <td>VOLUMEN UTIL NECESARIO</td>
                  <td className="text-center">
                    {fmtInt(calc.tratamiento.volumenUtilNecesarioLitros)} LT
                  </td>
                </tr>
                <tr className="font-bold">
                  <td>VOLUMEN UTIL NECESARIO</td>
                  <td className="text-center">
                    {fmtNum(calc.tratamiento.volumenUtilNecesarioM3, 2)} M3
                  </td>
                </tr>
                <tr className="font-bold">
                  <td>VOLUMEN UTIL DISPONIBLE</td>
                  <td className="text-center">
                    {fmtNum(calc.tratamiento.volumenUtilDisponibleM3, 2)} M3
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {hasDesc && (
            <p className="text-[11.5px] leading-[1.32]">
              Los detalles técnicos del funcionamiento de {project.modeloTratamiento.toUpperCase()} y de la calidad del efluente se exponen en un documento adjunto entregado por el fabricante. {project.sistemaTratamientoDescripcion}
            </p>
          )}
        </div>
      ),
    });
  }

  if (calc.sections.camaraContacto !== null) {
    flowBlocks.push({
      key: 'camara-contacto',
      normalH: 225,
      compactH: 190,
      render: (compact) => (
        <div key="camara-contacto-sec" className={compact ? 'space-y-1.5' : 'space-y-2'}>
          <h2 className="font-bold text-[12.5px]">
            {calc.sections.camaraContacto}.&nbsp;&nbsp;&nbsp;CÁLCULO DE CÁMARA DE CONTACTO
          </h2>
          <p className="leading-[1.32]">
            Para el dimensionamiento se considera la situación más desfavorable que es que el 100% de la dotación sea dirigida a la cámara de contacto.
          </p>
          <div className={`${compact ? 'max-w-[325px]' : 'max-w-[340px]'} mx-auto`}>
            <table className={compact ? 'text-[10px]' : 'text-[11px]'}>
              <thead>
                <tr>
                  <th colSpan={3} className="text-center">
                    CÁMARA DE CONTACTO
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>VOLUMEN AGUAS SERVIDAS</td>
                  <td className="text-center">{fmtInt(calc.camaraContacto.volumenDiaLitros)}</td>
                  <td>LT/DIA</td>
                </tr>
                <tr>
                  <td>VOLUMEN AGUAS SERVIDAS</td>
                  <td className="text-center">{fmtNum(calc.camaraContacto.volumenMinLitros, 2)}</td>
                  <td>LT/MIN</td>
                </tr>
                <tr className="font-bold">
                  <td>RETENCION MINIMA</td>
                  <td className="text-center">{calc.camaraContacto.retencionMin}</td>
                  <td>MIN</td>
                </tr>
                <tr className="font-bold">
                  <td>VOLUMEN MINIMO</td>
                  <td className="text-center">
                    {fmtNum(calc.camaraContacto.volumenMinimoLitros, 1)}
                  </td>
                  <td>LT</td>
                </tr>
                <tr>
                  <td>VOLUMEN PROYECTADO</td>
                  <td className="text-center">
                    {fmtInt(calc.camaraContacto.volumenProyectadoLitros)}
                  </td>
                  <td>LT</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ),
    });
  }

  if (calc.sections.pruebaInfiltracion !== null) {
    flowBlocks.push({
      key: 'prueba-infiltracion',
      normalH: 425,
      compactH: 345,
      render: (compact) => (
        <div key="prueba-inf-sec" className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
          <h2 className="font-bold text-[12.5px]">
            {calc.sections.pruebaInfiltracion}.&nbsp;&nbsp;&nbsp;PRUEBA DE INFILTRACIÓN
          </h2>
          <p className="text-[11.5px] leading-[1.32]">
            Se realizó una prueba de infiltración con {project.calicatasMinutos.length} calicata(s) en el sector destinado a infiltración. La prueba arrojó un tiempo promedio de{' '}
            <strong>
              {fmtNum(
                calc.infiltracion.promedioMinutos,
                project.calicatasMinutos.length > 1 ? 1 : 0
              )}{' '}
              minutos
            </strong>
            , lo que corresponde a un índice K5 de{' '}
            <strong>
              {project.tipoInfiltracion === 'pozo'
                ? `${calc.pozo.tasaInfiltracion} L/m2/día (pozo)`
                : project.tipoInfiltracion === 'dren'
                ? `${calc.dren.tasaInfiltracion} L/m2/día (dren)`
                : `${calc.dren.tasaInfiltracion} L/m2/día (dren) y ${calc.pozo.tasaInfiltracion} L/m2/día (pozo)`}
            </strong>
            , según la tabla anexa.
          </p>
          <div className={`${compact ? 'text-[10.5px] leading-[1.26]' : 'text-[11px] leading-[1.32]'}`}>
            <div className="mb-0.5 font-semibold">MÉTODO:</div>
            <ol className={`list-decimal pl-7 ${compact ? 'space-y-0.5' : 'space-y-1'}`}>
              <li>Se realiza una calicata con la profundidad media estimada del sistema. En el fondo, se excava un cuadrado de 0,30 x 0,30 x 0,30 m.</li>
              <li>Se llena con agua hasta una altura de 15 cm y se marca dicho nivel.</li>
              <li>Se espera que el terreno absorba el agua completamente.</li>
              <li>Se vuelve a llenar con agua hasta la altura de 15 cm.</li>
              <li>Se toma el tiempo de absorción en bajar 2,5 cm de la marca de los 15 cm.</li>
              <li>Con ese tiempo se consulta la tabla de absorción y curva adjunta para determinar el valor correspondiente.</li>
            </ol>
          </div>
          <div className={`${compact ? 'max-w-[345px] pt-1' : 'max-w-[430px] pt-2'} mx-auto`}>
            <AbsorptionCurveSvg
              measuredMinutes={calc.infiltracion.promedioMinutos}
              mode={project.tipoInfiltracion === 'ninguno' ? 'ambos' : project.tipoInfiltracion}
              compact
            />
          </div>
        </div>
      ),
    });
  }

  if (calc.sections.infiltracionFinal !== null) {
    const bothInf = project.tipoInfiltracion === 'ambos';
    flowBlocks.push({
      key: 'infiltracion-final',
      normalH: bothInf ? 480 : 275,
      compactH: bothInf ? 415 : 235,
      render: (compact) => (
        <div key="inf-final-sec" className={compact ? 'space-y-2' : 'space-y-2.5'}>
          <h2 className="font-bold text-[12.5px]">
            {calc.sections.infiltracionFinal}.&nbsp;&nbsp;&nbsp;
            {project.tipoInfiltracion === 'dren'
              ? 'DREN ABSORBENTE'
              : project.tipoInfiltracion === 'pozo'
              ? 'POZO ABSORBENTE'
              : 'DREN Y POZO ABSORBENTE'}
          </h2>
          <p>Tendrán las dimensiones indicadas en los planos según el dimensionamiento a continuación:</p>

          {(project.tipoInfiltracion === 'dren' || project.tipoInfiltracion === 'ambos') && (
            <div className={`${compact ? 'max-w-[340px]' : 'max-w-[360px]'} mx-auto space-y-1.5`}>
              <table className={compact ? 'text-[10px]' : 'text-[11px]'}>
                <thead>
                  <tr>
                    <th colSpan={2} className="text-center">
                      DREN ABSORBENTE
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>VOLUMEN AGUAS SERVIDAS</td>
                    <td className="text-center">{fmtInt(calc.dren.volumenAguasServidas)} LT</td>
                  </tr>
                  <tr>
                    <td>TASA DE INFILTRACIÓN</td>
                    <td className="text-center">{calc.dren.tasaInfiltracion}LT/M2/DIA</td>
                  </tr>
                  <tr className="font-bold">
                    <td>SUP. ABSORCIÓN NECESARIA</td>
                    <td className="text-center">{calc.dren.supNecesariaRedondeada} M2</td>
                  </tr>
                  <tr className="font-bold">
                    <td>SUP. ABSORCIÓN PROYECTADA</td>
                    <td className="text-center">{fmtNum(calc.dren.supProyectada, 1)} M2</td>
                  </tr>
                  <tr>
                    <td>PROFUNDIDAD ÚTIL DREN</td>
                    <td className="text-center">{fmtNum(project.profundidadUtilDren, 2)} M</td>
                  </tr>
                  <tr>
                    <td>LARGO CADA DREN</td>
                    <td className="text-center">{fmtNum(project.largoCadaDren, 1)} M</td>
                  </tr>
                  <tr>
                    <td>SUP. FILTRANTE CADA DREN (2 CARAS)</td>
                    <td className="text-center">{fmtNum(calc.dren.supPorDren, 2)} M2</td>
                  </tr>
                  <tr className="font-bold">
                    <td>NUMERO DE DRENES</td>
                    <td className="text-center">{project.numeroDrenes}</td>
                  </tr>
                </tbody>
              </table>
              <p className="text-[11.5px]">
                Por lo cual se construirán {project.numeroDrenes} dren(es) absorbente(s) con las características antes señaladas.
              </p>
            </div>
          )}

          {(project.tipoInfiltracion === 'pozo' || project.tipoInfiltracion === 'ambos') && (
            <div className={`${compact ? 'max-w-[340px]' : 'max-w-[360px]'} mx-auto pt-1`}>
              <table className={compact ? 'text-[10px]' : 'text-[11px]'}>
                <thead>
                  <tr>
                    <th colSpan={2} className="text-center">
                      POZO ABSORBENTE
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>VOLUMEN AGUAS SERVIDAS</td>
                    <td className="text-center">{fmtInt(calc.pozo.volumenAguasServidas)} LT</td>
                  </tr>
                  <tr>
                    <td>TASA DE INFILTRACIÓN</td>
                    <td className="text-center">{calc.pozo.tasaInfiltracion}LT/M2/DIA</td>
                  </tr>
                  <tr className="font-bold">
                    <td>SUP. ABSORCIÓN NECESARIA</td>
                    <td className="text-center">{calc.pozo.supNecesariaRedondeada} M2</td>
                  </tr>
                  <tr>
                    <td>DIÁMETRO ÚTIL POZO</td>
                    <td className="text-center">{fmtNum(project.diametroUtilPozo, 2)} M</td>
                  </tr>
                  <tr>
                    <td>PROF. ÚTIL MÍNIMA</td>
                    <td className="text-center">{fmtNum(calc.pozo.profundidadUtilMin, 2)} M</td>
                  </tr>
                  <tr>
                    <td>PROF. PROYECTADA POZO</td>
                    <td className="text-center">{fmtNum(project.profundidadProyectadaPozo, 2)} M</td>
                  </tr>
                  <tr className="font-bold">
                    <td>SUP. ABSORCIÓN PROYECTADA</td>
                    <td className="text-center">{fmtNum(calc.pozo.supProyectada, 2)} M2</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      ),
    });
  }

  const activeNotasList = project.notas.filter((n) => n.trim());
  const cierreNormalH = 290 + activeNotasList.length * 26 + (qrUrl ? 120 : 0);
  const cierreCompactH = Math.round(cierreNormalH * 0.85);
  flowBlocks.push({
    key: 'cierre',
    normalH: cierreNormalH,
    compactH: cierreCompactH,
    render: (compact) => (
      <div key="cierre-sec" className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
        <div>
          <h2 className="font-bold text-[12.5px] mb-1">
            {calc.sections.conclusiones}.&nbsp;&nbsp;&nbsp;CONCLUSIONES
          </h2>
          <p className="leading-[1.32]">
            {project.conclusionesExtra.trim() ||
              'La red propuesta cumple con los requerimientos establecidos en el RIDAA y con los criterios técnicos considerados en la presente memoria de cálculo.'}
          </p>
        </div>

        <div>
          <h2 className="font-bold text-[12.5px] mb-1">
            {calc.sections.notas}.&nbsp;&nbsp;&nbsp;NOTAS
          </h2>
          <ol className={`list-decimal pl-6 ${compact ? 'space-y-0.5 text-[11px]' : 'space-y-1 text-[11.5px]'}`}>
            {activeNotasList.map((nota, idx) => (
              <li key={idx}>{nota.trim()}</li>
            ))}
          </ol>
        </div>

        {/* Signatures */}
        <div
          className={`grid grid-cols-2 gap-10 ${
            compact ? 'pt-8 pb-2' : 'pt-12 pb-4'
          } text-center text-[11.5px] font-bold`}
        >
          <div>
            <div className="h-14 flex items-end justify-center pb-1">
              {project.firmaImageDataUrl ? (
                <img
                  src={project.firmaImageDataUrl}
                  alt="Firma proyectista"
                  className="max-h-14 max-w-[180px] object-contain"
                />
              ) : (
                <div className="w-48 border-b border-neutral-500" />
              )}
            </div>
            <div>{(project.proyectista || 'NOMBRE PROYECTISTA').toUpperCase()}</div>
            <div>{(project.proyectistaTitulo || 'PROYECTISTA').toUpperCase()}</div>
          </div>
          <div>
            <div className="h-14 flex items-end justify-center pb-1">
              {project.firmaPropietarioImageDataUrl ? (
                <img
                  src={project.firmaPropietarioImageDataUrl}
                  alt="Firma propietario"
                  className="max-h-14 max-w-[180px] object-contain"
                />
              ) : (
                <div className="w-48 border-b border-neutral-500" />
              )}
            </div>
            <div>{(project.propietario || 'NOMBRE PROPIETARIO').toUpperCase()}</div>
            <div>PROPIETARIO</div>
          </div>
        </div>

        {/* QR code bottom right */}
        {qrUrl && (
          <div className={`flex justify-end ${compact ? 'pt-2' : 'pt-4'}`}>
            <div className="text-center">
              <div className="italic text-[11px] mb-1">Datos de contacto</div>
              <img
                src={qrUrl}
                alt="QR Datos de contacto"
                className={compact ? 'w-[86px] h-[86px]' : 'w-[100px] h-[100px]'}
              />
            </div>
          </div>
        )}
      </div>
    ),
  });

  // Pack flowBlocks into balanced pages based on Letter / A4 usable body height
  const pageCapacity = project.formatoPapel === 'a4' ? 830 : 765;
  let currentNodes: React.ReactNode[] = [];
  let usedH = 0;

  for (const block of flowBlocks) {
    const gap = currentNodes.length > 0 ? 18 : 0;
    if (currentNodes.length === 0) {
      const needsCompact = block.normalH > pageCapacity;
      currentNodes.push(block.render(needsCompact));
      usedH = needsCompact ? block.compactH : block.normalH;
    } else if (usedH + gap + block.normalH <= pageCapacity) {
      currentNodes.push(block.render(false));
      usedH += gap + block.normalH;
    } else if (usedH + gap + block.compactH <= pageCapacity) {
      currentNodes.push(block.render(true));
      usedH += gap + block.compactH;
    } else {
      pages.push(<React.Fragment key={`flow-page-${pages.length}`}>{currentNodes}</React.Fragment>);
      const needsCompact = block.normalH > pageCapacity;
      currentNodes = [block.render(needsCompact)];
      usedH = needsCompact ? block.compactH : block.normalH;
    }
  }
  if (currentNodes.length > 0) {
    pages.push(<React.Fragment key={`flow-page-${pages.length}`}>{currentNodes}</React.Fragment>);
  }

  const totalPages = pages.length;

  return (
    <div
      className="print-only-container space-y-6 pb-10"
      style={{
        transform: `scale(${zoom})`,
        transformOrigin: 'top center',
        width: `${Math.round(100 / zoom)}%`,
        marginLeft: `${Math.round((100 - 100 / zoom) / 2)}%`,
      }}
    >
      {pages.map((content, idx) => (
        <PageFrame
          key={idx}
          project={project}
          pageNumber={idx + 1}
          totalPages={totalPages}
        >
          {content}
        </PageFrame>
      ))}
    </div>
  );
}
