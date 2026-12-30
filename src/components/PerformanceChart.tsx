import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { Icon } from '@/components/Icons';
import { formatDate, num } from '@/lib/format';
import { computeTrendData } from '@/lib/trend';
import type { RoleKey } from '@/lib/types';
import { useDemoStore } from '@/lib/useDemoStore';

export function PerformanceChart({ role, period }: { role: RoleKey; period: 7 | 28 | 90 }) {
  const { activeArtistId, activePublisherId } = useAuth();
  const { data } = useDemoStore();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const [focusIdx, setFocusIdx] = useState<number>(-1);

  const scopedTracks = useMemo(
    () =>
      data.tracks.filter((t) =>
        role === 'artist'
          ? t.artist === activeArtistId
          : role === 'publisher'
            ? t.publisher === activePublisherId
            : true
      ),
    [activeArtistId, activePublisherId, data.tracks, role]
  );

  const { values, sum, growth } = useMemo(() => computeTrendData(scopedTracks, period), [period, scopedTracks]);

  const ticks = useMemo(
    () => Array.from({ length: 7 }, (_, i) => values[Math.round((i * (values.length - 1)) / 6)]),
    [values]
  );

  const draw = useCallback(
    (focus: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(dpr, dpr);

      const max = Math.max(1, ...values.map((p) => p.value));
      const min = Math.min(...values.map((p) => p.value)) * 0.67;
      const points: Array<[number, number]> = values.map(({ value }, i) => [
        5 + (i * (w - 10)) / Math.max(1, values.length - 1),
        h - 6 - ((h - 15) * (value - min)) / Math.max(1, max - min),
      ]);

      ctx.strokeStyle = '#ffffff28';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      for (let i = 0; i < 4; i++) {
        const y = 8 + (i * (h - 12)) / 3;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      const curve = new Path2D();
      curve.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) {
        const [x0, y0] = points[i - 1];
        const [x1, y1] = points[i];
        const bend = (x1 - x0) * 0.42;
        curve.bezierCurveTo(x0 + bend, y0, x1 - bend, y1, x1, y1);
      }

      const area = new Path2D(curve);
      area.lineTo(w - 5, h);
      area.lineTo(5, h);
      area.closePath();

      const gradient = ctx.createLinearGradient(0, 2, 0, h);
      gradient.addColorStop(0, '#d1ff664f');
      gradient.addColorStop(1, '#b1f73a00');
      ctx.fillStyle = gradient;
      ctx.fill(area);
      ctx.strokeStyle = '#d2fb66';
      ctx.lineWidth = 2.6;
      ctx.stroke(curve);

      const safeIdx = focus >= 0 && focus < points.length ? focus : points.length - 1;
      const [x, y] = points[safeIdx];
      const tip = tipRef.current;
      if (tip) {
        if (focus >= 0 && focus < values.length) {
          tip.hidden = false;
          tip.textContent = `${formatDate(values[focus].date)} · ${num(values[focus].value)} lượt`;
          tip.style.left = `${Math.max(0, Math.min(x - tip.offsetWidth / 2, w - tip.offsetWidth))}px`;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.strokeStyle = '#fff8';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          tip.hidden = true;
        }
      }

      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#d6ff74';
      ctx.fill();
      ctx.strokeStyle = '#131612';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    },
    [values]
  );

  useEffect(() => {
    draw(focusIdx);
  }, [draw, focusIdx]);

  useEffect(() => {
    const onResize = () => draw(focusIdx);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [draw, focusIdx]);

  return (
    <section className="performance" aria-label="Biểu đồ lượt nghe">
      <div>
        <p className="metric-title">
          <Icon name="wave" />
          Tổng lượt nghe
        </p>
        <div className="value">{num(sum)}</div>
        <div className="change">
          <strong>
            <Icon name="growth" />+{growth}%
          </strong>{' '}
          so với {period} ngày trước
        </div>
      </div>
      <div className="chart-wrap">
        <canvas
          id="trend"
          ref={canvasRef}
          tabIndex={0}
          aria-label="Lượt nghe theo ngày. Dùng phím trái và phải để xem từng ngày."
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const offsetX = e.clientX - rect.left;
            const idx = Math.max(0, Math.min(period - 1, Math.round((offsetX / rect.width) * (period - 1))));
            setFocusIdx(idx);
          }}
          onPointerLeave={() => setFocusIdx(-1)}
          onBlur={() => setFocusIdx(-1)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault();
              setFocusIdx((prev) => {
                const start = prev < 0 ? period - 1 : prev;
                return Math.min(period - 1, Math.max(0, start + (e.key === 'ArrowLeft' ? -1 : 1)));
              });
            }
          }}
        />
        <div id="tip" ref={tipRef} hidden />
        <div className="ticks">
          {ticks.map((t, i) => (
            <span key={i}>{formatDate(t.date).slice(0, 5)}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
