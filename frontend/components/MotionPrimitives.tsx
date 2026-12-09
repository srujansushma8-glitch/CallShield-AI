"use client";

import React, { useEffect, useRef, useState } from "react";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function RevealSection({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (prefersReducedMotion() || typeof IntersectionObserver !== "function") {
      const frame = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.12 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        visible ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function TaglineReveal({ lines }: { lines: string[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const wordsPerLine = lines.map((line) => line.split(" "));
  const totalWords = wordsPerLine.reduce((acc, arr) => acc + arr.length, 0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      const frame = window.requestAnimationFrame(() => {
        setReducedMotion(true);
        setRevealedCount(totalWords);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (typeof IntersectionObserver !== "function") {
      const frame = window.requestAnimationFrame(() => setRevealedCount(totalWords));
      return () => window.cancelAnimationFrame(frame);
    }

    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Trigger line moves smoothly across the middle viewport band
      const start = vh * 0.85;
      const end = vh * 0.32;
      const raw = (start - rect.top) / Math.max(1, start - end);
      const clamped = Math.min(1, Math.max(0, raw));
      const count = Math.round(clamped * totalWords);
      setRevealedCount((prev) => (count > prev ? count : prev));
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          onScroll();
        }
      },
      { threshold: 0.05 }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [totalWords]);

  let runningIndex = 0;

  return (
    <div ref={containerRef} className="max-w-[680px]">
      <h2 className="heading-2 text-[var(--text-primary)]">
        {wordsPerLine.map((lineWords, lineIdx) => (
          <span key={lineIdx} className="block">
            {lineWords.map((word, wordIdx) => {
              const idx = runningIndex++;
              const active = reducedMotion || idx < revealedCount;
              return (
                <span
                  key={`${lineIdx}-${wordIdx}`}
                  className={`inline-block transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    active ? "opacity-100" : "opacity-60"
                  }`}
                >
                  {word}
                  {wordIdx < lineWords.length - 1 ? "\u00A0" : ""}
                </span>
              );
            })}
          </span>
        ))}
      </h2>
    </div>
  );
}
