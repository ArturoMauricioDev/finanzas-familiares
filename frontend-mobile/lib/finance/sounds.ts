import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { AppState, Platform } from "react-native";

const ADD_SOUND = require("../../assets/sounds/add.wav");
const CONFIRM_SOUND = require("../../assets/sounds/confirm.wav");

let addPlayer: AudioPlayer | null = null;
let confirmPlayer: AudioPlayer | null = null;
let audioModePromise: Promise<void> | null = null;

/**
 * Short UI feedback sounds (FR-054). Playback is best effort: it never blocks
 * navigation or saving, stays silent in the background and respects the
 * device silent mode.
 */
function ensureAudioMode(): void {
  if (audioModePromise) return;
  audioModePromise = setAudioModeAsync({
    playsInSilentMode: false,
    shouldPlayInBackground: false,
    interruptionMode: "mixWithOthers",
  }).catch(() => {
    audioModePromise = null;
  });
}

function play(
  source: number,
  getPlayer: () => AudioPlayer | null,
  setPlayer: (player: AudioPlayer) => void,
): void {
  if (Platform.OS === "web") return;
  if (AppState.currentState !== "active") return;

  try {
    ensureAudioMode();
    let player = getPlayer();
    if (!player) {
      player = createAudioPlayer(source);
      setPlayer(player);
    }
    void player.seekTo(0);
    player.play();
  } catch {
    // Audio is optional feedback; a failure must not break the flow.
  }
}

export function playAddSound(): void {
  play(
    ADD_SOUND,
    () => addPlayer,
    (player) => {
      addPlayer = player;
    },
  );
}

export function playConfirmSound(): void {
  play(
    CONFIRM_SOUND,
    () => confirmPlayer,
    (player) => {
      confirmPlayer = player;
    },
  );
}