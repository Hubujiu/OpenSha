// Only the rooms on the painted menus may start a new game. Layout order
// varies by build. Saves can still reference a scenario outside these menus.
export interface Room {
  name: string;
  scenario?: string;
  summary?: string;
  rules?: string;
}

interface Hall {
  name: string;
  rooms: Room[];
  initial?: number;
}

export const classic = ["identity", "factions", "free", "supreme"] as const;
export type HallKey = typeof classic[number] | "landlord";

export const halls: Record<HallKey, Hall> = {
  identity: {
    name: "身份场", initial: 1, rooms: [
      { name: "5人标准" },
      { name: "5人军争", scenario: "identity-1-5-1", summary: "主公一人，忠臣一人，反贼两人，内奸一人。",
        rules: "主公与忠臣要消灭反贼和内奸。反贼以击败主公为目标，内奸须留到最后，与主公单独决胜。" },
      { name: "8人军争", scenario: "identity-1-8-1", summary: "主公一人，忠臣两人，反贼四人，内奸一人。",
        rules: "忠臣守护主公，反贼合力击败主公。内奸须成为唯一的幸存者。除主公外，各人的身份起初保密。" },
      { name: "3V3", scenario: "contest-1-command", summary: "主帅与两翼轮番行动，击败对方主帅即胜。",
        rules: "两军各有一名主帅和两名先锋。主帅额外获得一点体力上限。保护己方主帅，寻找机会直取敌帅。" },
      { name: "武将试炼" },
    ],
  },
  factions: {
    name: "国战场", rooms: [
      { name: "国战标准", scenario: "contest-1-factions", summary: "暗选同势力双将，亮将后与同阵营并肩作战。",
        rules: "选取同一势力的主将和副将，在自己的回合亮将。与同势力的队友合作，消灭其他势力。" },
      { name: "国战进阶" },
    ],
  },
  free: {
    name: "自由场", rooms: [
      { name: "团战2V2", scenario: "contest-1-pairs", summary: "两人一队，首尾同阵，合力击败对手。",
        rules: "第一位与末位结为一队。先手少摸一张，末座多一张。队友阵亡时，幸存的同伴可以补牌。" },
      { name: "团战3V3", scenario: "contest-1-squads", summary: "三人一队，共用后备武将，轮番接战。",
        rules: "每队共享后备武将。队友阵亡时由后备武将接战，用尽后备武将后再失一人便告负。" },
      { name: "军争自由" },
      { name: "国战自由", scenario: "contest-1-mixedFactions", summary: "主将决定势力，副将可跨阵营自由搭配。",
        rules: "先挑选主将决定势力，再从打乱的剩余武将中选取副将。副将不限势力，回合开始时可亮将。" },
    ],
  },
  supreme: {
    name: "至尊场", rooms: [
      { name: "1V1至尊", scenario: "contest-1-tandem", summary: "两人各选主副将，搭配技能，一对一决胜。",
        rules: "双方交替争选武将，再各自选择主将与副将。两将技能合用，体力取两将均值并向下取整。" },
      { name: "统率三军·元狩" },
      { name: "国战至尊" },
      { name: "军争至尊" },
    ],
  },
  landlord: {
    name: "欢乐斗地主", rooms: [
      { name: "普通场", scenario: "contest-1-landlord", summary: "一名地主迎战两名农民，农民联手制胜。",
        rules: "地主额外获得一点体力上限，拥有「飞扬」与「跋扈」。农民阵亡时，另一名农民可选择摸牌或回复体力。" },
      { name: "至尊场" },
      { name: "时光场" },
      { name: "奇技场" },
      { name: "克隆场" },
    ],
  },
};

export function roomIndex(room: Room, layouts: readonly { id: string }[]) {
  return room.scenario ? layouts.findIndex(layout => layout.id === room.scenario) : -1;
}
