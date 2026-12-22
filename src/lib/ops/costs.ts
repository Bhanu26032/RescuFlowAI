// Allocations apply to each distinct eligible shipment, never each message.
export function operatingCosts(
  s: {
    shipments: number;
    initiated: number;
    rescued: number;
    cost: string | null;
  },
  env: Record<string, string | undefined>,
) {
  function allocation(name: string) {
    const raw = env[name]?.trim();
    if (
      !s.shipments ||
      !raw ||
      !/^\d+(?:\.\d+)?$/.test(raw) ||
      !Number.isFinite(Number(raw))
    )
      return null;
    return Number(raw) * s.shipments;
  }
  const fx = Number(env.USD_TO_INR);
  const ai =
    s.cost != null && Number(s.cost) === 0
      ? 0
      : Number.isFinite(fx) && fx > 0 && s.cost != null
        ? Number(s.cost) * fx
        : null;
  const messaging = allocation("MESSAGING_INR_PER_SHIPMENT"),
    hosting = allocation("HOSTING_INR_PER_SHIPMENT"),
    other = allocation("OTHER_INR_PER_SHIPMENT");
  const total =
    ai === null || messaging === null || hosting === null || other === null
      ? null
      : ai + messaging + hosting + other;
  return {
    ai,
    messaging,
    hosting,
    other,
    total,
    perAction: total !== null && s.initiated ? total / s.initiated : null,
    perRescue: total !== null && s.rescued ? total / s.rescued : null,
  };
}
