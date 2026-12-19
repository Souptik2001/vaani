export function feeFor(seconds, policy) {
  const minutes = Math.ceil(Math.max(0, seconds - policy.free * 60) / 60);
  return (minutes * Math.round(policy.fee * 100)) / 100;
}

export function checkoutAmounts(price, quantity, seconds, policy) {
  const merchandise = Math.round(price * 100) * quantity;
  const vaaniFee = feeFor(seconds, policy);
  return {
    subtotal: merchandise / 100,
    vaaniFee,
    total: (merchandise + Math.round(vaaniFee * 100)) / 100,
  };
}
