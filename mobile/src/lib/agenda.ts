import { createEventInCalendarAsync } from "expo-calendar/legacy";

export type Evenement = { titre: string; debut: Date; fin: Date; lieu: string };
/** Ouvre la fiche du calendrier du téléphone, déjà remplie : le client valide, rien n'est lu. */
export async function ajouterAgenda({ titre, debut, fin, lieu }: Evenement) {
  await createEventInCalendarAsync({ title: titre, startDate: debut, endDate: fin, location: lieu, timeZone: "Europe/Paris", alarms: [{ relativeOffset: -60 }] });
}
