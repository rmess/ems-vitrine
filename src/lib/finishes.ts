/** Couleurs du casque, au choix du visiteur. La page de la boutique s'accorde. */
export interface Finish {
  name: string;
  shell: string;
  fabric: string;
  page: string;
}

export const FINISHES: readonly [Finish, ...Finish[]] = [
  { name: "Craie", shell: "#ece9e2", fabric: "#bdb9b0", page: "#ffc21a" },
  { name: "Corail", shell: "#ff4a26", fabric: "#7d2012", page: "#ffd3c7" },
  { name: "Nuit", shell: "#17181d", fabric: "#0c0c0f", page: "#c3cbd6" },
];
