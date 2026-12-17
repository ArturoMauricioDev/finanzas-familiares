import type { AudioPlayer } from "expo-audio";
import { AppState, Platform } from "react-native";

type ExpoAudioModule = typeof import("expo-audio");

const ADD_SOUND = require("../../assets/sounds/add.wav");
const CONFIRM_SOUND = require("../../assets/sounds/confirm.wav");

let audioModule: ExpoAudioModule | null = null;
let audioUnavailable = false;
let addPlayer: AudioPlayer | null = null;
let confirmPlayer: AudioPlayer | null = null;
let audioModePromise: Promise<void> | null = null;

/**
 * `expo-audio` reads its native module at import time. Loading it lazily keeps
 * the app usable on a binary built before the module was added: sound is
 * silently skipped instead of crashing the screen.
 */
function getAudio(): ExpoAudioModule | null {
  if (audioModule) return audioModule;
  if (audioUnavailable) return null;
  try {
    audioModule = require("expo-audio") as ExpoAudioModule;
    return audioModule;
  } catch {
    audioUnavailable = true;
    return null;
  }
}

function ensureAudioMode(audio: ExpoAudioModule): void {
  if (audioModePromise) return;
  audioModePromise = audio
    .setAudioModeAsync({
      playsInSilentMode: false,
      shouldPlayInBackground: false,
      interruptionMode: "mixWithOthers",
    })
    .catch(() => {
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

  const audio = getAudio();
  if (!audio) return;

  try {
    ensureAudioMode(audio);
    let player = getPlayer();
    if (!player) {
      player = audio.createAudioPlayer(source);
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