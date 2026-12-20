import { useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { createBandSocket } from "./api/socket";
import { authApi, tokenStorage } from "./api/client";
import type { Beatmap, BeatmapChart, UserSummary } from "./types/api.types";
import AuthView from "./AuthView";
import ProfileView from "./ProfileView";
import GameView from "./GameView";
import Library from "./Library";
import Backdrop from "./Backdrop";
import MenuView from "./MenuView";
import BandView from "./BandView";
import StudioView from "./StudioView";
import ForumView from "./ForumView";
import ModerationView from "./ModerationView";
import SettingsView from "./SettingsView";

type Screen =
  | "library"
  | "auth"
  | "profile"
  | "game"
  | "menu"
  | "band"
  | "studio"
  | "forum"
  | "moderation"
  | "settings";

export default function App() {
  const [screen, setScreen] = useState<Screen>("library");
  const [user, setUser] = useState<UserSummary | null>(null);
  const [guest, setGuest] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [game, setGame] = useState<{
    beatmap: Beatmap;
    chart: BeatmapChart;
    band?: { roomCode: string; startsAt: number };
  } | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const bandSocket = () => (socketRef.current ??= createBandSocket());
  const leaveBand = () => socketRef.current?.disconnect();
  useEffect(() => {
    const expired = () => {
      tokenStorage.clear();
      setUser(null);
      setGuest(true);
      setScreen((s) =>
        s === "profile" || s === "moderation" ? "library" : s,
      );
    };
    window.addEventListener("beatforge:session-expired", expired);
    return () =>
      window.removeEventListener("beatforge:session-expired", expired);
  }, []);

  useEffect(() => {
    let active = true;
    if (!tokenStorage.getRefreshToken()) {
      setSessionReady(true);
      return;
    }
    void authApi
      .restore()
      .then((result) => {
        if (active) setUser(result);
      })
      .catch(() => {
        if (active) tokenStorage.clear();
      })
      .finally(() => {
        if (active) setSessionReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function signOut() {
    try {
      await authApi.logout();
    } catch {
      /* Local sign-out still succeeds offline. */
    }
    tokenStorage.clear();
    setUser(null);
    setGuest(false);
    setScreen("library");
  }

  return (
    <>
      {screen !== "game" && <Backdrop />}
      <div hidden={screen !== "library"}>
        <Library
          user={user}
          guest={guest}
          active={screen === "library"}
          sessionReady={sessionReady}
          onSignIn={() => setScreen("auth")}
          onMenu={() => setScreen("menu")}
          onProfile={() => setScreen("profile")}
          onSignOut={() => void signOut()}
          onPlay={(beatmap, chart) => {
            setGame({ beatmap, chart });
            setScreen("game");
          }}
        />
      </div>
      {screen === "menu" && (
        <MenuView
          user={user}
          guest={guest}
          onSongbook={() => setScreen("library")}
          onBand={() => setScreen("band")}
          onStudio={() => setScreen("studio")}
          onForum={() => setScreen("forum")}
          onSettings={() => setScreen("settings")}
          onModeration={() => setScreen("moderation")}
          onProfile={() => setScreen("profile")}
          onSignIn={() => setScreen("auth")}
        />
      )}
      {screen === "studio" && (
        <StudioView
          user={user}
          onHome={() => setScreen("menu")}
          onSignIn={() => setScreen("auth")}
        />
      )}
      {screen === "forum" && (
        <ForumView
          user={user}
          onHome={() => setScreen("menu")}
          onSignIn={() => setScreen("auth")}
        />
      )}
      {screen === "moderation" && (
        <ModerationView user={user} onHome={() => setScreen("menu")} />
      )}
      {screen === "settings" && (
        <SettingsView
          user={user}
          onHome={() => setScreen("menu")}
          onSignIn={() => setScreen("auth")}
          onUpdate={setUser}
        />
      )}
      {screen === "band" && (
        <BandView
          user={user}
          socket={bandSocket()}
          onHome={() => {
            leaveBand();
            setScreen("menu");
          }}
          onSignIn={() => {
            leaveBand();
            setScreen("auth");
          }}
          onStart={(beatmap, chart, room, startsAt) => {
            setGame({
              beatmap,
              chart,
              band: { roomCode: room.code, startsAt },
            });
            setScreen("game");
          }}
        />
      )}
      {screen === "auth" && (
        <AuthView
          onSuccess={(u) => {
            setUser(u);
            setGuest(false);
            setScreen("library");
          }}
          onGuest={() => {
            tokenStorage.clear();
            setUser(null);
            setGuest(true);
            setScreen("library");
          }}
          onBack={() => setScreen("library")}
        />
      )}
      {screen === "profile" && user && (
        <ProfileView
          user={user}
          onBack={() => setScreen("library")}
          onUpdate={setUser}
        />
      )}
      {screen === "game" && game && (
        <GameView
          beatmap={game.beatmap}
          chart={game.chart}
          user={user}
          band={game.band && { ...game.band, socket: bandSocket() }}
          onExit={() => {
            const fromBand = !!game.band;
            if (fromBand) leaveBand();
            setGame(null);
            setScreen(fromBand ? "band" : "library");
            if (user)
              void authApi.restore().then((u) => {
                if (u) setUser(u);
              });
          }}
        />
      )}
    </>
  );
}
