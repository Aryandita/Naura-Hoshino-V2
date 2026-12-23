/**
 * browserBridge.js - Vite module entry exposing AdishaMap3D to MPA map pages.
 */

import "./adisha3d.css";
import { AdishaMap3D, isWebGLSupported } from "./index.js";
import {
  buildUnifiedAdishaCatalog,
  normalizeRegionKey,
  CATEGORY_META,
} from "./mapCatalog.js";

window.NauraAdishaMap3D = {
  AdishaMap3D,
  isWebGLSupported,
  buildUnifiedAdishaCatalog,
  normalizeRegionKey,
  CATEGORY_META,
};

window.dispatchEvent(new CustomEvent("naura:adisha-map3d-ready"));
