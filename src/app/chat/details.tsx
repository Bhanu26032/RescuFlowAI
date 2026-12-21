import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import type { T } from "./labels";
import type { View } from "./session";
export function Panel({
  close,
  title,
  children,
}: {
  close: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Details({
  kind,
  t,
  days,
  locale,
  onSend,
}: {
  kind: string;
  t: T;
  days: string[];
  locale: string;
  onSend: (text: string) => void;
}) {
  return (
    <form
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget),
          val = (k: string) => String(f.get(k)).trim();
        onSend(
          kind === "address"
            ? "address: " +
                val("house") +
                " " +
                val("street") +
                "; landmark: " +
                val("landmark") +
                "; city: " +
                val("city") +
                "; pincode: " +
                val("pincode")
            : kind === "reattempt"
              ? val("day") + " " + val("slot")
              : kind === "payment-mode"
                ? "Switch to prepaid"
                : "Return this parcel to sender",
        );
      }}
    >
      {kind === "address" ? (
        ["house", "street", "landmark", "city", "pincode"].map((k) => (
          <label key={k}>
            {t(k)}
            <input
              name={k}
              required
              pattern={
                k === "pincode"
                  ? "[1-9][0-9]{5}"
                  : k === "house"
                    ? ".*[0-9].*"
                    : ".*\\S.*"
              }
              inputMode={k === "pincode" ? "numeric" : "text"}
              maxLength={k === "pincode" ? 6 : 120}
            />
          </label>
        ))
      ) : kind === "reattempt" ? (
        <>
          <fieldset>
            <legend>Delivery date · IST</legend>
            {days.map((d) => (
              <label key={d}>
                <input type="radio" name="day" required value={d} />
                {new Date(d + "T12:00:00Z").toLocaleDateString(locale, {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  timeZone: "Asia/Kolkata",
                })}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Time · IST</legend>
            {["morning", "afternoon", "evening"].map((s) => (
              <label key={s}>
                <input type="radio" name="slot" value={s} required />
                {t(s)}
              </label>
            ))}
          </fieldset>
        </>
      ) : (
        <p>{t(kind === "rto" ? "refusal" : "prepaid")}</p>
      )}
      <button className="primary">{t("review")}</button>
    </form>
  );
}
export function Review({
  proposal,
  t,
}: {
  proposal: NonNullable<View["proposal"]>;
  t: T;
}) {
  const a = proposal.action;
  return (
    <>
      <strong>{t(a.kind)}</strong>
      <p>
        {a.kind === "address"
          ? [
              a.body.line1,
              a.body.landmark,
              a.body.city,
              a.body.pincode,
              t("service"),
            ].join(" · ")
          : a.kind === "reattempt"
            ? a.body.date + " · " + t(a.body.slot) + " IST"
            : a.kind === "rto"
              ? t("refusal")
              : t("prepaid")}
      </p>
    </>
  );
}
