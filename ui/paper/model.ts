// Presentation contracts contain no NSH resources, rules, seat numbers or game
// objects. The host decides what a viewer may see before filling them in.
export type Suit = "♠" | "♥" | "♣" | "♦";
export type Slot = "weapon" | "armor" | "offensive" | "defensive" | "treasure";
export type Faction = "魏" | "蜀" | "吴" | "群";
export type Role = "主公" | "忠臣" | "反贼" | "内奸" | "未知";
export type CardFace = Readonly<{
  title: string;
  illustration: string;
  family: string;
  rank: number;
  suit: Suit;
  effect: string;
}>;
export type Equipment = Readonly<{ card: CardFace; value: number }>;
export type Items = Readonly<Partial<Record<Slot, Equipment>>>;
export type Character = Readonly<{ portrait: string; name: string; faction: Faction }>;
export type Status = Readonly<{
  hp: number; maxHp: number; shield: number; role?: Role; team?: string;
}>;
export type SeatView = Readonly<{ character: Character; status: Status; items: Items }>;

export const slotNames = {
  weapon:"武器", armor:"防具", offensive:"进攻坐骑", defensive:"防御坐骑", treasure:"宝物"
} as const;
export const slots = Object.keys(slotNames) as Slot[];
export const faceLayers = {
  paper:"纸底", art:"插画", rank:"点数", suit:"花色", title:"牌名", family:"类别", effect:"效果说明"
} as const;
export const heroLayers = {
  paper:"纸底", portrait:"立绘", binding:"纸签", name:"姓名", faction:"势力",
  hp:"体力", shield:"护甲", role:"身份", team:"队伍", ...slotNames, effect:"效果说明"
} as const;
export type Layer = keyof typeof faceLayers | keyof typeof heroLayers;
export type Mask = Readonly<Partial<Record<Layer,boolean>>>;
export const show = (mask:Mask, key:Layer) => mask[key] !== false;
export const rankText = (n:number) => ["","A","2","3","4","5","6","7","8","9","10","J","Q","K"][n] ?? String(n);

export type Meter = { mode:"count"; text: string } | { mode:"pips"; pips: boolean[] };
export function meter(hp:number,max:number): Meter {
  // Keep the negative value visible even when there are no filled pips.
  if(max<1 || max>5 || hp<1 || hp>max) return {mode:"count",text:hp+"/"+max};
  return {mode:"pips",pips:Array.from({length:max},(_,i)=>max-i<=hp)};
}
