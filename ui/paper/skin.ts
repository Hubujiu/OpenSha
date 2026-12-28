import type { ImageAsset } from "nsh";

type Library = Readonly<Record<string, ImageAsset | undefined>>;
export type Print = Readonly<{
  stock: ImageAsset; art: Library; titles: Library; families: Library;
  ranks: ImageAsset; suits: ImageAsset;
}>;
export type Imprints = Readonly<{ ink:ImageAsset; stock:ImageAsset; labels:readonly string[]; sizes:readonly number[] }>;
export type Binding = Readonly<{
  portraits: Library; strip: ImageAsset; emblems: Library; names: Library;
  portraitFit?: "fill" | "cover" | "contain"; portraitPosition?: string;
  filled: ImageAsset; spent: ImageAsset; shield: ImageAsset;
  roles: Imprints; teams: Imprints;
}>;
export type Size = Readonly<{width:number;height:number}>;
export type Page = Size & {id:string};
export type Rect = Size & {x:number;y:number};
export type Skin = Readonly<{face:Print;hero:Binding}>;
export const brush="STXingkai, KaiTi, STKaiti, serif";
export const ink="#262827";
export const red="#a63c2f";
export const cream="#fbf0d8";
export const indigo="#31475b";
