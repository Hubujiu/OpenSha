import {skillKey} from "./skill-bundles.ts";

export const peiXiu={versionKey:"msgs-4367-classic",skillIds:["sk-4369","sk-4368"]} as const;
export const [atlasKey,grantKey]=peiXiu.skillIds.map(id=>skillKey(peiXiu.versionKey,id));
export const atlasSkills=[{key:atlasKey,title:"行图"},{key:grantKey,title:"爵制"}];
