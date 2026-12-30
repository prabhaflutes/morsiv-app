import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QRVisualProps {
  seed: string;
  size?: number;
}

/** Real scannable QR code rendered as crisp high-contrast SVG */
export const QRVisual: React.FC<QRVisualProps> = ({ seed, size = 148 }) => {
  const [svgDataUrl, setSvgDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(seed, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: Math.max(256, size * 2),
      color: {
        dark: '#1F2937',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setSvgDataUrl(url);
      })
      .catch(() => {
        if (active) setSvgDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [seed, size]);

  return (
    <div
      className="inline-flex items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm"
      style={{ width: size, height: size }}
    >
      {svgDataUrl ? (
        <img
          src={svgDataUrl}
          alt={`QR code for ${seed}`}
          className="h-full w-full rounded-lg object-contain"
          style={{ imageRendering: 'pixelated' }}
        />
      ) : (
        <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
      )}
    </div>
  );
};
