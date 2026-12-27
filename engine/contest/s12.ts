import {rankedFifth} from "../abilities/h3-fifth.ts";
import {rankedFourth,fourthId} from "../../engine/abilities/h3-fourth.ts";
import {cheng} from "../abilities/h3-third.ts";
import {roster} from "../generated.ts";
import type {Scenario,General} from "../cards.ts";
import {cai3807} from "../abilities/cai-binding.ts";

// Official S12 standard intersection and the one verified SP pilot.
export const season="pairs-2026-s12-h3";
export const s12Id="contest-"+season;
const standard=new Set(["刘备","关羽","张飞","诸葛亮","赵云","司马懿","夏侯惇","张辽",
  "许褚","郭嘉","甄姬","孙权","甘宁","黄盖","周瑜","孙尚香","吕布","貂蝉"]);
export const s12Pool:readonly General[]=[...roster.filter(h=>standard.has(h.name)),cai3807];
export const chengSeason="pairs-2026-s12-h3-cheng";
export const chengId="contest-"+chengSeason;
const chengPool:readonly General[]=[...roster.filter(h=>standard.has(h.name)),cheng];
const pools=new Map([...rankedFourth,...rankedFifth].map(h=>[fourthId(h.versionKey),[...roster.filter(t=>standard.has(t.name)),h]]));
export const fourthSeason=(id:string)=>pools.has(id);
export const seasonPool=(s:Scenario):readonly General[]=>pools.get(s.id)??(s.id===chengId?chengPool:s12Pool);
export const isS12=(s:Scenario)=>(s.id===s12Id || s.id===chengId || fourthSeason(s.id)) && s.contest==="pairs" && s.rulePack===undefined;
