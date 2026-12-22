export function meter(p, env, approved) {
  const ceiling = Number(env.EVAL_MAX_USD),
    pricing = p?.pricing;
  const cached = Number(env.AI_CACHED_INPUT_USD_PER_M ?? pricing?.input);
  if (
    !approved ||
    !p ||
    !pricing ||
    env.AI_PRICING_VERIFIED_MODEL !== p.model ||
    !Number.isFinite(ceiling) ||
    ceiling <= 0 ||
    !Number.isFinite(cached) ||
    cached < 0 ||
    cached > pricing.input ||
    !Number.isFinite(pricing.input + pricing.output) ||
    pricing.input <= 0 ||
    pricing.output <= 0 ||
    !pricing.date ||
    pricing.date > new Date().toISOString().slice(0, 10)
  )
    throw Error("approval or pricing");
  const usage = {
    requests: 0,
    retries: 0,
    input: 0,
    cached: 0,
    output: 0,
    ms: 0,
    estimatedUsd: 0,
    ceiling,
    pricing: { ...pricing, cached },
    reservedUsd: 0,
    stopped: false,
    missing: false,
    models: [],
    calls: [],
  };
  const reserve = (32768 * pricing.input + 1200 * pricing.output) / 1e6;
  const provider = {
    ...p,
    async call(input, attempt = 0) {
      if (
        usage.stopped ||
        Buffer.byteLength(input) > 8192 ||
        usage.reservedUsd + reserve > ceiling
      ) {
        usage.stopped = true;
        throw Error("budget");
      }
      usage.reservedUsd += reserve;
      usage.requests++;
      if (attempt) usage.retries++;
      const start = performance.now();
      const call = { attempt, estimatedUsd: null };
      usage.calls.push(call);
      try {
        const r = await p.call(input, attempt);
        if (
          ![r.input, r.output, r.cached ?? 0].every(
            (x) => Number.isSafeInteger(x) && x >= 0,
          ) ||
          r.cached > r.input ||
          r.input > 32768 ||
          r.output > 1200
        )
          throw Error("usage");
        const model = r.actualModel ?? p.model;
        if (!usage.models.includes(model)) usage.models.push(model);
        const cost =
          ((r.input - (r.cached ?? 0)) * pricing.input +
            (r.cached ?? 0) * cached +
            r.output * pricing.output) /
          1e6;
        usage.input += r.input;
        Object.assign(call, {
          model,
          input: r.input,
          output: r.output,
          cached: r.cached ?? 0,
          estimatedUsd: cost,
        });
        usage.cached += r.cached ?? 0;
        usage.output += r.output;
        usage.estimatedUsd += cost;
        usage.reservedUsd += cost - reserve;
        return r;
      } catch (e) {
        usage.stopped = true;
        usage.missing = true;
        usage.estimatedUsd = null;
        throw e;
      } finally {
        call.ms = Math.round(performance.now() - start);
        usage.ms += call.ms;
      }
    },
  };
  return { provider, usage };
}
