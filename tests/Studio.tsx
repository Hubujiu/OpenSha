// Pending portraits are accessible only in the internal review surface.
import { mount } from "nsh";
import { application } from "../ui/application.tsx";
import { studioGallery } from "../ui/studio.tsx";
import { loadAsync } from "../ui/session.ts";

mount(() => application("opensha.studio",loadAsync,() => "5 人",studioGallery()));
