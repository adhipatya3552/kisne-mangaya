import { useState, useRef, useContext, useEffect } from "react";
import { installed, reviewPhoto } from "./vision.ts";
import {
  Camera,
  FileUp,
  FileText,
  ScanLine,
  Upload,
  ClipboardPaste,
  PenLine,
  LoaderCircle,
  Check,
  ArrowRight,
  Trash2,
} from "lucide-react";
import {
  manual,
  digits,
  needsReview,
  validId,
  validFacts,
  paise,
  type Reading,
  type Facts,
} from "./domain.ts";
import { Evidence, Modal, Alert, Hindi, useT } from "./common.tsx";
import { extract } from "./extract.ts";
import { scan } from "./scan.ts";

export function FileButton({
  camera = false,
  onFile,
}: {
  camera?: boolean;
  onFile: (file: File) => void;
}) {
  const t = useT(),
    ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        type="file"
        hidden
        aria-label={camera ? "Camera" : "Upload"}
        ref={ref}
        accept="image/jpeg,image/png,image/webp"
        capture={camera ? "environment" : undefined}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onFile(f);
        }}
      />
      <button
        type="button"
        className="soft"
        onClick={() => ref.current?.click()}
      >
        {camera ? <Camera /> : <FileUp />}
        {camera ? t("Take photo", "फ़ोटो लें") : t("Upload image", "फ़ोटो चुनें")}
      </button>
    </>
  );
}
export function Drop({
  label,
  edit,
  onFile,
}: {
  label: boolean;
  edit: (mode: "text" | "manual") => void;
  onFile: (file: File) => void;
}) {
  const t = useT(),
    [over, setOver] = useState(false);
  const Icon = label ? ScanLine : FileText;
  return (
    <section className={"drop-section " + (label ? "label" : "order")}>
      <h3>
        <span className="step">{label ? 2 : 1}</span>
        {label
          ? t("Parcel label", "पार्सल लेबल")
          : t("Order confirmation", "ऑर्डर की पुष्टि")}
      </h3>
      <div
        className={"drop " + (over ? "over" : "")}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f) onFile(f);
        }}
      >
        <button
          className="bigpick"
          type="button"
          onClick={(e) =>
            e.currentTarget.parentElement?.querySelector("input")?.click()
          }
        >
          <span className="docicon">
            <Icon />
            <span>
              <Upload size={12} />
            </span>
          </span>
          <strong>
            {label
              ? t("Upload shipping label", "लेबल की तस्वीर डालें")
              : t("Upload order screenshot", "ऑर्डर का स्क्रीनशॉट डालें")}
          </strong>
          <small>
            {t("Drag & drop or ", "खींचकर छोड़ें या ")}
            <b>{t("browse files", "फ़ाइल चुनें")}</b>
          </small>
        </button>
        <input
          type="file"
          hidden
          aria-label={label ? "Parcel label image" : "Order confirmation image"}
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) onFile(f);
          }}
        />
        <div className="alt">
          {label ? (
            <FileButton camera onFile={onFile} />
          ) : (
            <button className="soft" onClick={() => edit("text")}>
              <ClipboardPaste />
              {t("Paste text", "टेक्स्ट डालें")}
            </button>
          )}
          <button className="soft" onClick={() => edit("manual")}>
            <PenLine />
            {t("Enter manually", "खुद भरें")}
          </button>
        </div>
      </div>
    </section>
  );
}
export type EditorState = {
  index: number;
  mode: "manual" | "text" | "image";
  file?: File;
  previous?: Reading;
};
function VisionHint({ reading }: { reading: Reading }) {
  const [ready, setReady] = useState(false),
    [pending, setPending] = useState(false);
  const [line, setLine] = useState<number | null>(null);
  const cancel = useRef(new AbortController());
  const t = useT();
  useEffect(() => {
    void installed().then(setReady);
    return () => cancel.current.abort();
  }, []);
  if (!ready) return null;
  async function review() {
    setPending(true);
    try {
      const signal = AbortSignal.any([
        cancel.current.signal,
        AbortSignal.timeout(15000),
      ]);
      const suggestion = await reviewPhoto(reading, signal);
      setLine(suggestion?.index ?? -1);
    } catch {
      setLine(-1);
    } finally {
      setPending(false);
    }
  }
  if (line !== null)
    return (
      <p className="hint">
        {line < 0 ? (
          t(
            "No clear amount found. Check the source.",
            "राशि साफ़ नहीं है। मूल जाँचें।",
          )
        ) : (
          <>
            {t(
              "On-device AI suggests checking this line. Verify it yourself.",
              "डिवाइस के AI ने यह पंक्ति चुनी है। खुद जाँचें।",
            )}{" "}
            <mark>{reading.lines[line]}</mark>
          </>
        )}
      </p>
    );
  return (
    <button className="soft" disabled={pending} onClick={review}>
      {pending
        ? t("Reviewing…", "देख रहे हैं…")
        : t(
            "Find payment line with on-device AI",
            "डिवाइस के AI से भुगतान की पंक्ति खोजें",
          )}
    </button>
  );
}
export function Editor({
  editor,
  close,
  save,
  remove,
}: {
  editor: EditorState;
  close: () => void;
  save: (r: Reading) => string | undefined;
  remove?: () => void;
}) {
  const hi = useContext(Hindi),
    t = useT(),
    label = editor.index === -1;
  const [r, setR] = useState(editor.previous || manual),
    [tab, setTab] = useState(editor.mode),
    [raw, setRaw] = useState(
      editor.mode === "text" ? editor.previous?.lines.join("\n") || "" : "",
    ),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  const drafts = useRef<Partial<Record<EditorState["mode"], Reading>>>({});
  const [bilingual, setBilingual] = useState(editor.previous?.bilingual ?? hi);
  const [file, setFile] = useState(editor.file ?? editor.previous?.original);
  const current = useRef<object>({});
  const f = r.facts;
  async function read(file: File, both = bilingual) {
    const task = {};
    current.current = task;
    setFile(file);
    setBusy(true);
    setErr("");
    setTab("image");
    try {
      const data = await scan(file, both, label ? "label" : "order");
      if (current.current === task) setR(data);
    } catch (e) {
      if (current.current === task) {
        setR(manual());
        setErr(
          e instanceof Error && e.message === "file"
            ? t(
                "Use a JPG, PNG or WebP under 10 MB and 40 MP.",
                "10 MB और 40 MP तक की JPG, PNG या WebP चुनें।",
              )
            : t(
                "Could not read the image. Try another or enter details.",
                "तस्वीर नहीं पढ़ पाए। दोबारा कोशिश करें।",
              ),
        );
      }
    } finally {
      if (current.current === task) setBusy(false);
    }
  }
  const started = useRef(false);
  const start = (el: HTMLDivElement | null) => {
    if (el && !started.current && editor.file) {
      started.current = true;
      void read(editor.file);
    }
  };
  function change(data: Partial<Facts>) {
    setR({
      ...r,
      edited: !!r.photo || !!r.lines.length,
      facts: { ...f, ...data },
    });
    setErr("");
  }
  function commit() {
    if ((f.awb && !validId(f.awb)) || (f.order && !validId(f.order)))
      return setErr(
        t(
          "Use a complete ID with 6–48 letters, digits, hyphens or underscores, including a digit.",
          "6–48 अक्षर या अंक वाली पूरी आईडी डालें। कम से कम एक अंक ज़रूरी है।",
        ),
      );
    if (!label && !f.awb && !f.order)
      return setErr(
        t("Add a tracking or order ID.", "ट्रैकिंग या ऑर्डर आईडी डालें।"),
      );
    if (!label && !validFacts(f))
      return setErr(
        t(
          "Select a payment type and confirm the amount due for this parcel.",
          "भुगतान का तरीका और इस पार्सल की देय राशि भरें।",
        ),
      );
    if (
      f.amount !== "" &&
      (paise(f.amount) === null || (f.mode === "cod" && !paise(f.amount)))
    )
      return setErr(
        t(
          "Use a valid amount up to ₹99,99,999.99. COD must be positive.",
          "सही राशि भरें। कैश की राशि शून्य से अधिक हो।",
        ),
      );
    if (
      !r.photo &&
      !r.lines.length &&
      label &&
      !f.awb &&
      !f.order &&
      !f.mode &&
      !f.amount
    )
      return setErr(
        t("Enter the visible details first.", "पहले दिखने वाली जानकारी भरें।"),
      );
    const problem = save(r);
    if (problem) setErr(problem);
  }
  const blocked = needsReview(r);
  return (
    <Modal
      title={
        label
          ? t("Parcel label", "पार्सल लेबल")
          : t("Order confirmation", "ऑर्डर की पुष्टि")
      }
      close={close}
    >
      <div ref={start}>
        <div className="subtabs">
          {(["image", "text", "manual"] as const).map((item, i) => (
            <button
              key={item}
              disabled={busy}
              aria-pressed={tab === item}
              onClick={() => {
                if (item !== tab) {
                  drafts.current[tab] = r;
                  setTab(item);
                  setErr("");
                  setR(drafts.current[item] ?? manual());
                }
              }}
            >
              {
                [
                  t("Image", "तस्वीर"),
                  t("Paste text", "टेक्स्ट डालें"),
                  t("Manual", "खुद भरें"),
                ][i]
              }
            </button>
          ))}
        </div>
        {tab === "image" && !busy && (
          <>
            <div className="inline">
              <FileButton onFile={read} />
              <FileButton camera onFile={read} />
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={bilingual}
                onChange={(e) => {
                  setBilingual(e.target.checked);
                  if (file) void read(file, e.target.checked);
                }}
              />
              {t("Read Hindi text too", "हिंदी भी पढ़ें")}
            </label>
          </>
        )}
        {busy ? (
          <div className="loading" role="status">
            <LoaderCircle className="spin" />
            {t("Reading on your device…", "डिवाइस पर पढ़ रहे हैं…")}
          </div>
        ) : (
          <>
            {tab === "text" && (
              <>
                <textarea
                  aria-label={t("Confirmation or label text", "संदेश")}
                  autoFocus
                  maxLength={8001}
                  placeholder={t(
                    "Paste the relevant lines here. Leave out addresses, PINs and OTPs.",
                    "संदेश की ज़रूरी लाइनें डालें। पता, PIN और OTP हटाएँ।",
                  )}
                  value={raw}
                  onChange={(e) => {
                    setRaw(e.target.value);
                    setR(
                      extract(
                        e.target.value,
                        [],
                        [],
                        label ? "label" : "order",
                      ),
                    );
                    setErr("");
                  }}
                />
              </>
            )}
            {err && <Alert>{err}</Alert>}
            {(tab === "manual" ||
              r.photo ||
              (tab === "text" && raw.trim())) && (
              <>
                <Evidence r={r} open={!!r.photo} />
                {r.photo && !blocked && !f.amount && <VisionHint reading={r} />}
                {blocked && (
                  <Alert>
                    {t(
                      "Conflicting or uncertain evidence. Try a clearer image or check the original and use Manual. This scan cannot give a match.",
                      "जानकारी अस्पष्ट है। साफ़ तस्वीर लें या मूल पढ़कर खुद भरें। इस स्कैन से मिलान नहीं होगा।",
                    )}
                  </Alert>
                )}
                <p className="hint">
                  {label
                    ? t(
                        "Check the fields against the printed label. Leave unreadable values blank.",
                        "लेबल से मिलाएँ। जो साफ़ न हो उसे खाली रखें।",
                      )
                    : t(
                        "Confirm one shipment at a time. Prefer its full tracking ID, especially for split orders.",
                        "एक बार में एक पार्सल भरें। अलग-अलग पार्सल की पूरी ट्रैकिंग आईडी भरें।",
                      )}
                </p>
                <div className="fields">
                  {(["awb", "order"] as const).map((k) => (
                    <label key={k}>
                      {k === "awb"
                        ? t("Tracking ID / AWB", "ट्रैकिंग / AWB")
                        : t("Order ID", "ऑर्डर आईडी")}
                      <input
                        maxLength={64}
                        value={f[k]}
                        autoComplete="off"
                        placeholder={
                          k === "awb" ? "e.g. 7294815639" : "e.g. OD573824"
                        }
                        onChange={(e) =>
                          change({
                            [k]: digits(e.target.value).toUpperCase().trim(),
                          })
                        }
                      />
                    </label>
                  ))}
                  <label>
                    {t("Payment type", "भुगतान")}
                    <select
                      value={f.mode}
                      onChange={(e) =>
                        change({
                          mode: e.target.value as Facts["mode"],
                          amount:
                            e.target.value === "prepaid"
                              ? "0"
                              : f.mode === "prepaid"
                                ? ""
                                : f.amount,
                        })
                      }
                    >
                      <option value="">{t("Unknown", "अज्ञात")}</option>
                      <option value="cod">
                        {t("Cash on delivery", "डिलीवरी पर भुगतान")}
                      </option>
                      <option value="prepaid">
                        {t("Prepaid", "पहले भुगतान")}
                      </option>
                    </select>
                  </label>
                  <label>
                    {t("Due at delivery (₹)", "देय राशि (₹)")}
                    <input
                      inputMode="decimal"
                      placeholder="0.00"
                      value={f.amount}
                      maxLength={14}
                      disabled={f.mode === "prepaid"}
                      onChange={(e) => change({ amount: e.target.value })}
                    />
                  </label>
                </div>
                {r.suggestion && !f.amount && (
                  <p className="hint">
                    {t(
                      "Possible amount, check the source before entering",
                      "संभावित राशि, दर्ज करने से पहले जाँचें",
                    )}{" "}
                    · {r.suggestion}
                  </p>
                )}
                <button
                  type="button"
                  className="primary wide"
                  disabled={blocked && !label}
                  onClick={commit}
                >
                  <Check />
                  {label
                    ? t("Use label details", "लेबल इस्तेमाल करें")
                    : t("Confirm order", "ऑर्डर की पुष्टि करें")}
                  <ArrowRight />
                </button>
              </>
            )}
          </>
        )}
        {remove && (
          <button type="button" className="danger-link" onClick={remove}>
            <Trash2 />
            {t("Remove document", "हटाएँ")}
          </button>
        )}
      </div>
    </Modal>
  );
}
