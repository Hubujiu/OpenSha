import type {StockProgram} from "../engine/skill-dsl/stocks.ts";

export const skillStocks=[
  {id:2500001,versionKey:"msgs-14393-classic",key:"msgs-14393-classic/sk-14394",title:"灌沙",
    stockRule:"exchange",at:"finishPlay",limit:"game",
    pay:["all","hand","equipment"],take:["random","equal","basic","replace"],
    bonus:["distinctNames","turnLimit",1]},
  {id:2500002,versionKey:"msgs-14393-classic",key:"msgs-14393-classic/sk-14395",title:"急御",
    stockRule:"gather",at:"play",limit:"phase",
    pay:["discard","hand",1,"弃一张手牌"],take:["random","otherGroups",["basic","trick","equipment"],"first"],
    repeat:["allUsed",2,"repeat"]},
] as const satisfies readonly StockProgram[];
