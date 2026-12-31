// Run saved historical positions on the same board without exposing their
// decoder, storage key or game modes to the production entry point.
import { mount } from "nsh";
import { application } from "../ui/application.tsx";
import { SAVE_KEY, loadAsync, layoutIndex, layoutName } from "../standard/archive-session.ts";

mount(() => application(SAVE_KEY, loadAsync, m => layoutName(layoutIndex(m.state.scenario))));
