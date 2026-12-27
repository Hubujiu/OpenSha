export const wangHero={versionKey:"msgs-13875-classic",name:"王经",hp:3,faction:"魏",gender:"男",revision:36868} as const;
export const zujinSkill={versionKey:wangHero.versionKey,id:"sk-13880",key:"msgs-13875-classic/sk-13880",title:"阻进"} as const;
export const jiejianKey="msgs-13875-classic/sk-13881";
export const wangFireHostId="identity-wangjing-jiejian-fire-experiment-5";
export const wangChainHostId="identity-wangjing-jiejian-chain-preflight-5";
export const wangElementHostId="identity-wangjing-jiejian-element-preflight-5";
export const wangUnifiedHostId="identity-wangjing-unified-held-preflight-5";
export const wangTrickHostId="identity-wangjing-jiejian-trick-preflight-5";
export const wangRewardHostId="identity-wangjing-jiejian-reward-preflight-5";
export const wangRedirectHostId="identity-wangjing-jiejian-redirect-preflight-5";
export const wangGiftHostId="identity-wangjing-jiejian-gift-preflight-5";
export const wangHostId="identity-wangjing-zujin-preflight-5";
export const wangRow={name:wangHero.versionKey,hp:3,faction:"魏",gender:"男",skills:[zujinSkill.key,jiejianKey]} as const;
export const wangNames=["杀","闪","无懈可击"] as const;
export function wangFlag(name:string){return "wangjing/zujin/"+name;}
