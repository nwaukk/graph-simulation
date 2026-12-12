import { useEffect, useRef } from 'react';
import katex from 'katex';

interface KatexFormulaProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
  fallbackText?: string;
}

export function KatexFormula({
  latex,
  displayMode = false,
  className = '',
  fallbackText = '',
}: KatexFormulaProps) {
  const containerRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!latex.trim()) {
      el.textContent = fallbackText;
      return;
    }
    try {
      katex.render(latex, el, {
        throwOnError: false,
        displayMode,
        strict: 'ignore',
      });
    } catch {
      el.textContent = fallbackText || latex;
    }
  }, [displayMode, fallbackText, latex]);

  return (
    <span
      ref={containerRef}
      className={className}
      aria-label={fallbackText || latex || undefined}
    />
  );
}
