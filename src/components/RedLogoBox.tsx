interface RedLogoBoxProps {
  texto: string;
  imageDataUrl?: string | null;
  size?: number;
}

export function RedLogoBox({ texto, imageDataUrl, size = 48 }: RedLogoBoxProps) {
  if (imageDataUrl) {
    return (
      <img
        src={imageDataUrl}
        alt="Logo proyectista"
        style={{ width: size, height: size }}
        className="object-contain border border-neutral-400"
      />
    );
  }

  const display = (texto || 'M|A|S|').trim().slice(0, 7);
  const fontSize =
    display.length <= 4
      ? Math.round(size * 0.34)
      : display.length <= 6
      ? Math.round(size * 0.27)
      : Math.round(size * 0.22);

  return (
    <div
      style={{ width: size, height: size, padding: 2, border: '1px solid #262626' }}
      className="bg-white shrink-0 select-none flex items-center justify-center"
    >
      <div
        style={{ backgroundColor: '#C81014', fontSize }}
        className="w-full h-full flex items-center justify-center text-white font-bold tracking-tight leading-none"
      >
        {display}
      </div>
    </div>
  );
}
