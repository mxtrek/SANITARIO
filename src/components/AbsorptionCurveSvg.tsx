import { TABLA_ABSORCION, lookupAbsorcion } from '../lib/normativa';

interface AbsorptionCurveSvgProps {
  measuredMinutes: number;
  mode?: 'dren' | 'pozo' | 'ambos';
  compact?: boolean;
}

export function AbsorptionCurveSvg({
  measuredMinutes,
  mode = 'ambos',
  compact = false,
}: AbsorptionCurveSvgProps) {
  const w = 520;
  const h = compact ? 185 : 220;
  const padL = 44;
  const padR = 18;
  const padT = 22;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxMin = 60;
  const maxRate = 220;

  const xPos = (m: number) => padL + (m / maxMin) * plotW;
  const yPos = (r: number) => padT + plotH - (r / maxRate) * plotH;

  const pozoPath = TABLA_ABSORCION.map(
    (p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(p.minutos).toFixed(1)} ${yPos(p.pozo).toFixed(1)}`
  ).join(' ');

  const drenPoints = TABLA_ABSORCION.filter((p) => p.dren !== null);
  const drenPath = drenPoints
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xPos(p.minutos).toFixed(1)} ${yPos(p.dren as number).toFixed(1)}`
    )
    .join(' ');

  const clamped = Math.max(1, Math.min(60, Math.round(measuredMinutes)));
  const current = lookupAbsorcion(clamped);

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto bg-white border border-slate-300"
      role="img"
      aria-label="Curvas de prueba de absorción para pozo y dren absorbente"
    >
      <text x={w / 2} y={14} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0f172a">
        CURVAS PRUEBA DE ABSORCIÓN PARA INFILTRACIÓN (L/m²/día vs. min)
      </text>

      {/* Horizontal grid */}
      {[0, 40, 80, 120, 160, 200].map((r) => (
        <g key={r}>
          <line
            x1={padL}
            y1={yPos(r)}
            x2={padL + plotW}
            y2={yPos(r)}
            stroke="#e2e8f0"
            strokeWidth="1"
          />
          <text
            x={padL - 6}
            y={yPos(r) + 3}
            textAnchor="end"
            fontSize="9"
            fill="#475569"
            fontFamily="IBM Plex Mono, monospace"
          >
            {r}
          </text>
        </g>
      ))}

      {/* Vertical grid */}
      {[0, 10, 20, 30, 40, 50, 60].map((m) => (
        <g key={m}>
          <line
            x1={xPos(m)}
            y1={padT}
            x2={xPos(m)}
            y2={padT + plotH}
            stroke="#e2e8f0"
            strokeWidth="1"
          />
          <text
            x={xPos(m)}
            y={padT + plotH + 13}
            textAnchor="middle"
            fontSize="9"
            fill="#475569"
            fontFamily="IBM Plex Mono, monospace"
          >
            {m}
          </text>
        </g>
      ))}

      {/* Axes */}
      <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#0f172a" strokeWidth="1.2" />
      <line
        x1={padL}
        y1={padT + plotH}
        x2={padL + plotW}
        y2={padT + plotH}
        stroke="#0f172a"
        strokeWidth="1.2"
      />

      {/* Curves */}
      <path d={pozoPath} fill="none" stroke="#0f172a" strokeWidth={mode === 'pozo' ? 2.2 : 1.7} />
      <path
        d={drenPath}
        fill="none"
        stroke="#b91c1c"
        strokeWidth={mode === 'dren' ? 2.2 : 1.7}
        strokeDasharray="5 3"
      />

      {/* Vertical marker for measured time */}
      <line
        x1={xPos(clamped)}
        y1={padT}
        x2={xPos(clamped)}
        y2={padT + plotH}
        stroke="#64748b"
        strokeWidth="1"
        strokeDasharray="3 3"
      />

      {(mode === 'pozo' || mode === 'ambos') && (
        <circle cx={xPos(clamped)} cy={yPos(current.pozo)} r="3.8" fill="#0f172a" />
      )}
      {(mode === 'dren' || mode === 'ambos') && current.dren !== null && (
        <circle cx={xPos(clamped)} cy={yPos(current.dren)} r="3.8" fill="#b91c1c" />
      )}

      {/* Axis label */}
      <text x={padL + plotW / 2} y={h - 6} textAnchor="middle" fontSize="9.5" fill="#334155">
        Tiempo de descenso de 2,5 cm (minutos)
      </text>

      {/* Legend */}
      <g transform={`translate(${padL + plotW - 155}, ${padT + 8})`}>
        <rect x="0" y="0" width="150" height="36" fill="white" fillOpacity="0.9" stroke="#cbd5e1" />
        <line x1="8" y1="12" x2="26" y2="12" stroke="#0f172a" strokeWidth="1.8" />
        <text x="32" y="15" fontSize="8.8" fill="#0f172a">
          Pozo ({current.pozo} L/m²/d)
        </text>
        <line
          x1="8"
          y1="26"
          x2="26"
          y2="26"
          stroke="#b91c1c"
          strokeWidth="1.8"
          strokeDasharray="5 3"
        />
        <text x="32" y="29" fontSize="8.8" fill="#b91c1c">
          Dren ({current.dren !== null ? `${current.dren} L/m²/d` : 'N/A >50 min'})
        </text>
      </g>
    </svg>
  );
}
