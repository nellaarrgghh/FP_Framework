import { useEffect, useRef, type CSSProperties } from "react";
import "./backdrop.css";

// Fixed positions so the sky looks the same on every load (no layout jump on re-render).
const floaters = [
  "cat-2",
  "icon-music-2",
  "heart",
  "cat-7",
  "icon-music",
  "cat-4",
  "heart",
  "cat-9",
  "icon-music-2",
  "cat-11",
  "heart",
  "cat-5",
  "icon-music",
  "cat-1",
  "heart",
  "cat-8",
].map((art, i) => ({
  art,
  x: (i * 37 + 7) % 100,
  size: art.startsWith("cat") ? 30 + ((i * 7) % 3) * 8 : 18 + (i % 3) * 6,
  duration: 18 + ((i * 11) % 14),
  delay: -((i * 2.3) % 30),
  depth: 0.4 + (i % 4) * 0.25,
}));

export default function Backdrop() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty("--mx", (e.clientX / innerWidth - 0.5).toFixed(3));
        el.style.setProperty(
          "--my",
          (e.clientY / innerHeight - 0.5).toFixed(3),
        );
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
    };
  }, []);
  return (
    <div className="bf-sky" ref={ref} aria-hidden="true">
      <div className="bf-sky-grad" />
      <div className="bf-sky-check" />
      <div className="bf-sky-glow" />
      <div className="bf-sky-floaters">
        {floaters.map((f, i) => (
          <span
            key={i}
            style={
              {
                "--x": `${f.x}vw`,
                "--size": `${f.size}px`,
                "--dur": `${f.duration}s`,
                "--delay": `${f.delay}s`,
                "--depth": f.depth,
              } as CSSProperties
            }
          >
            <img src={`/art/${f.art}.png`} alt="" />
          </span>
        ))}
      </div>
      <div className="bf-sky-eq">
        {Array.from({ length: 32 }, (_, i) => (
          <i
            key={i}
            style={
              {
                "--h": `${30 + ((i * 53) % 70)}%`,
                "--t": `${0.4 + ((i * 7) % 5) * 0.12}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
