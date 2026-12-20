import type { ReactNode } from "react";
import "./notebook.css";

// Shared frame for the menu-style pages: songbook header + a two-page book
// that stacks into one scrolling page on phones.
export function Notebook({
  onHome,
  homeLabel,
  left,
  right,
}: {
  onHome: () => void;
  homeLabel: string;
  left: ReactNode;
  right: ReactNode;
}) {
  return (
    <div className="bf-library nb">
      <header className="bf-top">
        <a
          className="bf-brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onHome();
          }}
        >
          <img src="/art/brand-cat.png" alt="" />
          <span>
            Beat<span>Forge</span>
          </span>
        </a>
        <button className="bf-account" onClick={onHome}>
          <img className="bf-menu-icon" src="/art/icon-menu.png" alt="" />
          {homeLabel}
        </button>
      </header>
      <main className="bf-book nb-book">
        <section className="nb-page">{left}</section>
        <div className="bf-binding" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <section className="nb-page">{right}</section>
      </main>
    </div>
  );
}

export function PageHead({ title, note }: { title: string; note?: ReactNode }) {
  return (
    <div className="nb-head">
      <h1>{title}</h1>
      {note && <span>{note}</span>}
    </div>
  );
}

export function Hero({ art }: { art: number }) {
  return (
    <div className="nb-hero">
      <img src={`/art/covers/${art}.png`} alt="" />
    </div>
  );
}

