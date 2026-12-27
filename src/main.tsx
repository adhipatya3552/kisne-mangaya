import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef } from "react";
import {
  ArrowRight,
  CircleHelp,
  Languages,
  Play,
  ScanLine,
  PackagePlus,
  Plus,
  FileCheck2,
  PenLine,
  RotateCcw,
  LoaderCircle,
  Trash2,
  ChevronRight,
  Link2,
  Printer,
  ShieldCheck,
  ChevronDown,
} from "lucide-react";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/noto-sans-devanagari";
import "./styles.css";
import {
  manual,
  compare,
  validList,
  shipmentKey,
  needsReview,
  paise,
  type Reading,
  type Verdict,
} from "./domain.ts";
import {
  Hindi,
  Modal,
  Alert,
  Privacy,
  Price,
  RefText,
  useT,
} from "./common.tsx";
import { Drop, Editor, type EditorState } from "./Document.tsx";
import { Result } from "./Result.tsx";
import { SharePanel, type LinkInfo } from "./SharePanel.tsx";
import { read } from "./share.ts";
import { scan } from "./scan.ts";

function App() {
  const [hi, setHi] = useState(navigator.language.startsWith("hi"));
  useEffect(() => {
    document.documentElement.lang = hi ? "hi" : "en";
  }, [hi]);
  return (
    <Hindi.Provider value={hi}>
      <Desk hi={hi} change={() => setHi(!hi)} />
    </Hindi.Provider>
  );
}
function Desk({ hi, change }: { hi: boolean; change: () => void }) {
  const t = useT();
  const [fragment] = useState(location.hash),
    isCard = !!fragment;
  const [err, setErr] = useState(""),
    [mode, setMode] = useState<"check" | "create">("check");
  const [orders, setOrders] = useState<Reading[]>([]),
    [label, setLabel] = useState<Reading | null>(null);
  const [asked, setAsked] = useState(""),
    [result, setResult] = useState<Verdict | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null),
    [modal, setModal] = useState(""),
    [demo, setDemo] = useState(0);
  const [busy, setBusy] = useState(false),
    [received, setReceived] = useState<string[]>([]);
  const used = orders.flatMap(({ facts }, i) =>
    received.includes(shipmentKey(facts)) ? [i] : [],
  );
  const [link, setLink] = useState<LinkInfo | null>(null),
    [expiry, setExpiry] = useState(0),
    [invalid, setInvalid] = useState(false);
  const [locked, lock] = useState(false);
  const [warn, setWarn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const checking = mode === "check";
  function focusPanel() {
    requestAnimationFrame(() => {
      box.current?.focus({ preventScroll: true });
      box.current?.scrollIntoView({ block: "nearest" });
    });
  }
  function clearLabel() {
    setLabel(null);
    setAsked("");
    setErr("");
    setResult(null);
    setWarn(false);
  }
  function reset() {
    clearLabel();
    setDemo(0);
    if (!isCard && !link) {
      setOrders([]);
      setReceived([]);
    }
  }
  useEffect(() => {
    const reload = () => location.reload();
    window.addEventListener("hashchange", reload);
    const show = (e: PageTransitionEvent) => {
      if (e.persisted && fragment) reload();
    };
    window.addEventListener("pageshow", show);
    let stopped = false;
    if (fragment) {
      read(fragment)
        .then(({ list, expires }) => {
          if (!stopped) {
            setOrders(list.map((facts) => ({ ...manual(), facts })));
            setExpiry(expires);
          }
        })
        .catch(() => {
          if (!stopped) setInvalid(true);
        });
    }
    return () => {
      stopped = true;
      window.removeEventListener("hashchange", reload);
      window.removeEventListener("pageshow", show);
    };
  }, [fragment]);
  useEffect(() => {
    if (!expiry) return;
    const timer = setTimeout(
      () => {
        setInvalid(true);
        setOrders([]);
        setEditor(null);
        setResult(null);
      },
      Math.max(0, expiry - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [expiry]);
  function edit(
    index: number,
    tab: EditorState["mode"] = "manual",
    file?: File,
  ) {
    if (busy) return;
    setErr("");
    const previous = index === -1 ? label : orders[index];
    setEditor({
      index,
      mode: previous
        ? previous.photo
          ? "image"
          : previous.lines.length
            ? "text"
            : "manual"
        : tab,
      file,
      previous: previous || undefined,
    });
  }
  function save(r: Reading): string | undefined {
    if (editor!.index === -1) setLabel(r);
    else {
      const list = orders.slice();
      list[editor!.index] = r;
      if (!validList(list.map((o) => o.facts))) {
        return t(
          "Duplicate shipment. Use a distinct tracking ID for each parcel.",
          "इस पार्सल की आईडी पहले से है।",
        );
      }
      setOrders(list);
    }
    setEditor(null);
    setErr("");
    setWarn(false);
  }
  async function verify() {
    setErr("");
    setWarn(true);
    if (!orders.length || !label || paise(asked) === null) {
      setErr(
        t(
          "Add an order, the label and a valid amount. Enter 0 if nothing was requested.",
          "ऑर्डर, लेबल और सही राशि भरें। भुगतान न माँगा हो तो 0 भरें।",
        ),
      );
      return;
    }
    if (isCard) {
      setBusy(true);
      try {
        await read(fragment);
      } catch (e) {
        if (e instanceof Error && e.message === "404") setInvalid(true);
        else
          setErr(
            t(
              "Could not refresh the card. Try again.",
              "कार्ड रीफ़्रेश नहीं हुआ। फिर कोशिश करें।",
            ),
          );
        return;
      } finally {
        setBusy(false);
      }
    }
    setResult(
      compare(
        orders.map((o) => o.facts),
        label,
        asked,
        used,
      ),
    );
    focusPanel();
  }
  const samples = [
    [t("Matching parcel", "सही पार्सल"), "699"],
    [t("Extra ₹100 requested", "₹100 ज़्यादा माँगे गए"), "999"],
    [t("Already prepaid", "पहले ही भुगतान हो गया"), "499"],
    [t("Unknown tracking ID", "अनजान ट्रैकिंग आईडी"), "699"],
    [t("Damaged label", "खराब लेबल"), "699"],
    [t("Label amount changed", "लेबल की राशि बदली"), "699"],
  ];
  async function sample(n: number) {
    setModal("");
    reset();
    setMode("check");
    setBusy(true);
    async function get(name: string) {
      const file = await fetch("/samples/" + name + ".png");
      if (!file.ok) throw Error("sample");
      return scan(
        new File([await file.blob()], name + ".png", { type: "image/png" }),
        false,
        name.startsWith("order") ? "order" : "label",
      );
    }
    try {
      const list: Reading[] = [];
      for (let i = 1; i <= 3; i++) list.push(await get("order" + i));
      if (list.some((r) => r.blocked) || !validList(list.map((r) => r.facts)))
        throw Error("ocr");
      const l = await get("label" + n);
      setOrders(list);
      setLabel(l);
      setAsked(samples[n - 1][1]);
      setDemo(n);
    } catch {
      setErr(
        t(
          "Could not read the sample. Reload and try again.",
          "उदाहरण पढ़ा नहीं जा सका। दोबारा कोशिश करें।",
        ),
      );
    } finally {
      setBusy(false);
      focusPanel();
    }
  }
  const orderList = (
    <section className="drop-section">
      <h3>
        <span className="step">1</span>
        {t("Expected parcels", "अपेक्षित पार्सल")} ({orders.length})
      </h3>
      {orders.map((r, i) => (
        <div key={i} className="record">
          <FileCheck2 />
          <div>
            <RefText f={r.facts} />
            <small>
              {used.includes(i) ? (
                t("Received here", "प्राप्त")
              ) : (
                <Price f={r.facts} />
              )}
            </small>
          </div>
          {!isCard && !link && (
            <button
              className="icon"
              aria-label={t("Edit order ", "ऑर्डर बदलें ") + (i + 1)}
              onClick={() => edit(i)}
            >
              <PenLine />
            </button>
          )}
        </div>
      ))}
      {!isCard && !link && orders.length < 6 && (
        <button className="text" onClick={() => edit(orders.length, "image")}>
          <Plus />
          {t("Add another parcel", "एक और पार्सल जोड़ें")}
        </button>
      )}
    </section>
  );
  const labelPreview = label && (
    <section className="drop-section">
      <h3>
        <span className="step">2</span>
        {t("Parcel label", "पार्सल लेबल")}
      </h3>
      <div className="record">
        <ScanLine />
        <div>
          <RefText f={label.facts} />
          <small>
            <Price f={label.facts} />
          </small>
        </div>
        <button
          className="icon"
          aria-label={t("Edit label", "लेबल बदलें")}
          onClick={() => edit(-1)}
        >
          <PenLine />
        </button>
      </div>
      {label.photo && (
        <button className="preview" onClick={() => edit(-1)}>
          <img src={label.photo} alt={t("Review source label", "मूल लेबल देखें")} />
        </button>
      )}
      {needsReview(label) && (
        <Alert>{t("Scan needs review", "स्कैन की जाँच करें")}</Alert>
      )}
      <button className="text" onClick={clearLabel}>
        <Trash2 />
        {t("Remove label", "लेबल हटाएँ")}
      </button>
    </section>
  );
  return (
    <>
      <header>
        <div className="nav">
          <a href="/" className="brand">
            <img src="/mark.svg" alt="" />
            Kisne Mangaya<span>?</span>
          </a>
          <div className="navlinks">
            <button
              onClick={() => setModal("help")}
              aria-label={t("How it works", "कैसे इस्तेमाल करें")}
            >
              <CircleHelp />
              <span>{t("How it works", "कैसे इस्तेमाल करें")}</span>
            </button>
            <i />
            <button className="language" onClick={change}>
              <Languages />
              {hi ? "English" : "हिंदी"}
            </button>
          </div>
        </div>
      </header>
      <main>
        <section className="hero">
          <div>
            <h1>
              {isCard
                ? t("Delivery ", "डिलीवरी ")
                : checking
                  ? t("Check before ", "पहले जाँचें, ")
                  : t("Share a ", "कार्ड ")}
              <em>
                {isCard
                  ? t("card", "कार्ड")
                  : checking
                    ? t("you pay.", "फिर दें।")
                    : t("delivery card.", "भेजें।")}
              </em>
            </h1>
            <p>
              {isCard
                ? t(
                    "Use this card only if you know the sender. Verify any doubts with the buyer.",
                    "सिर्फ़ परिचित व्यक्ति के कार्ड का उपयोग करें। खरीदार से पुष्टि करें।",
                  )
                : checking
                  ? t(
                      "Compare your order, the shipping label and the amount requested at your door.",
                      "अपना ऑर्डर, पार्सल का लेबल और दरवाज़े पर माँगी गई राशि मिलाएँ।",
                    )
                  : t(
                      "Let your family check a delivery without sharing your shopping screenshots.",
                      "परिवार को खरीदारी के स्क्रीनशॉट भेजे बिना पार्सल जाँचने दें।",
                    )}
            </p>
            {!isCard && checking && !link && (
              <button
                className="try"
                disabled={busy}
                onClick={() => setModal("demo")}
              >
                <Play fill="currentColor" />
                {t("Try a demo", "डेमो देखें")}
                <ChevronDown />
              </button>
            )}
            {isCard && !!expiry && !invalid && (
              <small>
                {t("Expires", "समाप्ति")} ·{" "}
                {new Date(expiry).toLocaleString("en-IN")}
              </small>
            )}
          </div>
          <img className="art" alt="" src="/parcel.svg" />
        </section>
        <div
          className="panel"
          inert={locked}
          aria-busy={locked || busy}
          ref={box}
          tabIndex={-1}
        >
          {!isCard && (
            <div className="tabs">
              {(["check", "create"] as const).map((key, i) => (
                <button
                  key={key}
                  disabled={busy}
                  aria-pressed={mode === key}
                  onClick={() => {
                    if (key === mode) return;
                    setMode(key);
                    setResult(null);
                    setErr("");
                    setWarn(false);
                    if (demo) reset();
                  }}
                >
                  {i ? <PackagePlus /> : <ScanLine />}
                  {i
                    ? t("Create delivery card", "डिलीवरी कार्ड बनाएँ")
                    : t("Check parcel", "पार्सल जाँचें")}
                </button>
              ))}
            </div>
          )}
          <div className="content">
            {invalid ? (
              <>
                <Alert>
                  {t(
                    "This link is unavailable. It may be invalid, expired, revoked or offline. Ask the sender for a new card.",
                    "लिंक नहीं खुला। समय समाप्त या बंद हो गया होगा। नया कार्ड माँगें।",
                  )}
                </Alert>
                <a className="text" href="/">
                  {t("Check without a card", "कार्ड के बिना जाँचें")}
                </a>
              </>
            ) : busy || (isCard && !expiry) ? (
              <div className="loading" role="status">
                <LoaderCircle className="spin" />
                {isCard
                  ? t("Opening encrypted card…", "कार्ड खुल रहा है…")
                  : t(
                      "Scanning sample documents on this device…",
                      "डिवाइस पर उदाहरण पढ़ रहे हैं…",
                    )}
              </div>
            ) : (
              <>
                {demo > 0 && (
                  <div className="demo-bar">
                    <span>
                      {t("Synthetic demo", "काल्पनिक डेमो")} ·{" "}
                      {t("Sample", "उदाहरण")} {demo}
                    </span>
                    <button onClick={reset}>
                      {t("Exit demo", "डेमो बंद करें")}
                    </button>
                  </div>
                )}
                {result && label ? (
                  <Result
                    result={result}
                    label={label}
                    orders={orders}
                    asked={asked}
                    back={() => {
                      setResult(null);
                      focusPanel();
                    }}
                    next={() => {
                      if (demo) reset();
                      else clearLabel();
                      focusPanel();
                    }}
                    done={() => {
                      setReceived([
                        ...received,
                        shipmentKey(orders[result.index!].facts),
                      ]);
                      clearLabel();
                      focusPanel();
                    }}
                  />
                ) : (
                  <>
                    <div className={checking ? "docs" : "creator"}>
                      {orders.length ? (
                        orderList
                      ) : (
                        <Drop
                          label={false}
                          edit={(m) => edit(0, m)}
                          onFile={(f) => edit(0, "image", f)}
                        />
                      )}
                      {checking ? (
                        labelPreview || (
                          <Drop
                            label
                            edit={(m) => edit(-1, m)}
                            onFile={(f) => edit(-1, "image", f)}
                          />
                        )
                      ) : (
                        <div className="card-note">
                          <Link2 />
                          <h3>
                            {t(
                              "One link for up to 6 parcels",
                              "6 पार्सल तक का एक लिंक",
                            )}
                          </h3>
                          <p>
                            {t(
                              "Confirm the details, choose an expiry and send the link. Your family can scan each label without signing in.",
                              "जानकारी जाँचें, अवधि चुनें और लिंक भेजें। परिवार बिना लॉगिन के हर लेबल जाँच सकता है।",
                            )}
                          </p>
                        </div>
                      )}
                    </div>
                    {err && <Alert>{err}</Alert>}
                    {checking ? (
                      <div className="bottom">
                        <label>
                          <span className="question">
                            <span className="step">3</span>
                            {t("Amount asked at the door", "माँगी गई राशि")}
                          </span>
                          <span className="amount">
                            <span>₹</span>
                            <input
                              aria-label={t(
                                "Amount asked at the door",
                                "माँगी गई राशि",
                              )}
                              inputMode="decimal"
                              maxLength={14}
                              aria-invalid={warn && paise(asked) === null}
                              value={asked}
                              onChange={(e) => {
                                setAsked(e.target.value);
                                setErr("");
                              }}
                              placeholder={t(
                                "Enter 0 if nothing was asked",
                                "राशि भरें, नहीं माँगी तो 0",
                              )}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void verify();
                              }}
                            />
                          </span>
                        </label>
                        <button className="primary" onClick={verify}>
                          {t("Check parcel", "पार्सल जाँचें")}
                          <ArrowRight />
                        </button>
                      </div>
                    ) : (
                      <SharePanel
                        orders={orders}
                        link={link}
                        onChange={setLink}
                        lock={lock}
                      />
                    )}
                    {(orders.length || label || asked) && !link && !isCard ? (
                      <button className="reset" onClick={reset}>
                        <RotateCcw />
                        {t("Start over", "फिर शुरू करें")}
                      </button>
                    ) : null}
                  </>
                )}
              </>
            )}
          </div>
        </div>
        <Privacy />
      </main>
      {editor && (
        <Editor
          editor={editor}
          close={() => setEditor(null)}
          save={save}
          remove={
            editor.previous
              ? () => {
                  if (editor.index === -1) clearLabel();
                  else {
                    setOrders(orders.filter((_, i) => i !== editor.index));
                  }
                  setEditor(null);
                }
              : undefined
          }
        />
      )}
      {modal === "demo" && (
        <Modal
          title={t("Try a sample delivery", "उदाहरण चुनें")}
          close={() => setModal("")}
        >
          <p>
            {t(
              "Scan three fictional orders and one label on this device. Choosing a scenario replaces your current entries.",
              "तीन काल्पनिक ऑर्डर और एक लेबल स्कैन होंगे। यह आपकी मौजूदा जानकारी बदल देगा।",
            )}
          </p>
          {samples.map(([name, amount], i) => (
            <button className="choice" key={i} onClick={() => sample(i + 1)}>
              {name}
              <small>₹{amount}</small>
              <ChevronRight />
            </button>
          ))}
          <a className="text" href="/samples/print.pdf" download>
            <Printer />
            {t("Printable sample documents", "प्रिंट के लिए उदाहरण")}
          </a>
        </Modal>
      )}
      {modal === "help" && (
        <Modal
          title={t("How it works", "कैसे इस्तेमाल करें")}
          close={() => setModal("")}
        >
          <div className="help">
            <h3>
              <ScanLine />
              {t("Receiving a parcel?", "पार्सल ले रहे हैं?")}
            </h3>
            <p>
              {t(
                "Use the original shipment details or a card from someone you trust. Photograph the label straight on, in good light. Use JPG, PNG or WebP up to 10 MB. Check the highlighted fields. Enter exactly what the courier asks, even for a prepaid order.",
                "मूल ऑर्डर या किसी परिचित का कार्ड लें। अच्छी रोशनी में लेबल की सीधी तस्वीर लें। JPG, PNG या WebP 10 MB तक। जानकारी जाँचें और माँगी गई राशि भरें, प्रीपेड पर भी।",
              )}
            </p>
            <h3>
              <PackagePlus />
              {t("Ordering for family?", "परिवार के लिए ऑर्डर?")}
            </h3>
            <p>
              {t(
                "Choose Create delivery card. Add one confirmation per parcel. Check the shipment ID and amount, then share the private link. Anyone who gets it can open it until expiry or revocation.",
                "डिलीवरी कार्ड बनाएँ चुनें। हर पार्सल की अलग जानकारी भरें। आईडी और राशि देखकर लिंक भेजें। लिंक पाने वाला समय समाप्त होने तक इसे खोल सकता है।",
              )}
            </p>
            <h3>
              <ShieldCheck />
              {t("Limits and privacy", "सीमाएँ और गोपनीयता")}
            </h3>
            <p>
              {t(
                "The app compares visible details. It cannot authenticate a parcel, payment or sender. A copied label can match. Never enter an OTP or PIN. Images are processed here and only encrypted card details are stored on the server.",
                "यह सिर्फ़ दिख रही जानकारी मिलाता है। पार्सल या भुगतान की असलियत नहीं जाँच सकता। नकली लेबल मेल खा सकता है। OTP या PIN न डालें। तस्वीरें डिवाइस पर रहती हैं। सर्वर पर एन्क्रिप्टेड कार्ड ही रखा जाता है।",
              )}
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
