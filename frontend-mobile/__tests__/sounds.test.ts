import * as Audio from "expo-audio";
import { AppState } from "react-native";

import { playAddSound, playConfirmSound } from "../lib/finance/sounds";

const mockAudio = Audio as unknown as {
  createAudioPlayer: jest.Mock;
  setAudioModeAsync: jest.Mock;
};

function setAppState(state: "active" | "background") {
  Object.defineProperty(AppState, "currentState", {
    configurable: true,
    get: () => state,
  });
}

describe("mobile movement sounds (FR-054)", () => {
  beforeEach(() => {
    setAppState("active");
    mockAudio.setAudioModeAsync.mockClear();
  });

  it("configures a silent-mode aware session and plays the add sound", () => {
    playAddSound();

    expect(mockAudio.setAudioModeAsync).toHaveBeenCalledWith({
      playsInSilentMode: false,
      shouldPlayInBackground: false,
      interruptionMode: "mixWithOthers",
    });
    expect(mockAudio.createAudioPlayer).toHaveBeenCalledTimes(1);
    expect(mockAudio.createAudioPlayer.mock.results[0].value.play).toHaveBeenCalled();
  });

  it("uses a distinct player for the confirmation sound", () => {
    playAddSound();
    playConfirmSound();

    expect(mockAudio.createAudioPlayer).toHaveBeenCalledTimes(2);
    const second = mockAudio.createAudioPlayer.mock.results[1].value;
    expect(second.play).toHaveBeenCalled();
    expect(second.seekTo).toHaveBeenCalledWith(0);
  });

  it("stays silent while the app is in the background", () => {
    const before = mockAudio.createAudioPlayer.mock.calls.length;
    setAppState("background");

    playAddSound();
    playConfirmSound();

    expect(mockAudio.createAudioPlayer).toHaveBeenCalledTimes(before);
  });

  it("never throws when playback fails", () => {
    playAddSound();
    const player = mockAudio.createAudioPlayer.mock.results.at(-1)?.value;
    player.play.mockImplementationOnce(() => {
      throw new Error("audio unavailable");
    });

    expect(() => playAddSound()).not.toThrow();
    expect(() => playConfirmSound()).not.toThrow();
  });
});