// Test-only shell for exercising other scenarios with the current codec.
import { mount } from "nsh";
import { application } from "../ui/application.tsx";
import { SAVE_KEY, loadAsync, layoutIndex, layoutName } from "./fixture-session.ts";

mount(() => application(SAVE_KEY, loadAsync, m => layoutName(layoutIndex(m.state.scenario))));
