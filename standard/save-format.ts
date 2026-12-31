// Parse only the scenario identity here. The replay decoder validates the
// rule book, seed and every command before handing out a match.
export function savedScenario(text: string): string {
  if (typeof text !== "string") throw new Error("Unknown save format");
  if (text.length > 12_000_000) throw new Error("Save too large");
  const scenario = JSON.parse(text)?.scenario;
  if (typeof scenario !== "string") throw new Error("Unknown save format");
  return scenario;
}
