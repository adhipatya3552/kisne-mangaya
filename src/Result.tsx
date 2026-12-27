import { useContext, useEffect, useState, useRef } from "react";
import {
  CircleCheck,
  TriangleAlert,
  CircleHelp,
  PackageX,
  Volume2,
  RotateCcw,
  Square,
} from "lucide-react";
import { money, paise, type Reading, type Verdict } from "./domain.ts";
import { Evidence, RefText, Price, Alert, Hindi, useT } from "./common.tsx";

export function Result({
  orders,
  label,
  asked,
  result,
  back,
  next,
  done,
}: {
  orders: Reading[];
  label: Reading;
  asked: string;
  result: Verdict;
  back: () => void;
  next: () => void;
  done: () => void;
}) {
  const t = useT(),
    hi = useContext(Hindi);
  const { kind, index, reason } = result;
  const found = index !== undefined ? orders[index] : undefined;
  const [playing, setPlaying] = useState(false),
    [error, setError] = useState(false);
  const title = {
    match: t("Details match", "जानकारी मिलती है"),
    mismatch: t("Payment mismatch", "राशि या भुगतान अलग है"),
    unexpected: t("Unexpected delivery", "अनजान पार्सल"),
    uncertain: t("Cannot confirm", "पुष्टि नहीं हो सकी"),
  }[kind];
  const Icon = {
    match: CircleCheck,
    mismatch: TriangleAlert,
    unexpected: PackageX,
    uncertain: CircleHelp,
  }[kind];
  const delta = found
    ? (paise(asked) ?? 0) - (paise(found.facts.amount) ?? 0)
    : 0;
  const message = {
    ok: t(
      "The reference, payment type and amount agree with the order.",
      "आईडी, भुगतान और राशि ऑर्डर से मेल खाते हैं।",
    ),
    asked: t(
      "Expected " +
        money(found?.facts.amount || "") +
        " at delivery. The request is " +
        money(String(Math.abs(delta) / 100)) +
        (delta > 0 ? " higher." : " lower."),
      "डिलीवरी पर " +
        money(found?.facts.amount || "") +
        " देय थे। माँगी गई राशि " +
        money(String(Math.abs(delta) / 100)) +
        (delta > 0 ? " ज़्यादा है।" : " कम है।"),
    ),
    payment: t(
      "The label and the order disagree about payment.",
      "लेबल और ऑर्डर के भुगतान विवरण अलग हैं।",
    ),
    reference: t(
      "No expected parcel has this reference.",
      "इस आईडी का कोई पार्सल सूची में नहीं है।",
    ),
    conflict: t(
      "The identifiers point to different or multiple shipments.",
      "आईडी अलग या एक से ज़्यादा पार्सल की ओर इशारा करती हैं।",
    ),
    evidence: t(
      "The label has conflicting or uncertain details. Check the highlighted lines and try a clearer photo.",
      "लेबल की जानकारी अस्पष्ट है या आपस में मेल नहीं खाती। चिह्नित पंक्तियाँ जाँचें और साफ़ तस्वीर लें।",
    ),
    unclear: t(
      "There is no reliable shared reference. Check the full ID or try a clearer photo.",
      "आईडी का मिलान नहीं हुआ। पूरी आईडी देखें या साफ़ तस्वीर लें।",
    ),
    missing: t(
      "The label is missing payment details.",
      "लेबल पर भुगतान की जानकारी अधूरी है।",
    ),
    duplicate: t(
      "You already marked this parcel received in this tab.",
      "इस टैब में यह पार्सल पहले ही प्राप्त किया गया है।",
    ),
  }[reason];
  const action =
    kind === "match"
      ? t(
          "A copied label can also match. This check cannot verify the contents or the courier.",
          "नकली लेबल भी मेल खा सकता है। अंदर का सामान या कूरियर सत्यापित नहीं हुआ है।",
        )
      : t(
          "Pause before paying. Confirm with the buyer or check the original shopping app.",
          "अभी भुगतान न करें। खरीदार से या मूल शॉपिंग ऐप में जाँचें।",
        );
  const audio = useRef<HTMLAudioElement | null>(null);
  const generation = useRef(0);
  function stop() {
    generation.current++;
    window.speechSynthesis?.cancel();
    audio.current?.pause();
    audio.current = null;
  }
  useEffect(() => {
    setPlaying(false);
    setError(false);
    return stop;
  }, [hi]);
  function speak() {
    const synth = window.speechSynthesis;
    if (playing) {
      stop();
      setPlaying(false);
      return;
    }
    const id = ++generation.current;
    setPlaying(true);
    setError(false);
    function fallback() {
      if (id !== generation.current) return;
      const player = new Audio(
        "/voices/" + (hi ? "hi" : "en") + "-" + kind + ".wav",
      );
      audio.current = player;
      player.onended = () => setPlaying(false);
      player.play().catch(() => {
        if (id === generation.current) {
          setError(true);
          setPlaying(false);
        }
      });
    }
    const voice = synth
      ?.getVoices()
      .find((v) => v.localService && v.lang.startsWith(hi ? "hi" : "en"));
    if (!synth || !voice) return fallback();
    const speech = new SpeechSynthesisUtterance(
      (title + ". " + message + " " + action).replace(
        /₹([0-9,.]+)\b/g,
        hi ? "$1 रुपये" : "$1 rupees",
      ),
    );
    speech.lang = hi ? "hi-IN" : "en-IN";
    speech.voice = voice;
    speech.onend = () => {
      if (id === generation.current) setPlaying(false);
    };
    speech.onerror = () => fallback();
    synth.speak(speech);
  }
  return (
    <div className="result">
      <div role="status" className={"verdict " + kind}>
        <Icon size={32} />
        <div>
          <h2>{title}</h2>
          <p>{message}</p>
        </div>
      </div>
      <div className="comparison">
        <div>
          <small>
            {t("Expected", "अपेक्षित")}
            {index !== undefined && orders.length > 1
              ? " · #" + (index + 1)
              : ""}
          </small>
          {found ? (
            <>
              <strong>
                <Price f={found.facts} />
              </strong>
              <RefText f={found.facts} />
            </>
          ) : (
            <strong>—</strong>
          )}
        </div>
        <div>
          <small>{t("Label", "लेबल")}</small>
          <strong>
            <Price f={label.facts} />
          </strong>
          <RefText f={label.facts} />
        </div>
        <div>
          <small>{t("Asked at door", "माँगी गई राशि")}</small>
          <strong>{money(asked)}</strong>
        </div>
      </div>
      <p>{action}</p>
      {(label.edited || found?.edited) && (
        <p className="hint">
          {t(
            "Some extracted fields were edited. Compare those values with the original documents.",
            "पढ़े गए कुछ विवरण बदले गए हैं। उन्हें मूल दस्तावेज़ से मिलाएँ।",
          )}
        </p>
      )}
      {found && !found.facts.awb && (
        <p className="hint">
          {t(
            "Order ID only. Confirm that this order was shipped in a single parcel.",
            "सिर्फ़ ऑर्डर आईडी मिली। जाँचें कि ऑर्डर एक ही पार्सल में है।",
          )}
        </p>
      )}
      <button className="soft read" onClick={speak}>
        {playing ? <Square /> : <Volume2 />}
        {playing ? t("Stop", "रोकें") : t("Read aloud", "सुनें")}
      </button>
      {error && (
        <Alert>
          {t(
            "No compatible voice available. Please install a device voice or read the result above.",
            "हिंदी आवाज़ उपलब्ध नहीं है। ऊपर परिणाम पढ़ें या डिवाइस पर हिंदी आवाज़ इंस्टॉल करें।",
          )}
        </Alert>
      )}
      <div className="proofs">
        {found && (
          <div>
            {t("Order", "ऑर्डर")}
            <Evidence r={found} />
            {!found.photo && !found.lines.length && (
              <p>{t("Buyer-confirmed details", "खरीदार की पुष्टि")}</p>
            )}
          </div>
        )}
        <div>
          {t("Parcel label", "पार्सल लेबल")}
          <Evidence r={label} />
          {!label.photo && !label.lines.length && (
            <p>{t("Manually entered", "खुद भरा गया")}</p>
          )}
        </div>
      </div>
      <div className="actions">
        <button className="outline" onClick={back}>
          {t("Review inputs", "फिर से देखें")}
        </button>
        <button
          className={kind === "match" ? "outline" : "primary"}
          onClick={next}
        >
          <RotateCcw />
          {t("Check another", "अगला पार्सल")}
        </button>
        {kind === "match" && (
          <button className="primary" onClick={done}>
            {t("Mark received in this tab", "इस टैब में प्राप्त मानें")}
          </button>
        )}
      </div>
    </div>
  );
}
