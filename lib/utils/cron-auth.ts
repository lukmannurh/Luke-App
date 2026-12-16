import { timingSafeEqual } from "crypto";

/** Constant-time check of `Authorization: Bearer <CRON_SECRET>`. */
export function isValidCronAuth(authHeader: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !authHeader) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(authHeader);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}
