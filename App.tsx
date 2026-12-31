import { mount } from "nsh";
import { application } from "./ui/application.tsx";
import { SAVE_KEY, loadAsync } from "./ui/session.ts";

mount(() => application(SAVE_KEY, loadAsync, () => "5 人"));
