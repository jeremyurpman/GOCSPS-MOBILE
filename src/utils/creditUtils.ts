export function calculateVideoCreditCost(durationSeconds: number): number {
  if (!durationSeconds || durationSeconds <= 0) return 4; // minimum 1 block (30s) = 4 credits
  const blocks = Math.floor(durationSeconds / 30);
  const remainder = durationSeconds % 30;
  // If remainder >= 15 seconds, round up to next 30s block
  const totalBlocks = remainder >= 15 ? blocks + 1 : blocks;
  return Math.max(1, totalBlocks) * 4;
}

export const IMAGE_CREDIT_COST = 2;

export function isUnlimitedUser(email?: string): boolean {
  if (!email) return false;
  return email.toLowerCase() === 'jeremy.urpman@gocsps.com';
}
