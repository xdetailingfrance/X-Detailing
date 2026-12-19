import type { Point } from "@/lib/types";

export type CarteTrajetProps = { operateur: Point | null; destination: Point | null; trace: [number, number][] };
