/** Arredonda para uma casa decimal. */
export function round(value: number): number {
  return Math.round(value * 10) / 10;
}
