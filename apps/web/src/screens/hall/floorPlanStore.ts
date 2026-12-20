/** Uploaded venue floor plans, one per event, kept in IndexedDB (they can be a few MB). */
import { createStore, get, set, del } from "idb-keyval";

const store = createStore("kkb-floorplans", "plans");

export interface FloorPlan { dataUrl: string; aspect: number; opacity: number; name: string; }

const key = (wid: string, eid: string) => `${wid}:${eid}`;

export const loadFloorPlan = (wid: string, eid: string) => get<FloorPlan>(key(wid, eid), store);
export const saveFloorPlan = (wid: string, eid: string, p: FloorPlan) => set(key(wid, eid), p, store);
export const removeFloorPlan = (wid: string, eid: string) => del(key(wid, eid), store);

/** Read an image file, downscale to at most 2400 px wide, return a data URL and aspect (h/w). */
export function readPlanFile(file: File): Promise<{ dataUrl: string; aspect: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 2400 / img.naturalWidth);
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve({ dataUrl: c.toDataURL("image/jpeg", 0.88), aspect: img.naturalHeight / img.naturalWidth });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("not an image")); };
    img.src = url;
  });
}
