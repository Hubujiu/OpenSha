import {expect} from "nsh/test";
import {pilotRoster} from "../engine/generated.ts";
import {pilotKeys,pilotRegistry} from "../standard/hero-pilot.ts";

// Fixed 35-row verified I3 prefix bf10c65, plus the two verified cumulative and one proposed producer versions. Intentionally independent of the runtime registry.
export const expectedPilotRoster = [
  {"skills":["msgs-3986-classic/sk-3987"],"name":"msgs-3986-classic","hp":4,"gender":"男","faction":"蜀"},
  {"skills":["msgs-2762-classic/sk-2772","msgs-2762-classic/sk-2773"],"name":"msgs-2762-classic","hp":3,"gender":"男","faction":"蜀"},
  {"skills":["msgs-2828-classic/sk-2829"],"name":"msgs-2828-classic","hp":3,"gender":"男","faction":"魏"},
  {"skills":["msgs-3101-classic/sk-3102","msgs-3101-classic/sk-3103"],"name":"msgs-3101-classic","hp":3,"gender":"男","faction":"魏"},
  {"skills":["msgs-2048-classic/sk-3570","msgs-2048-classic/sk-3572"],"name":"msgs-2048-classic","hp":3,"gender":"男","faction":"魏"},
  {"skills":["msgs-1065-classic/sk-4656"],"name":"msgs-1065-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-2153-classic/sk-4658","msgs-2153-classic/sk-4660"],"name":"msgs-2153-classic","hp":3,"gender":"男","faction":"魏"},
  {"skills":["msgs-2797-classic/sk-2833","msgs-2797-classic/sk-2834"],"name":"msgs-2797-classic","hp":3,"gender":"男","faction":"蜀"},
  {"skills":["msgs-2468-classic/sk-2469","msgs-2468-classic/sk-2470"],"name":"msgs-2468-classic","hp":4,"gender":"男","faction":"蜀"},
  {"skills":["msgs-3004-classic/sk-3641","msgs-3004-classic/sk-3642"],"name":"msgs-3004-classic","hp":3,"gender":"女","faction":"蜀"},
  {"skills":["msgs-3990-classic/sk-3991"],"name":"msgs-3990-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-3998-classic/sk-3999","msgs-3998-classic/sk-4000"],"name":"msgs-3998-classic","hp":3,"gender":"男","faction":"魏"},
  {"skills":["msgs-3956-classic/sk-3962","msgs-3956-classic/sk-3963","msgs-3956-classic/sk-3964"],"name":"msgs-3956-classic","hp":3,"gender":"男","faction":"魏"},
  {"skills":["msgs-4084-classic/sk-4085","msgs-4084-classic/sk-4086"],"name":"msgs-4084-classic","hp":3,"gender":"男","faction":"魏"},
  {"skills":["msgs-3776-classic/sk-3777","msgs-3776-classic/sk-3778"],"name":"msgs-3776-classic","hp":3,"gender":"男","faction":"魏"},
  {"skills":["msgs-263-classic/sk-264","msgs-263-classic/sk-265"],"name":"msgs-263-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-4743-classic/sk-4744","msgs-4743-classic/sk-4745"],"name":"msgs-4743-classic","hp":4,"gender":"男","faction":"群"},
  {"skills":["msgs-4367-classic/sk-4369","msgs-4367-classic/sk-4368"],"name":"msgs-4367-classic","hp":3,"gender":"男","faction":"群"},
  {"skills":["msgs-13237-classic/sk-13244","msgs-13237-classic/sk-13241"],"name":"msgs-13237-classic","hp":4,"gender":"男","faction":"蜀"},
  {"skills":["msgs-3670-classic/sk-3674","msgs-3670-classic/sk-3676"],"name":"msgs-3670-classic","hp":4,"gender":"男","faction":"群"},
  {"skills":["msgs-12409-classic/sk-12410"],"name":"msgs-12409-classic","hp":4,"gender":"男","faction":"蜀"},
  {"skills":["msgs-2973-classic/sk-4835"],"name":"msgs-2973-classic","hp":4,"gender":"男","faction":"蜀"},
  {"skills":["msgs-3807-classic/sk-3808","msgs-3807-classic/sk-3809"],"name":"msgs-3807-classic","hp":3,"gender":"女","faction":"魏"},
  {"skills":["msgs-3833-classic/sk-3845","msgs-3833-classic/sk-3848"],"name":"msgs-3833-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-3602-classic/sk-3609","msgs-3602-classic/sk-3610"],"name":"msgs-3602-classic","hp":3,"gender":"男","faction":"魏"},
  {"skills":["msgs-2200-classic/sk-2201","msgs-2200-classic/sk-2202"],"name":"msgs-2200-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-3521-classic/sk-3522","msgs-3521-classic/sk-3523"],"name":"msgs-3521-classic","hp":4,"gender":"男","faction":"蜀"},
  {"skills":["msgs-3525-classic/sk-3527"],"name":"msgs-3525-classic","hp":4,"gender":"男","faction":"蜀"},
  {"skills":["msgs-13406-classic/sk-13408"],"name":"msgs-13406-classic","hp":4,"gender":"男","faction":"蜀"},
  {"skills":["msgs-17464-classic/sk-17496","msgs-17464-classic/sk-17498"],"name":"msgs-17464-classic","hp":3,"gender":"男","faction":"蜀"},
  {"skills":["msgs-1541-classic/sk-1539","msgs-1541-classic/sk-1540"],"name":"msgs-1541-classic","hp":4,"gender":"男","faction":"蜀"},
  {"skills":["msgs-3345-classic/sk-3346"],"name":"msgs-3345-classic","hp":4,"gender":"男","faction":"蜀"},
  {"skills":["msgs-3439-classic/sk-3440"],"name":"msgs-3439-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-2938-classic/sk-2971"],"name":"msgs-2938-classic","hp":4,"gender":"男","faction":"蜀"},
  {"skills":["msgs-13676-classic/sk-13702","msgs-13676-classic/sk-13704"],"name":"msgs-13676-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-4647-classic/sk-4644","msgs-4647-classic/sk-4645","msgs-4647-classic/sk-4646"],"name":"msgs-4647-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-1990-classic/sk-1991"],"name":"msgs-1990-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-12405-classic/sk-12406","msgs-12405-classic/sk-12407"],"name":"msgs-12405-classic","hp":3,"gender":"女","faction":"魏"},
  {"skills":["msgs-2475-classic/sk-2476"],"name":"msgs-2475-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-2611-classic/sk-2649"],"name":"msgs-2611-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-14396-classic/sk-14402","msgs-14396-classic/sk-14401"],"name":"msgs-14396-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-2846-classic/sk-2847"],"name":"msgs-2846-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-1642-classic/sk-1664"],"name":"msgs-1642-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-3300-classic/sk-3301","msgs-3300-classic/sk-3302"],"name":"msgs-3300-classic","hp":3,"gender":"男","faction":"魏"},
  {"skills":["msgs-3170-classic/sk-3173","msgs-3170-classic/sk-3174"],"name":"msgs-3170-classic","hp":4,"gender":"男","faction":"魏"},
  {"skills":["msgs-14393-classic/sk-14394","msgs-14393-classic/sk-14395"],"name":"msgs-14393-classic","hp":3,"gender":"男","faction":"魏"},
] as const;
const expectedActive = [
  "msgs-2828-classic",
  "msgs-2762-classic",
  "msgs-3986-classic",
  "msgs-2048-classic",
  "msgs-1065-classic",
  "msgs-2153-classic",
  "msgs-3101-classic",
  "msgs-3004-classic",
  "msgs-2797-classic",
  "msgs-2468-classic",
  "msgs-13406-classic",
  "msgs-12409-classic",
  "msgs-17464-classic",
  "msgs-2973-classic",
  "msgs-3670-classic",
  "msgs-3990-classic",
  "msgs-3998-classic",
  "msgs-3956-classic",
  "msgs-4084-classic",
  "msgs-3776-classic",
  "msgs-263-classic",
  "msgs-3521-classic",
  "msgs-3525-classic",
  "msgs-3602-classic",
  "msgs-3833-classic",
  "msgs-3807-classic",
  "msgs-2200-classic",
  "msgs-13237-classic",
  "msgs-4367-classic",
  "msgs-4743-classic",
  "msgs-1541-classic",
  "msgs-3345-classic",
  "msgs-3439-classic",
  "msgs-2938-classic",
  "msgs-13676-classic",
  "msgs-4647-classic",
  "msgs-1990-classic",
  "msgs-12405-classic",
  "msgs-2475-classic",
  "msgs-2611-classic",
  "msgs-14396-classic",
  "msgs-2846-classic",
  "msgs-1642-classic",
  "msgs-3300-classic",
  "msgs-3170-classic",
  "msgs-14393-classic",
] as const;

export function assertPilotRosterContract(){
  expect(pilotRoster).toEqual(expectedPilotRoster);
  expect(pilotKeys).toEqual(expectedActive);
  expect(pilotRegistry.size).toBe(expectedPilotRoster.length);
  expect(new Set(pilotKeys).size).toBe(expectedPilotRoster.length);
  expect(new Set(pilotRoster.map(h=>h.name)).size).toBe(expectedPilotRoster.length);
  for(const row of expectedPilotRoster){
    expect(pilotRegistry.get(row.name)).toMatchObject({versionKey:row.name,version:"经典"});
    expect(pilotRegistry.get(row.name+"-alt")).toBe(undefined);
    expect(pilotRegistry.get(row.name)?.legacyName).toBe(undefined);
  }
}
