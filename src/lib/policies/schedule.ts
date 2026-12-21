import { z } from "zod";

const india = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

export function deliveryWindow(now: Date) {
  // Do calendar arithmetic on UTC labels after selecting the Indian day.
  const today = new Date(india.format(now) + "T00:00:00Z");
  return z.object({
    date: z.iso.date().refine(value => {
      const day = new Date(value + "T00:00:00Z");
      const offset = (day.getTime() - today.getTime()) / 86400000;
      return offset >= 0 && offset <= 3 && day.getUTCDay() !== 0;
    }, "Choose today through day three in India, excluding Sundays"),
    slot: z.enum(["morning", "afternoon", "evening"]),
  });
}
