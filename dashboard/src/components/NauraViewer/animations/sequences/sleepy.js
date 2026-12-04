/**
 * sleepy.js - Keyframe animation sequence for "Sleepy".
 * Nilai rotasi = Euler urutan YXZ (radian, sesuai core/interpolation.js) pada sumbu LOKAL rig Naura_Hoshino_3D_NEW.glb:
 *   X = miring ke samping (roll), Y = putar/twist, Z = maju-mundur (pitch).
 * Kunci morph memakai nama morph target GLB: Happy, Thinking, Sad, Angry, Blink, Talk.
 * Waktu 't' ternormalisasi 0..1 terhadap 'duration'.
 */

export const sleepySequence = {
  duration: 3.2,
  isLoop: true,
  bones: {
    head: [
      { t: 0, val: [0, 0, -0.03] },
      { t: 0.28, val: [0.04, 0, -0.08] },
      { t: 0.46, val: [0.07, 0.01, -0.17] },
      { t: 0.6, val: [0.09, 0, -0.27] },
      { t: 0.66, val: [0.09, 0, -0.29] },
      { t: 0.73, val: [0.03, 0, 0.01] },
      { t: 0.8, val: [0.04, 0, -0.04] },
      { t: 0.9, val: [0.02, 0, -0.045] },
      { t: 1, val: [0, 0, -0.03] },
    ],
    spine: [
      { t: 0, val: [0, 0, 0] },
      { t: 0.45, val: [0, 0, -0.04] },
      { t: 0.62, val: [0, 0, -0.07] },
      { t: 0.73, val: [0, 0, 0.012] },
      { t: 0.85, val: [0, 0, -0.01] },
      { t: 1, val: [0, 0, 0] },
    ],
    rightUpperArm: [
      { t: 0, val: [0, 0, 0] },
      { t: 0.12, val: [0, 0, 0] },
      { t: 0.32, val: [0.089, -0.189, 1.861] },
      { t: 0.38, val: [0.105, -0.151, 1.784] },
      { t: 0.437, val: [0.102, -0.159, 1.81] },
      { t: 0.493, val: [0.128, -0.117, 1.777] },
      { t: 0.55, val: [0.143, -0.091, 1.73] },
      { t: 0.607, val: [0.123, -0.118, 1.731] },
      { t: 0.663, val: [0.098, -0.159, 1.772] },
      { t: 0.72, val: [0.105, -0.151, 1.784] },
      { t: 0.8, val: [0.105, -0.151, 1.784] },
      { t: 1, val: [0, 0, 0] },
    ],
    rightLowerArm: [
      { t: 0, val: [0, 0, 0] },
      { t: 0.12, val: [0, 0, 0] },
      { t: 0.22, val: [0.417, -0.866, 0.461] },
      { t: 0.32, val: [1.026, -1.891, 0.374] },
      { t: 0.38, val: [1.186, -1.9, 0.369] },
      { t: 0.437, val: [1.129, -1.894, 0.37] },
      { t: 0.493, val: [1.156, -1.756, 0.475] },
      { t: 0.55, val: [1.237, -1.672, 0.554] },
      { t: 0.607, val: [1.255, -1.699, 0.559] },
      { t: 0.663, val: [1.205, -1.835, 0.449] },
      { t: 0.72, val: [1.186, -1.9, 0.369] },
      { t: 0.8, val: [1.186, -1.9, 0.369] },
      { t: 0.9, val: [0.494, -0.826, 0.515] },
      { t: 1, val: [0, 0, 0] },
    ],
    rightHand: [
      { t: 0, val: [0, 0, 0] },
      { t: 0.12, val: [0, 0, 0] },
      { t: 0.32, val: [0, 0, 0] },
      { t: 0.38, val: [0, 0, 0] },
      { t: 0.437, val: [0, 0, 0] },
      { t: 0.493, val: [0, 0, 0] },
      { t: 0.55, val: [0, 0, 0] },
      { t: 0.607, val: [0, 0, 0] },
      { t: 0.663, val: [0, 0, 0] },
      { t: 0.72, val: [0, 0, 0] },
      { t: 0.8, val: [0, 0, 0] },
      { t: 1, val: [0, 0, 0] },
    ],
  },
  morphs: {
    Blink: [
      { t: 0, val: 0.7 },
      { t: 0.3, val: 0.8 },
      { t: 0.6, val: 0.95 },
      { t: 0.73, val: 0.1 },
      { t: 0.8, val: 0.4 },
      { t: 0.9, val: 0.65 },
      { t: 1, val: 0.7 },
    ],
    Talk: [
      { t: 0, val: 0 },
      { t: 0.38, val: 0.3 },
      { t: 0.52, val: 0.42 },
      { t: 0.66, val: 0.3 },
      { t: 0.74, val: 0 },
      { t: 1, val: 0 },
    ],
  },
  root: {
    posY: [
      { t: 0, val: 0 },
      { t: 0.6, val: -0.008 },
      { t: 0.66, val: -0.01 },
      { t: 0.73, val: 0.008 },
      { t: 0.86, val: 0.001 },
      { t: 1, val: 0 },
    ],
    scale: [
      { t: 0, val: 1 },
      { t: 0.66, val: 0.995 },
      { t: 1, val: 1 },
    ],
  },
};

export default sleepySequence;
