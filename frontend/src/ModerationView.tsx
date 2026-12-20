import { useEffect, useState } from "react";
import { beatmapsApi, usersApi } from "./api/client";
import { Notebook, PageHead } from "./Notebook";
import type {
  Beatmap,
  CreatorRequestItem,
  UserSummary,
} from "./types/api.types";

type Props = {
  user: UserSummary | null;
  onHome: () => void;
};

export default function ModerationView({ user, onHome }: Props) {
  const [requests, setRequests] = useState<CreatorRequestItem[]>([]);
  const [maps, setMaps] = useState<Beatmap[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const isAdmin = user?.role === "ADMIN";
  const isStaff = isAdmin || user?.role === "MODERATOR";

  async function loadData() {
    if (!isStaff) return;
    setLoading(true);
    setError("");
    try {
      const [mapRes, reqRes] = await Promise.all([
        beatmapsApi.list({ limit: 30 }),
        isAdmin ? usersApi.listCreatorRequests() : Promise.resolve([]),
      ]);
      setMaps(mapRes.data);
      setRequests(reqRes);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not load moderation queue.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, [user?.id, user?.role]);

  async function reviewRequest(id: string, status: "APPROVED" | "REJECTED") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await usersApi.reviewCreatorRequest(id, {
        status,
        adminNote:
          status === "APPROVED"
            ? "Approved by BeatForge Admin."
            : "Please submit additional playable charts before reapplying.",
      });
      setNotice(`Creator request marked ${status}. Email notification sent.`);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update request.");
    } finally {
      setBusy(false);
    }
  }

  async function setMapStatus(
    id: string,
    status: "RANKED" | "FLAGGED" | "UNRANKED",
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await beatmapsApi.updateStatus(id, status);
      setNotice(`Beatmap status updated to ${status}.`);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update beatmap.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteMap(id: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await beatmapsApi.remove(id);
      setNotice("Beatmap removed.");
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete beatmap.");
    } finally {
      setBusy(false);
    }
  }

  if (!isStaff) {
    return (
      <Notebook
        onHome={onHome}
        homeLabel="Menu"
        left={
          <>
            <PageHead title="Moderation" note="Restricted" />
            <p>Only Moderators and Admins can access this page.</p>
            <button type="button" className="nb-btn" onClick={onHome}>
              Back to menu
            </button>
          </>
        }
        right={<PageHead title="Access denied" note="403" />}
      />
    );
  }

  return (
    <Notebook
      onHome={onHome}
      homeLabel="Menu"
      left={
        <>
          <PageHead
            title="Creator requests"
            note={isAdmin ? `${requests.length} total` : "Admin only"}
          />
          {error && (
            <div className="nb-msg" role="alert">
              {error}
            </div>
          )}
          {notice && <div className="nb-msg nb-ok">{notice}</div>}

          {!isAdmin ? (
            <p>
              Moderator accounts can flag or delete flagged beatmaps and lock/pin
              forum threads. Creator verification requires Admin role.
            </p>
          ) : loading ? (
            <p>Loading requests...</p>
          ) : requests.length === 0 ? (
            <p>No creator verification applications yet.</p>
          ) : (
            <div className="nb-list">
              {requests.map((r, i) => (
                <div
                  key={r.id}
                  className="nb-item"
                  style={{ ["--i" as any]: i }}
                >
                  <img src="/art/cat-11.png" alt="" />
                  <div>
                    <strong>
                      {r.user?.username ?? "player"} ({r.status})
                    </strong>
                    <p>{r.reason}</p>
                    {r.portfolioUrl && <small>{r.portfolioUrl}</small>}
                  </div>
                  <div className="nb-row">
                    {r.status === "PENDING" && (
                      <>
                        <button
                          type="button"
                          className="nb-btn nb-mint"
                          disabled={busy}
                          onClick={() => void reviewRequest(r.id, "APPROVED")}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="nb-btn nb-pink"
                          disabled={busy}
                          onClick={() => void reviewRequest(r.id, "REJECTED")}
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      }
      right={
        <>
          <PageHead title="Beatmap moderation" note={`${maps.length} maps`} />
          {loading ? (
            <p>Loading beatmaps...</p>
          ) : maps.length === 0 ? (
            <p>No beatmaps found.</p>
          ) : (
            <div className="nb-list">
              {maps.map((m, i) => (
                <div
                  key={m.id}
                  className="nb-item"
                  style={{ ["--i" as any]: i }}
                >
                  <img src="/art/cat-6.png" alt="" />
                  <div>
                    <strong>{m.title}</strong>
                    <div>
                      <small>
                        {m.artist} · {m.status} · by{" "}
                        {m.creator?.username ?? "creator"}
                      </small>
                    </div>
                  </div>
                  <div className="nb-row">
                    {isAdmin && m.status !== "RANKED" && (
                      <button
                        type="button"
                        className="nb-btn nb-mint"
                        disabled={busy}
                        onClick={() => void setMapStatus(m.id, "RANKED")}
                      >
                        Rank
                      </button>
                    )}
                    {m.status !== "FLAGGED" && (
                      <button
                        type="button"
                        className="nb-btn nb-yellow"
                        disabled={busy}
                        onClick={() => void setMapStatus(m.id, "FLAGGED")}
                      >
                        Flag
                      </button>
                    )}
                    {(isAdmin || m.status === "FLAGGED") && (
                      <button
                        type="button"
                        className="nb-btn nb-pink"
                        disabled={busy}
                        onClick={() => void deleteMap(m.id)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      }
    />
  );
}
