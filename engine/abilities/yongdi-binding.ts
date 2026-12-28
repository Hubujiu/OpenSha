/** Frozen independent skill trial, not a registered identity hero. */
export const yongdiVersion="msgs-1190-classic",yongdiRevision=41674;
export const yongdiIdentity="identity-pilot-1-5-msgs-1190-classic-yongdi-hujia-v1";
export const yongdiKeys=["缜略","间书","拥嫡"] as const;
export const yongdiHero={name:"SP贾诩",versionKey:yongdiVersion,revision:yongdiRevision,gender:"男",faction:"魏",hp:3,skills:yongdiKeys} as const;

export const jianshuIdentity="identity-pilot-1-5-msgs-1190-classic-jianshu-v2";

export const zhenlueIdentity="identity-pilot-1-5-msgs-1190-classic-zhenlue-v3";

/** Explicit partial combination: never a normal registered hero. */
export const spCombinedIdentity="identity-pilot-1-5-msgs-1190-classic-combined-v4";
export const spTrialIdentities=[yongdiIdentity,jianshuIdentity,zhenlueIdentity,spCombinedIdentity] as const;
export const spYongdiScope=(id:string)=>id===yongdiIdentity||id===spCombinedIdentity;
export const spJianshuScope=(id:string)=>id===jianshuIdentity||id===spCombinedIdentity;
export const spZhenlueScope=(id:string)=>id===zhenlueIdentity||id===spCombinedIdentity;
