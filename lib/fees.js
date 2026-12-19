export function feeFor(seconds, policy) {
  return (
    Math.round(
      Math.ceil(Math.max(0, seconds - policy.free * 60) / 60) *
        policy.fee *
        100,
    ) / 100
  );
}
