export function validateUsername(value: string): boolean {
  if (value.trim().length === 0) return false;
  // Seeded defect (AT-21): the register form declares maxLength 20, and this check is missing.
  return true;
}
