import type { CSSProperties } from "react";
import type { UserSummary } from "./types/api.types";
import { Hero, Notebook, PageHead } from "./Notebook";

type Props = {
  user: UserSummary | null;
  guest: boolean;
  onSongbook: () => void;
  onBand: () => void;
  onStudio: () => void;
  onForum: () => void;
  onSettings: () => void;
  onModeration: () => void;
  onProfile: () => void;
  onSignIn: () => void;
};

export default function MenuView({
  user,
  guest,
  onSongbook,
  onBand,
  onStudio,
  onForum,
  onSettings,
  onModeration,
  onProfile,
  onSignIn,
}: Props) {
  const tiles: [string, string, string, () => void][] = [
    ["Songbook", "cat-3", "nb-sky", onSongbook],
    ["Band rooms", "cat-0", "nb-yellow", onBand],
    ["Beatmap studio", "cat-6", "nb-pink", onStudio],
    ["Community", "cat-9", "nb-mint", onForum],
    user
      ? ["My profile", "cat-7", "nb-sky", onProfile]
      : ["Sign in", "cat-10", "nb-sky", onSignIn],
    ["Settings", "cat-8", "nb-yellow", onSettings],
  ];
  if (user?.role === "ADMIN" || user?.role === "MODERATOR") {
    tiles.push(["Moderation", "cat-11", "nb-mint", onModeration]);
  }

  return (
    <Notebook
      onHome={onSongbook}
      homeLabel="Songbook"
      left={
        <>
          <PageHead
            title="BeatForge"
            note={
              user
                ? `${user.username} · Lv. ${user.level}`
                : guest
                  ? "Guest"
                  : "Player menu"
            }
          />
          <Hero art={5} />
          <h2>Pick your next song</h2>
          <p>Choose a chart to play alone or take a part in a band.</p>
          <div className="nb-row">
            <button className="nb-btn nb-pink" onClick={onSongbook}>
              Open songbook
            </button>
            <button className="nb-btn nb-yellow" onClick={onBand}>
              Join a band
            </button>
          </div>
        </>
      }
      right={
        <>
          <PageHead title="My notebook" note="Jump to a page" />
          <div className="nb-tiles">
            {tiles.map(([name, art, tone, go], i) => (
              <button
                key={name}
                className={"nb-tile " + tone}
                onClick={go}
                style={{ "--i": i } as CSSProperties}
              >
                <img src={`/art/${art}.png`} alt="" />
                {name}
              </button>
            ))}
          </div>
          {guest && <p>Guest play · scores and favorites are not saved.</p>}
        </>
      }
    />
  );
}
