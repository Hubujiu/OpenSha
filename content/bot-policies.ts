/** Preferences for headless training and contest commands. Each group
 * contains conjunctive requirements. Any one group licenses the score.
 * These rows can only rank actions already offered by the engine. */
export type Requirement =
  | {fact:"hp"|"rage"|"breaches"|"handSurplus"|"hostileBalance";min?:number;max?:number}
  | {play:"attack"|"challenge";hostile?:boolean;aim?:"other"};

export type ActivationPolicy={
  scope:"training"|"contest";
  actions:readonly string[];
  score:number;
  when:readonly (readonly Requirement[])[];
};

export const activationPolicies=[
  {scope:"training",actions:["神愤"],score:81,when:[[{fact:"hostileBalance",min:1}]]},
  {scope:"training",actions:["无前"],score:65,when:[
    [{fact:"breaches",max:0},{play:"attack",aim:"other",hostile:true}],
    [{fact:"breaches",max:0},{play:"challenge",hostile:true},{fact:"rage",min:3}],
  ]},
  {scope:"training",actions:["强袭","奇谋"],score:12,when:[[{fact:"hp",min:2}]]},
  {scope:"contest",actions:["行军"],score:95,when:[[]]},
  {scope:"contest",actions:["强易"],score:83,when:[[]]},
  {scope:"contest",actions:["蓄锐"],score:85,when:[[{play:"attack"}]]},
  {scope:"contest",actions:["协力"],score:4,when:[[{fact:"handSurplus",min:1}]]},
] as const satisfies readonly ActivationPolicy[];

// For a play or response whose secondary payment could be fatal.
export const cardPayments=[
  {scope:"training",skill:"无谋",family:"锦囊",resource:"rage",count:1,health:1},
] as const;
