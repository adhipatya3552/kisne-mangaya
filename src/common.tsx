import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { X, LockKeyhole, Barcode, TriangleAlert } from "lucide-react";
import { money, type Facts, type Reading } from "./domain.ts";

export const Hindi = createContext(false);
export function useT() {
  const hi = useContext(Hindi);
  return (en: string, hindi: string) => (hi ? hindi : en);
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useT();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-body">
        <div className="row">
          <h2 id="modal-title">{title}</h2>
          <button
            type="button"
            className="icon"
            aria-label={t("Close", "बंद करें")}
            onClick={close}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Privacy() {
  const t = useT();
  return (
    <div className="privacy">
      <LockKeyhole size={15} />
      {t(
        "Images stay on this device. Shared cards are encrypted.",
        "तस्वीरें इसी डिवाइस पर रहती हैं। साझा कार्ड एन्क्रिप्टेड हैं।",
      )}
    </div>
  );
}
export function Alert({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="alert">
      <TriangleAlert size={18} />
      <div>{children}</div>
    </div>
  );
}
export function Price({ f }: { f: Facts }) {
  const t = useT();
  return f.mode === "prepaid" ? (
    <>{t("Prepaid", "पहले भुगतान")} · ₹0</>
  ) : (
    <>
      {f.mode === "cod" ? t("COD", "कैश") : t("Unknown", "अज्ञात")} ·{" "}
      {money(f.amount)}
    </>
  );
}
export function RefText({ f }: { f: Facts }) {
  const t = useT();
  return (
    <span className="ref">
      {[
        f.awb ? "AWB " + f.awb : "",
        f.order ? t("Order ", "ऑर्डर ") + f.order : "",
      ]
        .filter(Boolean)
        .join(" · ") || t("No readable ID", "आईडी उपलब्ध नहीं")}
    </span>
  );
}
export function Evidence({ r, open = false }: { r: Reading; open?: boolean }) {
  const t = useT();
  if (!r.photo && !r.lines.length) return null;
  return (
    <details open={open} className="evidence">
      <summary>{t("View source evidence", "मूल जानकारी देखें")}</summary>
      {r.photo && (
        <img
          src={r.photo}
          alt={t("Source document with highlighted lines", "पहचानी गई पंक्तियाँ")}
        />
      )}
      {r.barcode && (
        <div className="barcode">
          <Barcode size={18} />
          Code 128 · {r.barcode}
        </div>
      )}
      {r.lines.map((l, i) =>
        r.evidence.includes(i) ? <mark key={i}>{l}</mark> : null,
      )}
      {!r.evidence.length && (
        <p>{t("No usable fields found.", "जानकारी नहीं मिली।")}</p>
      )}
    </details>
  );
}
