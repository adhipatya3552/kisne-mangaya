import { useEffect, useState } from "react";
import {
  Copy,
  Link2,
  Trash2,
  MessageCircle,
  ExternalLink,
  Check,
} from "lucide-react";
import { useT, Alert } from "./common.tsx";
import { api, create } from "./share.ts";
import type { Reading } from "./domain.ts";
export type LinkInfo = Awaited<ReturnType<typeof create>>;
export function SharePanel({
  orders,
  link,
  onChange,
  lock,
}: {
  orders: Reading[];
  link: LinkInfo | null;
  onChange: (info: LinkInfo | null) => void;
  lock: (active: boolean) => void;
}) {
  const [hours, setHours] = useState("24"),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [error, setError] = useState("");
  const t = useT();
  const local = location.protocol !== "https:";
  useEffect(() => {
    setError("");
    setStatus("");
  }, [link]);
  useEffect(() => {
    if (!link) return;
    const timer = setTimeout(
      () => onChange(null),
      Math.max(0, link.expires - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [link, onChange]);
  async function run() {
    setBusy(true);
    lock(true);
    setError("");
    try {
      if (link) {
        await api("revoke", { token: link.owner });
        onChange(null);
      } else
        onChange(
          await create(
            orders.map((r) => r.facts),
            Number(hours),
          ),
        );
    } catch (e) {
      setError(
        e instanceof Error && e.message === "429"
          ? t("Too many requests. Wait one minute.", "एक मिनट बाद कोशिश करें।")
          : t(
              "Could not update the link. Check the server and try again.",
              "लिंक अपडेट नहीं हुआ। फिर कोशिश करें।",
            ),
      );
    } finally {
      lock(false);
      setBusy(false);
    }
  }
  if (link)
    return (
      <div className="shared">
        <h2>
          <Check />
          {t("Delivery card ready", "डिलीवरी कार्ड तैयार")}
        </h2>
        <p>
          {t("Expires", "समाप्ति")} ·{" "}
          {new Date(link.expires).toLocaleString("en-IN")}
        </p>
        <input
          aria-label="Delivery link"
          readOnly
          value={link.url}
          onFocus={(e) => e.target.select()}
        />
        <div className="actions">
          <button
            className="primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link.url);
                setStatus(t("Link copied", "कॉपी हो गया"));
              } catch {
                setStatus(
                  t(
                    "Select the link and copy it manually.",
                    "लिंक चुनकर कॉपी करें।",
                  ),
                );
              }
            }}
          >
            <Copy />
            {t("Copy link", "लिंक कॉपी करें")}
          </button>
          <a
            className="outline"
            href={link.url}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink />
            {t("Preview card", "कार्ड देखें")}
          </a>
          {!local && (
            <a
              className="outline"
              href={
                "https://wa.me/?text=" +
                encodeURIComponent(
                  t(
                    "Use this card to check my delivery. ",
                    "इस कार्ड से मेरा पार्सल जाँचें। ",
                  ) + link.url,
                )
              }
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle />
              WhatsApp
            </a>
          )}
        </div>
        {status && <p role="status">{status}</p>}
        {local && (
          <Alert>
            {t(
              "Local preview only. To share across phones or via WhatsApp, run this app on a public HTTPS address.",
              "यह लिंक सिर्फ़ यहाँ चलेगा। दूसरे फ़ोन और WhatsApp के लिए सार्वजनिक HTTPS पता चाहिए।",
            )}
          </Alert>
        )}
        <p className="hint">
          {t(
            "Anyone with the complete link can view these details. Keep this tab open to revoke it. Revoking stops new lookups, but cannot erase copies.",
            "पूरा लिंक पाने वाला कोई भी व्यक्ति जानकारी देख सकता है। लिंक बंद करने के लिए यह टैब खुला रखें। पुरानी कॉपी नहीं मिटेगी।",
          )}
        </p>
        <button disabled={busy} className="danger-link" onClick={run}>
          <Trash2 />
          {t("Revoke link", "लिंक बंद करें")}
        </button>
        {error && <Alert>{error}</Alert>}
      </div>
    );
  return (
    <>
      <p className="hint">
        {t(
          "Only IDs, payment types and amounts go in the card. Share it privately with the person receiving your parcels.",
          "कार्ड में सिर्फ़ आईडी, भुगतान का तरीका और राशि होगी। इसे सिर्फ़ पार्सल लेने वाले को भेजें।",
        )}
      </p>
      <div className="bottom">
        <label>
          {t("Link expires in", "लिंक की अवधि")}
          <select value={hours} onChange={(e) => setHours(e.target.value)}>
            {[1, 24, 72].map((h) => (
              <option key={h} value={h}>
                {h} {t(h === 1 ? "hour" : "hours", "घंटे")}
              </option>
            ))}
          </select>
        </label>
        <button
          className="primary"
          disabled={busy || !orders.length}
          onClick={run}
        >
          <Link2 />
          {busy
            ? t("Creating…", "बन रहा है…")
            : t("Create private link", "निजी लिंक बनाएँ")}
        </button>
      </div>
      {error && <Alert>{error}</Alert>}
    </>
  );
}
