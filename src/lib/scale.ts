import { useEffect, useState } from 'react';

export interface UiScaleMetrics {
  scale: number;
  width: number;
  height: number;
}

const DESIGN_HEIGHT = 720;
const MIN_DESIGN_WIDTH = 960;

export function getUiScaleMetrics(): UiScaleMetrics {
  if (typeof window === 'undefined') {
    return { scale: 1, width: 1280, height: DESIGN_HEIGHT };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const raw = Math.min(1, vh / DESIGN_HEIGHT, vw / MIN_DESIGN_WIDTH);
  const scale = Number.isFinite(raw) && raw > 0.25 ? raw : 1;
  return {
    scale,
    width: Math.round((vw / scale) * 100) / 100,
    height: Math.round((vh / scale) * 100) / 100,
  };
}

let activeScale = 1;

export function getActiveUiScale(): number {
  return activeScale;
}

export function designRect(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const s = activeScale || 1;
  return {
    left: r.left / s,
    top: r.top / s,
    right: r.right / s,
    bottom: r.bottom / s,
    width: r.width / s,
    height: r.height / s,
  };
}

export function designViewport() {
  const s = activeScale || 1;
  return {
    width: window.innerWidth / s,
    height: window.innerHeight / s,
  };
}

export function useUiScale(): UiScaleMetrics {
  const [metrics, setMetrics] = useState<UiScaleMetrics>(() => {
    const m = getUiScaleMetrics();
    activeScale = m.scale;
    return m;
  });

  useEffect(() => {
    const onResize = () => {
      const next = getUiScaleMetrics();
      activeScale = next.scale;
      setMetrics(next);
    };
    onResize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  return metrics;
}
