import {base} from "./base.mjs";
import {cohort} from "./extension-cohort.mjs";
import {compare} from "./extension-compare.mjs";
import {gifts} from "./extension-gifts.mjs";
import {orders} from "./extension-orders.mjs";
import {replies} from "./extension-replies.mjs";
import {riders} from "./extension-riders.mjs";
import {third} from "./extension-third.mjs";
import {windows} from "./extension-windows.mjs";
import {isolated} from "./private.mjs";
import {trials} from "./trial.mjs";
import {economy} from "./lab-economy.mjs";
import {faces} from "./lab-faces.mjs";
import {legacy} from "./lab-legacy.mjs";
import {loadout} from "./lab-loadout.mjs";
import {marks} from "./lab-marks.mjs";
import {orders as labOrders} from "./lab-orders.mjs";
import {pledges} from "./lab-pledges.mjs";
import {spirit} from "./lab-spirit.mjs";
import {suits} from "./lab-suits.mjs";
import {talents} from "./lab-talents.mjs";

export const skills = [
  ...base,...cohort,...compare,...gifts,...orders,...replies,...riders,...third,...windows,
  ...trials,...economy,...faces,...legacy,...loadout,...marks,...labOrders,...pledges,
  ...spirit,...suits,...talents,...isolated,
];
