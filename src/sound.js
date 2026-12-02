// 効果音（外部ファイルなし）
let audio;

export function beep(freq) {
  audio ??= new AudioContext();
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(.15, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .2);
  osc.connect(gain).connect(audio.destination);
  osc.start(); osc.stop(audio.currentTime + .2);
}

export const sound = {
  ok() { beep(880); setTimeout(() => beep(1320), 90); },
  ng() { beep(160); },
  count() { beep(440); },
  go() { beep(880); },
  tick() { beep(1200); },
  boot() { beep(523); setTimeout(() => beep(784), 150); setTimeout(() => beep(1047), 300); },
  timeup() { beep(200); },
};
