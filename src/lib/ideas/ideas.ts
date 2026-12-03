/**
 * Idea box: an idea is scored on impact, confidence and ease (1 to 5,
 * "ICE"); the best ones get a first test, then become a project or a
 * goal. Pure, tested.
 */
export type IdeaStatus = "new" | "testing" | "adopted" | "dropped";

export interface Idea {
  id: string;
  title: string;
  note: string;
  impact: number;
  confidence: number;
  ease: number;
  status: IdeaStatus;
  firstTest: string;
  createdAt: string;
}

export const IDEA_STATUS: Record<IdeaStatus, string> = { new: "Nouvelle", testing: "En test", adopted: "Adoptée", dropped: "Abandonnée" };

export const CRITERIA = [
  { key: "impact", label: "Impact", hint: "Si ça marche, ça change beaucoup de choses ?" },
  { key: "confidence", label: "Confiance", hint: "À quel point tu es sûr que ça marchera ?" },
  { key: "ease", label: "Facilité", hint: "Rapide et peu cher à essayer ?" },
] as const;

const clamp = (n: number) => Math.min(5, Math.max(1, Math.round(n) || 1));

/** Score out of 10: the mean of the three criteria, doubled. */
export const iceScore = (i: Pick<Idea, "impact" | "confidence" | "ease">) =>
  Math.round(((clamp(i.impact) + clamp(i.confidence) + clamp(i.ease)) / 3) * 2 * 10) / 10;

const ORDER: Record<IdeaStatus, number> = { testing: 0, new: 1, adopted: 2, dropped: 3 };

/** In test first, then new ones by score; adopted, then dropped. */
export const sortIdeas = (list: Idea[]) =>
  [...list].sort((a, b) => ORDER[a.status] - ORDER[b.status] || iceScore(b) - iceScore(a) || b.createdAt.localeCompare(a.createdAt));
