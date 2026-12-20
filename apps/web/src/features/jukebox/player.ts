/**
 * Jukebox player (design 4.2). One <audio> element for the whole app so music keeps
 * playing across routes; track, position, volume and mood persist in UI state.
 * MVP source: public/tracks/tracks.json (royalty-free files only).
 */
import { create } from "zustand";
import { useUiStore, type Mood } from "@/store/uiStore";

export interface Track {
  id: string;
  title: string;
  titleHi: string;
  mood: Exclude<Mood, "all">;
  durationSec: number;
  file: string;
  license: string;
  source: string;
}

interface PlayerState {
  tracks: Track[];
  playing: boolean;
  ready: boolean;
  /** true after a reload when a remembered track can be resumed (autoplay needs a click). */
  canResume: boolean;
  loadTracks: () => Promise<void>;
  toggle: () => void;
  play: (trackId?: string) => void;
  pause: () => void;
  next: (dir?: 1 | -1) => void;
  setVolume: (v: number) => void;
  setMood: (m: Mood) => void;
}

const audio = typeof Audio !== "undefined" ? new Audio() : null;
if (audio) audio.preload = "metadata";

function ui() {
  return useUiStore.getState();
}

function visibleTracks(tracks: Track[]): Track[] {
  const mood = ui().jukebox.mood;
  return mood === "all" ? tracks : tracks.filter((t) => t.mood === mood);
}

function load(track: Track, startAt = 0): void {
  if (!audio) return;
  if (!audio.src.endsWith(track.file)) {
    audio.src = track.file;
    audio.currentTime = 0;
  }
  if (startAt > 0) {
    const seek = () => {
      audio.currentTime = Math.min(startAt, (audio.duration || startAt + 1) - 0.5);
      audio.removeEventListener("loadedmetadata", seek);
    };
    if (audio.readyState >= 1) seek();
    else audio.addEventListener("loadedmetadata", seek);
  }
  ui().setJukebox({ trackId: track.id });
}

export const usePlayer = create<PlayerState>((set, get) => ({
  tracks: [],
  playing: false,
  ready: false,
  canResume: false,
  loadTracks: async () => {
    if (get().ready) return;
    try {
      const res = await fetch("/tracks/tracks.json");
      const data = (await res.json()) as { tracks: Track[] };
      const { trackId, positionSec, volume } = ui().jukebox;
      if (audio) audio.volume = ui().prefs.sound ? volume : 0;
      const remembered = data.tracks.find((t) => t.id === trackId);
      if (remembered) load(remembered, positionSec);
      set({ tracks: data.tracks, ready: true, canResume: !!remembered && positionSec > 0 });
    } catch {
      set({ tracks: [], ready: true });
    }
  },
  toggle: () => (get().playing ? get().pause() : get().play()),
  play: (trackId) => {
    if (!audio) return;
    const { tracks } = get();
    const pool = visibleTracks(tracks);
    const current = tracks.find((t) => t.id === (trackId ?? ui().jukebox.trackId)) ?? pool[0] ?? tracks[0];
    if (!current) return;
    load(current, trackId ? 0 : ui().jukebox.positionSec);
    void audio.play().then(
      () => set({ playing: true, canResume: false }),
      () => set({ playing: false }),
    );
  },
  pause: () => {
    audio?.pause();
    set({ playing: false });
  },
  next: (dir = 1) => {
    const pool = visibleTracks(get().tracks);
    if (!pool.length) return;
    const idx = pool.findIndex((t) => t.id === ui().jukebox.trackId);
    const nextTrack = pool[(idx + dir + pool.length) % pool.length];
    ui().setJukebox({ positionSec: 0 });
    if (get().playing) get().play(nextTrack.id);
    else load(nextTrack);
  },
  setVolume: (v) => {
    ui().setJukebox({ volume: v });
    if (audio) audio.volume = ui().prefs.sound ? v : 0;
  },
  setMood: (m) => ui().setJukebox({ mood: m }),
}));

if (audio) {
  let lastSave = 0;
  audio.addEventListener("timeupdate", () => {
    if (Date.now() - lastSave > 2000) {
      lastSave = Date.now();
      ui().setJukebox({ positionSec: Math.floor(audio.currentTime) });
    }
  });
  audio.addEventListener("ended", () => {
    ui().setJukebox({ positionSec: 0 });
    usePlayer.getState().next(1);
    usePlayer.getState().play();
  });
  audio.addEventListener("pause", () => usePlayer.setState({ playing: false }));
  useUiStore.subscribe((s, prev) => {
    if (s.prefs.sound !== prev.prefs.sound) audio.volume = s.prefs.sound ? s.jukebox.volume : 0;
  });
}

/** Keyboard: M mutes (design 4.2). Space on the focused record is handled by the button itself. */
export function wireJukeboxKeys(): void {
  window.addEventListener("keydown", (e) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
    if (e.key === "m" || e.key === "M") {
      const { prefs, setPrefs } = useUiStore.getState();
      setPrefs({ sound: !prefs.sound });
    }
  });
}
