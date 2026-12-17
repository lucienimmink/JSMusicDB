/**
 * The gain of each channel for a balance from -1 (left) through 0 (centre)
 * to 1 (right), as on an amplifier: the channels are never mixed, the far
 * one is turned down on a sine curve and the near one stays as it is.
 */
export const balanceGains = (balance: number) => {
  const value = Number.isFinite(balance)
    ? Math.min(Math.max(balance, -1), 1)
    : 0;
  const far = Math.cos((Math.abs(value) * Math.PI) / 2);
  return {
    left: value > 0 ? far : 1,
    right: value < 0 ? far : 1,
  };
};
