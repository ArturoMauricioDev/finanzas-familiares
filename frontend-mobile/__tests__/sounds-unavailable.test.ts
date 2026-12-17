import { AppState } from "react-native";

jest.mock("expo-audio", () => {
  throw new Error("Cannot find native module 'ExpoAudio'");
});

import { playAddSound, playConfirmSound } from "../lib/finance/sounds";

describe("movement sounds without the native module", () => {
  beforeEach(() => {
    Object.defineProperty(AppState, "currentState", {
      configurable: true,
      get: () => "active",
    });
  });

  it("skips playback instead of crashing the screen", () => {
    expect(() => playAddSound()).not.toThrow();
    expect(() => playConfirmSound()).not.toThrow();
  });
});