// Six original circuits. Each is a closed loop of control points in world
// units; engine.js samples a smooth centreline through them. Palettes and
// decoration kinds make every track read differently at a glance, and each
// track names the shortcut a brave driver can cut across.
export const TRACKS = [
  {
    id: "orchard", name: "Orchard Oval", laps: 3, width: 190,
    tagline: "Apple rows, one long straight, a dirt cut by the barn.",
    shortcut: "Barn dirt cut",
    palette: { ground: "#79b657", groundAlt: "#6cab4e", road: "#5b5f6b", edge: "#f4f1e6", kerb: "#d94f3d", deco: "tree", sky: "#bfe6ff" },
    points: [[0,-620],[520,-560],[820,-240],[760,180],[420,430],[-80,520],[-560,430],[-830,90],[-760,-330],[-420,-580]],
    pads: [0.08, 0.46, 0.78], boxes: [0.18, 0.38, 0.62, 0.88],
  },
  {
    id: "harbor", name: "Harbor Hairpins", laps: 3, width: 168,
    tagline: "Cranes, crates and two hairpins over the water.",
    shortcut: "Pier plank cut",
    palette: { ground: "#4e8fa8", groundAlt: "#46829b", road: "#6d6a63", edge: "#f7ead2", kerb: "#2e6f8e", deco: "crate", sky: "#cfeeff" },
    points: [[0,-680],[430,-620],[300,-300],[640,-80],[520,300],[120,470],[-260,330],[-620,470],[-700,60],[-380,-180],[-560,-520]],
    pads: [0.12, 0.52, 0.84], boxes: [0.22, 0.44, 0.68, 0.93],
  },
  {
    id: "desert", name: "Desert Switchbacks", laps: 3, width: 176,
    tagline: "Cactus switchbacks and a canyon-floor shortcut.",
    shortcut: "Canyon floor cut",
    palette: { ground: "#e3c07f", groundAlt: "#d9b26e", road: "#8a6f52", edge: "#fff3d6", kerb: "#c25b39", deco: "cactus", sky: "#ffe3b3" },
    points: [[-700,-480],[-180,-640],[380,-520],[720,-680],[760,-160],[360,40],[700,330],[300,620],[-260,520],[-720,300],[-480,-60]],
    pads: [0.05, 0.4, 0.72], boxes: [0.16, 0.34, 0.58, 0.86],
  },
  {
    id: "snowcap", name: "Snowcap Loop", laps: 3, width: 184,
    tagline: "Pine forest, packed snow, slippery apexes.",
    shortcut: "Frozen pond cut",
    palette: { ground: "#eef4f8", groundAlt: "#e2ecf3", road: "#9fb6c6", edge: "#ffffff", kerb: "#3d7ea6", deco: "pine", sky: "#dcefff" },
    points: [[0,-700],[560,-520],[840,-80],[560,360],[60,600],[-520,480],[-840,60],[-600,-420],[-260,-640]],
    pads: [0.1, 0.5, 0.8], boxes: [0.2, 0.42, 0.66, 0.9],
  },
  {
    id: "jungle", name: "Jungle Temple Run", laps: 3, width: 164,
    tagline: "Stone gates, tight chicanes, a temple-steps cut.",
    shortcut: "Temple steps cut",
    palette: { ground: "#3f7d4a", groundAlt: "#387144", road: "#7a7264", edge: "#f2e8c9", kerb: "#b5893c", deco: "ruin", sky: "#d8f3c8" },
    points: [[-620,-560],[60,-680],[620,-460],[420,-90],[760,220],[360,560],[-140,420],[-560,620],[-780,180],[-420,-160],[-760,-380]],
    pads: [0.07, 0.44, 0.76], boxes: [0.18, 0.36, 0.6, 0.88],
  },
  {
    id: "volcano", name: "Volcano Spiral", laps: 3, width: 172,
    tagline: "Basalt spiral around a lava lake. Mind the rim.",
    shortcut: "Rim ledge cut",
    palette: { ground: "#4a3a3a", groundAlt: "#423333", road: "#6b5a52", edge: "#ffd9a0", kerb: "#e06428", deco: "rock", sky: "#ffd2a8" },
    points: [[0,-720],[620,-560],[860,-40],[520,470],[0,680],[-560,500],[-860,20],[-620,-520],[-280,-680]],
    pads: [0.14, 0.48, 0.82], boxes: [0.24, 0.46, 0.7, 0.94],
  },
];

export function trackById(id) {
  return TRACKS.find((t) => t.id === id) || TRACKS[0];
}
